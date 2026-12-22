// LandKit AutoFocus pilot v2 — run via File > Scripts > Run Script File.
// Creates a separate composition. Never adjusts the original.
(function () {
    function fail(m) { throw new Error(m); }
    function findLayer(c, name) {
        var found = null, i;
        for (i = 1; i <= c.numLayers; i++) {
            if (c.layer(i).name.toLowerCase() === name) {
                if (found) fail("More than one layer named " + name + ".");
                found = c.layer(i);
            }
        }
        if (!found) fail("Could not find a layer named " + name + ".");
        return found;
    }
    function transform(l, name) { return l.property("ADBE Transform Group").property(name); }
    function staticProp(p) { return p.numKeys === 0 && !p.expressionEnabled; }
    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
    var original = app.project.activeItem, copy = null, probe = null;
    if (!(original instanceof CompItem)) {
        alert("Open your Land Kit composition first."); return;
    }
    var lengthText = prompt("Analyze how many seconds starting at the current playhead? Start with 10–15 seconds; maximum 90.", "12");
    if (lengthText === null) return;
    var seconds = Number(lengthText);
    if (!isFinite(seconds) || seconds < 2 || seconds > 90) { alert("Enter a number from 2 to 90."); return; }
    var sensitivityText = prompt("Detection threshold (lower = more sensitive). Start with the default; use 0.003 if no events, 0.015 if too many.", "0.007");
    if (sensitivityText === null) return;
    var threshold = Number(sensitivityText);
    if (!isFinite(threshold) || threshold < 0.001 || threshold > 0.1) { alert("Enter a threshold between 0.001 and 0.1."); return; }
    var start = original.time, frame = original.frameDuration, end = Math.min(original.duration, start + seconds);
    if (end - start < 2) { alert("Move the playhead to a section with at least two seconds remaining."); return; }
    app.beginUndoGroup("LandKit AutoFocus Pilot (copy only)");
    try {
        var d0 = findLayer(original, "change detection");
        var s0 = findLayer(original, "sidebar");
        if (!(d0 instanceof AVLayer) || !(s0 instanceof AVLayer) || !d0.source || !s0.source || d0.source.id !== s0.source.id)
            fail("Change Detection and Sidebar must use the same original recording.");
        if (s0.threeDLayer || s0.parent || d0.timeRemapEnabled || s0.timeRemapEnabled || d0.stretch <= 0 || s0.stretch <= 0)
            fail("Pilot requires unparented, 2D, forward-playing footage without time remapping.");
        var sc0 = transform(s0, "ADBE Scale"), an0 = transform(s0, "ADBE Anchor Point"), rot0 = transform(s0, "ADBE Rotate Z");
        if (!staticProp(sc0) || !staticProp(an0) || !staticProp(rot0) || Math.abs(rot0.value) > 0.01 || sc0.value[1] <= 0)
            fail("Sidebar Scale and Anchor Point must be static, positive scale and no rotation for this pilot.");
        if (start < s0.inPoint || end > s0.outPoint + frame/2)
            fail("The test must lie inside the Sidebar layer's time range.");
        var masks = d0.property("ADBE Mask Parade");
        if (!masks || masks.numProperties !== 1) fail("Change Detection must have exactly one stationary rectangular mask around the whole Land Kit sidebar.");
        var mp = masks.property(1).property("ADBE Mask Shape");
        if (!staticProp(mp)) fail("The Change Detection mask must not be animated.");
        var verts = mp.value.vertices, lx = Infinity, ly = Infinity, rx = -Infinity, ry = -Infinity;
        if (verts.length !== 4) fail("The mask must be a four-corner rectangle.");
        for (var i = 0; i < verts.length; i++) {
            lx = Math.min(lx, verts[i][0]); rx = Math.max(rx, verts[i][0]);
            ly = Math.min(ly, verts[i][1]); ry = Math.max(ry, verts[i][1]);
        }
        lx = Math.max(0, lx + 2); rx = Math.min(d0.source.width, rx - 2);
        ly = Math.max(0, ly + 2); ry = Math.min(d0.source.height, ry - 2);
        if (rx - lx < 25 || ry - ly < 50) fail("Detected sidebar mask is too small.");
        var scale = sc0.value[1] / 100, anchor = an0.value[1];
        var split = original.height / 2, targetCenter = original.height * 0.75;
        var minPos = original.height - (ry - anchor) * scale;
        var maxPos = split - (ly - anchor) * scale;
        if (minPos > maxPos) fail("The masked sidebar is shorter than the bottom window at its current scale. Zoom Sidebar in a little first.");
        function detectionTime(t) { return d0.startTime + (t - s0.startTime) * d0.stretch / s0.stretch; }
        if (detectionTime(start) < Math.max(0, d0.inPoint) || detectionTime(end-frame) > Math.min(original.duration-frame, d0.outPoint))
            fail("The Change Detection footage is not available at the matching source times. Align it with Sidebar before running.");
        // A new composition protects all original edits.
        copy = original.duplicate();
        copy.name = original.name + " - AutoFocus Test";
        var d = findLayer(copy, "change detection"), s = findLayer(copy, "sidebar");
        s.locked = false;
        var pos = transform(s, "ADBE Position");
        // Use actual existing framing at the start, prior to replacing Y animation.
        var initialY = pos.dimensionsSeparated ? pos.getSeparationFollower(1).valueAtTime(start, false) : pos.valueAtTime(start, false)[1];
        if (!isFinite(initialY)) fail("Could not read the initial Sidebar position.");
        // Probe post-effect pixels in 24 vertical bands. Broad changes (scrolling,
        // fullscreen/menu changes) are rejected instead of creating a false pan.
        probe = copy.layers.addNull(copy.duration);
        probe.name = "__Temporary LandKit Pixel Probe";
        var pt = probe.property("ADBE Effect Parade").addProperty("ADBE Point Control").property(1);
        var n = 24, band = (ry - ly) / n;
        var expression = [
            "var L=thisComp.layer(" + d.index + ");",
            "var x=" + ((lx + rx)/2) + ", y0=" + ly + ", h=" + band + ", n=" + n + ";",
            "var a=[], peak=0, k=0, active=0, total=0;",
            "for(var i=0;i<n;i++){",
            " var c=L.sampleImage([x,y0+(i+0.5)*h],[" + ((rx-lx)/2) + ",h/2],true,time);",
            " var v=(Math.abs(c[0])+Math.abs(c[1])+Math.abs(c[2]))/3;",
            " a[i]=v; total+=v; if(v>peak){peak=v;k=i;}",
            "}",
            "var cut=Math.max(" + threshold + ",peak*0.25);",
            "for(var i=0;i<n;i++){if(a[i]>=cut) active++;}",
            "var local=0, weighted=0;",
            "for(var i=Math.max(0,k-1);i<=Math.min(n-1,k+1);i++){local+=a[i]; weighted+=a[i]*(y0+(i+0.5)*h);}",
            "if(peak<" + threshold + " || active>7 || local<total*0.48 || local<=0) [-1,peak]; else [weighted/local,peak];"
        ].join("\n");
        pt.expression = expression;
        var times = [start], vals = [clamp(initialY, minPos, maxPos)];
        var last = vals[0], previousCandidate = null, lastEvent = -Infinity, events = 0, samples = 0, localized = 0, maximum = 0;
        var step = Math.max(1, Math.round(0.25/frame))*frame;
        for (var t = start; t < end-frame; t += step) {
            var result = pt.valueAtTime(detectionTime(t), false);
            samples++;
            if (pt.expressionError) fail("Pixel probe error: " + pt.expressionError);
            if (!result || !isFinite(result[0]) || !isFinite(result[1])) fail("Invalid pixel probe result.");
            maximum = Math.max(maximum, result[1]);
            if (result[0] < 0) { previousCandidate = null; continue; }
            localized++;
            var aim = clamp(targetCenter - (result[0] - anchor)*scale, minPos, maxPos);
            if (previousCandidate && Math.abs(previousCandidate.sourceY - result[0]) <= band*1.5) {
                var eventTime = previousCandidate.time;
                if (eventTime - lastEvent >= 1.25 && Math.abs(aim-last) >= 35 && eventTime > times[times.length-1]+frame) {
                    var finish = Math.round(eventTime/frame)*frame;
                    var begin = Math.max(times[times.length-1], Math.round((finish-0.33)/frame)*frame, start);
                    if (finish > begin+frame/2) {
                        if (begin > times[times.length-1]+frame/2) { times.push(begin); vals.push(last); }
                        times.push(finish); vals.push(aim);
                        last = aim; lastEvent = eventTime; events++;
                    }
                }
            }
            previousCandidate = {sourceY:result[0], time:t};
        }
        probe.remove(); probe = null;
        if (!events) {
            copy.remove(); copy = null;
            alert("No focus movements proposed.\nSamples: " + samples + "\nLocalized changes: " + localized + "\nMaximum average brightness: " + maximum.toFixed(4) +
                "\nTry a different section with visible control changes or a lower threshold. Original composition unchanged.");
            return;
        }
        // Replace Y only in the copied composition. Existing X position, source,
        // matte, scale and all other layers remain intact.
        if (!pos.dimensionsSeparated) {
            if (pos.expressionEnabled) pos.expressionEnabled = false;
            pos.dimensionsSeparated = true;
        }
        var yp = pos.getSeparationFollower(1);
        if (yp.expressionEnabled) yp.expressionEnabled = false;
        while (yp.numKeys > 0) yp.removeKey(yp.numKeys);
        yp.setValuesAtTimes(times, vals);
        for (var j = 1; j <= yp.numKeys; j++) {
            yp.setInterpolationTypeAtKey(j, KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
            yp.setTemporalEaseAtKey(j, [new KeyframeEase(0,33.333)], [new KeyframeEase(0,33.333)]);
        }
        // Preview is optional: retain generated keyframes even if an AE UI
        // restriction prevents a preview switch from being changed.
        var previewNote = "";
        for (var m = 1; m <= copy.numLayers; m++) {
            var layer = copy.layer(m);
            try {
                // AE rejects even assigning false to Solo on disabled layers.
                if (layer.enabled && layer.solo) layer.solo = false;
            } catch (soloError) { previewNote = "\nSome preview switches could not be reset. Disable Solo manually in the TEST copy."; }
        }
        try {
            d.enabled = false;
            if (d.hasAudio) d.audioEnabled = false;
            for (var r = 1; r <= copy.numLayers; r++) {
                var refLayer = copy.layer(r);
                if (refLayer.name.toLowerCase() === "reference") {
                    refLayer.enabled = false;
                    if (refLayer.hasAudio) refLayer.audioEnabled = false;
                }
            }
            s.enabled = true;
        } catch (visibilityError) {
            previewNote += "\nHide the Change Detection and Reference layers and enable Sidebar manually in the TEST copy.";
        }
        try {
            // Set duration BEFORE moving the work area forward.
            copy.workAreaStart = 0;
            copy.workAreaDuration = end-start;
            copy.workAreaStart = start;
            copy.time = start;
        } catch (areaError) { previewNote += "\nSet the test work area manually from " + start.toFixed(2) + " to " + end.toFixed(2) + " seconds."; }
        try { copy.openInViewer(); }
        catch (viewerError) { previewNote += "\nOpen " + copy.name + " in the Project panel."; }
        alert("Created " + events + " proposed focus movements (" + times.length + " Y keyframes) in a separate test composition.\n" +
              "Review only the " + (end-start).toFixed(1) + "-second work area. Existing Y animation was replaced ONLY in the copy. Original unchanged.\n" +
              "Localized samples: " + localized + " / " + samples + ". Broad changes were ignored." + previewNote);
    } catch (e) {
        if (copy) { try { copy.remove(); } catch (ignore) {} }
        alert("AutoFocus pilot stopped without modifying the original composition.\n" + e.toString());
    } finally { app.endUndoGroup(); }
}());
