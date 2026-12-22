// Vertical Toolkit Control Change Scan - strict legacy syntax, distinct download.
// Conservative split-screen pass. Run from the editable framing composition,
// not Selects. Every pass creates a copy; no trim, captions, or source edits.
// A changed-pixel cue is evidence of UI activity, not a verified product feature.
(function(){
    var CFG={bands:24,step:0.20,threshold:0.006,quietSamples:2,minSamples:2,
        spreadBands:2.5,deadZone:0.40,minMove:90,minDwell:2.5,maxPerMinute:8,transition:0.33};
    function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
    // A scrolling flash must not discard a separate nearby localized interaction.
    // Keep broad ranges for a second, stricter source-pixel test.
    function collectBursts(samples,band,cfg){
        var accepted=[],broadRanges=[],stats={broad:0,shortEvents:0,spread:0,localSamples:0,broadSamples:0,quietSamples:0},burst=null,quiet=0;
        function finishBurst(done){
            if(!burst)return;
            if(burst.broad){stats.broad++;broadRanges.push({start:burst.start,end:burst.end,peak:burst.peak,settled:done});}
            else if(!done||burst.n<cfg.minSamples)stats.shortEvents++;
            else if(burst.max-burst.min>band*cfg.spreadBands)stats.spread++;
            else accepted.push({start:burst.start,end:burst.end,y:burst.weighted/burst.weight,peak:burst.peak});
            burst=null;quiet=0;
        }
        for(var i=0;i<samples.length;i++){
            var s=samples[i];
            if(s.y===-1){stats.quietSamples++;if(burst&&++quiet>=cfg.quietSamples)finishBurst(true);continue;}
            var broad=s.y===-2;
            if(broad)stats.broadSamples++;else stats.localSamples++;
            if(burst&&burst.broad!==broad)finishBurst(true);
            quiet=0;
            if(!burst)burst={start:s.t,end:s.t,broad:broad,n:0,min:Infinity,max:-Infinity,weighted:0,weight:0,peak:0};
            burst.end=s.t;burst.peak=Math.max(burst.peak,s.peak);
            if(broad)continue;
            burst.n++;burst.min=Math.min(burst.min,s.y);burst.max=Math.max(burst.max,s.y);
            var weight=Math.max(0.00001,s.peak);burst.weighted+=s.y*weight;burst.weight+=weight;
        }
        if(burst)finishBurst(false);
        return {events:accepted,broadRanges:broadRanges,stats:stats};
    }
    function planMoves(candidates,geo,initial,start,end,frame,cfg,prior){
        var times=[start],values=[initial],moves=[],stats={visible:0,small:0,dwell:0,budget:0,edge:0};
        var last=initial,history=prior.slice(),lastArrival=history.length?history[history.length-1]:-Infinity;
        for(var i=0;i<candidates.length;i++){
            var ev=candidates[i],at=Math.round(ev.start/frame)*frame;
            if(at<=start+frame/2||at>=end-frame/2){stats.edge++;continue;}
            var inFrame=last+(ev.y-geo.anchor)*geo.scale;
            var low=geo.top+geo.height*cfg.deadZone,high=geo.top+geo.height*(1-cfg.deadZone);
            if(inFrame>=low&&inFrame<=high){stats.visible++;continue;}
            var aim=clamp(geo.center-(ev.y-geo.anchor)*geo.scale,geo.min,geo.max);
            if(Math.abs(aim-last)<Math.max(cfg.minMove,geo.height*0.09)){stats.small++;continue;}
            if(at-lastArrival<cfg.minDwell){stats.dwell++;continue;}
            while(history.length&&history[0]<=at-60)history.shift();
            if(history.length>=cfg.maxPerMinute){stats.budget++;continue;}
            var begin=Math.max(start,times[times.length-1],Math.round((at-cfg.transition)/frame)*frame);
            if(at-begin<frame/2){stats.edge++;continue;}
            if(begin>times[times.length-1]+frame/2){times.push(begin);values.push(last);}
            times.push(at);values.push(aim);moves.push({time:at,y:ev.y,peak:ev.peak});
            last=aim;lastArrival=at;history.push(at);
        }
        return {times:times,values:values,moves:moves,stats:stats,last:last};
    }
    // Keep evenly spaced samples across internal block boundaries, then plan
    // animation once over the complete interval (no artificial five-minute cuts).
    function scanBlocks(start,end,frame,stepSeconds,blockSeconds,visit,report){
        var first=Math.round(start/frame),last=Math.round(end/frame);
        var stride=Math.max(1,Math.round(stepSeconds/frame));
        var block=Math.max(stride,Math.round(blockSeconds/frame));
        var next=first,count=0,total=Math.ceil((last-first)/stride);
        for(var a=first;a<last;a+=block){
            var b=Math.min(last,a+block);
            for(;next<b;next+=stride){
                visit(next*frame);count++;
                if(count%50===0)report(count,total,next*frame);
            }
            report(count,total,Math.min(end,b*frame));
        }
        return count;
    }
    function openProgress(){
        var o={win:null,label:null,bar:null,cancelled:false};
        try{
            o.win=new Window("palette","Control Change Scan");
            o.win.orientation="column";o.win.alignChildren=["fill","top"];
            o.label=o.win.add("statictext",undefined,"Preparing analysis...");o.label.preferredSize=[400,24];
            o.bar=o.win.add("progressbar",undefined,0,100);o.bar.preferredSize=[400,14];
            var stop=o.win.add("button",undefined,"Cancel scan");
            stop.onClick=function(){o.cancelled=true;};
            o.win.onClose=function(){o.cancelled=true;return false;};
            o.win.show();o.win.update();
        }catch(ignore){try{if(o.win){o.win.onClose=null;o.win.close();}}catch(ignored){}o.win=null;}
        return o;
    }
    function progress(p,fraction,label){
        if(!p)return;
        if(p.cancelled)fail("Scan cancelled. Original composition retained.");
        if(p.win)try{p.bar.value=Math.max(0,Math.min(100,fraction*100));p.label.text=label;p.win.update();}catch(ignore){}
        if(p.cancelled)fail("Scan cancelled. Original composition retained.");
    }
    function closeProgress(p){if(p&&p.win)try{p.win.onClose=null;p.win.close();}catch(ignore){}}
    function fail(m){throw new Error(m);}
    function named(c,n,optional){
        var match=null;
        for(var i=1;i<=c.numLayers;i++)if(c.layer(i).name.toLowerCase()===n){
            if(match)fail("More than one layer named "+n+".");match=c.layer(i);
        }
        if(!match&&!optional)fail("Missing "+n+". Open the framing composition, not Selects.");
        return match;
    }
    function tr(l,n){return l.property("ADBE Transform Group").property(n);}
    function fixed(p){if(!p)fail("Required property is missing.");return p.numKeys===0&&!p.expressionEnabled;}
    function required(group,match){if(!group)fail("Missing property group for "+match);var p=group.property(match);if(!p)fail("Missing After Effects property: "+match);return p;}
    function fmt(v){return v.toFixed(1);}
    function findEffect(l){
        var effects=l.property("ADBE Effect Parade");
        for(var i=1;i<=effects.numProperties;i++){
            var e=effects.property(i);
            if(e.name.toLowerCase()==="time difference"||e.matchName==="ADBE Difference"||e.matchName.toLowerCase().indexOf("time difference")>=0)return e;
        }
        fail("Time Difference effect is missing from Pixel Analysis.");
    }
    function effectParam(e,name,match){
        var p=match?e.property(match):null;if(p)return p;
        for(var i=1;i<=e.numProperties;i++){p=e.property(i);if(p&&p.name.toLowerCase()===name)return p;}
        return null;
    }
    function bbox(mask,w,h){
        var p=mask.property("ADBE Mask Shape");
        if(!fixed(p))fail("Pixel Analysis mask must not be animated.");
        var v=p.value.vertices,l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
        if(v.length!==4)fail("Use one rectangular mask enclosing the entire detail panel.");
        for(var i=0;i<v.length;i++){l=Math.min(l,v[i][0]);r=Math.max(r,v[i][0]);t=Math.min(t,v[i][1]);b=Math.max(b,v[i][1]);}
        l=Math.max(0,l);r=Math.min(w,r);t=Math.max(0,t);b=Math.min(h,b);
        if(r-l<25||b-t<50)fail("Detail View mask too small.");
        return {l:l,r:r,t:t,b:b};
    }
    function rect(box){
        var s=new Shape();
        s.vertices=[[box.l,box.t],[box.r,box.t],[box.r,box.b],[box.l,box.b]];
        s.inTangents=[[0,0],[0,0],[0,0],[0,0]];s.outTangents=[[0,0],[0,0],[0,0],[0,0]];s.closed=true;return s;
    }
    function checkMatte(layer,footage,c,top,height,time){
        if(typeof footage.trackMatteLayer!=="undefined"){
            if(!footage.trackMatteLayer||footage.trackMatteLayer.index!==layer.index)
                fail(footage.name+" must use "+layer.name+" as its track matte.");
            if(typeof TrackMatteType!=="undefined"&&footage.trackMatteType!==TrackMatteType.ALPHA)
                fail(footage.name+" needs a non-inverted Alpha Matte.");
        }
        var sc=tr(layer,"ADBE Scale"),an=tr(layer,"ADBE Anchor Point"),ro=tr(layer,"ADBE Rotate Z"),po=tr(layer,"ADBE Position");
        if(layer.parent||layer.threeDLayer||!fixed(sc)||!fixed(an)||!fixed(ro)||Math.abs(ro.value)>0.01||sc.value[0]<=0||sc.value[1]<=0)
            fail(layer.name+" must be a fixed, non-rotated matte.");
        var xy;
        if(po.dimensionsSeparated){var xx=po.getSeparationFollower(0),yy=po.getSeparationFollower(1);if(!fixed(xx)||!fixed(yy))fail(layer.name+" position must not be animated.");xy=[xx.value,yy.value];}
        else {if(!fixed(po))fail(layer.name+" position must not be animated.");xy=po.value;}
        var r=layer.sourceRectAtTime(time,false),sx=sc.value[0]/100,sy=sc.value[1]/100;
        var L=xy[0]+(r.left-an.value[0])*sx,T=xy[1]+(r.top-an.value[1])*sy,W=r.width*sx,H=r.height*sy;
        if(Math.abs(L)>3||Math.abs(T-top)>3||Math.abs(W-c.width)>3||Math.abs(H-height)>3)
            fail(layer.name+" is not aligned to the selected window. Expected "+c.width+" x "+height+"; center "+c.width/2+", "+(top+height/2)+".");
    }
    function cueProperty(c,create){
        var l=named(c,"vt review cues",true);
        if(!l&&create){l=c.layers.addNull(c.duration);l.name="VT Review Cues";l.startTime=0;l.inPoint=0;l.outPoint=c.duration;l.shy=false;}
        if(!l)return null;
        var m=l.marker||l.property("ADBE Marker")||l.property("Marker");
        if(!m)fail("VT Review Cues has no accessible layer-marker property.");
        return m;
    }
    function safeMark(c,t,comment,frame){
        var m=cueProperty(c,true);
        if(m.numKeys){
            var at=m.nearestKeyIndex(t);
            if(Math.abs(m.keyTime(at)-t)<frame/2){
                var prev=m.keyValue(at).comment;
                if(prev===comment)return true;
                if(/^AUTO Focus|^LOCAL/.test(prev)&&/^REVIEW/.test(comment))return false;
                if(/^AUTO Focus|^LOCAL/.test(comment)&&/^AUTO Scan end/.test(prev))t=Math.max(0,t-frame);
            }
        }
        var mv=new MarkerValue(comment);
        m.setValueAtTime(t,mv);
        var k=m.nearestKeyIndex(t);
        if(Math.abs(m.keyTime(k)-t)>=frame/2||m.keyValue(k).comment!==comment)fail("Could not verify layer marker: "+comment);
        return true;
    }
    function ease(y,i){
        y.setInterpolationTypeAtKey(i,KeyframeInterpolationType.BEZIER,KeyframeInterpolationType.BEZIER);
        y.setTemporalEaseAtKey(i,[new KeyframeEase(0,33.333)],[new KeyframeEase(0,33.333)]);
    }
    var original=app.project.activeItem,copy=null,probe=null,stage="Initialize",progressUI=null;
    if(!(original instanceof CompItem)||!/^VT_EDIT\|/.test(original.comment||"")||!/mode=split/.test(original.comment||"")){alert("Open the correctly formatted Vertical Edit composition first.");return;}
    var split=Number(/top=(\d+)/.exec(original.comment)[1]);
    if(!confirm("Use this only for a mostly stationary software settings panel. It will fit the detail panel to 96% width, detect persistent visual changes, and propose sparse vertical pans. It cannot understand features or track people. Original stays unchanged."))return;
    var durationText=prompt("Control Change Scan\nALL = entire composition from 0\nREST = from playhead to end\n4-300 = short scan in seconds\n0 = format only\nOriginal stays unchanged. Large scans may take a long time.", "30");
    if(durationText===null)return;
    var mode=String(durationText).replace(/^\s+|\s+$/g,"").toUpperCase(),whole=mode==="ALL",rest=mode==="REST";
    var seconds=Number(durationText),formatOnly=!whole&&!rest&&seconds===0;
    if(!whole&&!rest&&(!isFinite(seconds)||(!formatOnly&&seconds<4)||seconds>300)){alert("Enter ALL, REST, 0 or 4-300 seconds.");return;}
    var frame=original.frameDuration,start=whole?0:Math.round(original.time/frame)*frame;
    var end=whole||rest?original.duration:Math.min(original.duration,start+Math.floor(seconds/frame)*frame);
    if(!formatOnly&&end-start<4){alert("Move to an earlier point with at least four seconds remaining.");return;}
    if(end-start>300&&!confirm("Scan "+((end-start)/60).toFixed(1)+" minutes continuously in one new composition? This can take considerable time. Save the project before starting. No intermediate project saves are made."))return;
    app.beginUndoGroup("Control Change Scan (new copy)");
    try{
        stage="Validate layer names and mattes";
        var d0=named(original,"pixel analysis"),s0=named(original,"detail view"),w0=named(original,"main view");
        var topWindow=named(original,"main window"),bottomWindow=named(original,"detail window");
        checkMatte(topWindow,w0,original,0,split,start);checkMatte(bottomWindow,s0,original,split,original.height-split,start);
        if(!(d0 instanceof AVLayer)||!(s0 instanceof AVLayer)||!d0.source||!s0.source||d0.source.id!==s0.source.id)fail("Pixel Analysis and Detail View must use the same source.");
        if(s0.threeDLayer||s0.parent||Math.abs(s0.source.pixelAspect-original.pixelAspect)>0.001||d0.timeRemapEnabled||s0.timeRemapEnabled||d0.stretch<=0||s0.stretch<=0)
            fail("Requires unparented, forward 2D footage with equal pixel aspect and no time remapping.");
        stage="Validate Detail View transforms";
        var scale0=tr(s0,"ADBE Scale"),anchor0=tr(s0,"ADBE Anchor Point"),rot0=tr(s0,"ADBE Rotate Z"),p0=tr(s0,"ADBE Position");
        if(!fixed(scale0)||!fixed(anchor0)||!fixed(rot0)||Math.abs(rot0.value)>0.01||scale0.value[1]<=0)fail("Detail View scale and anchor must be static; rotation zero.");
        if(!p0.dimensionsSeparated)fail("Select Detail View, press P, then Control-click Position and Separate Dimensions.");
        var x0=p0.getSeparationFollower(0),y0=p0.getSeparationFollower(1);
        // The original is retained; this script owns framing in its duplicate.
        // The uploaded project contains a legacy cursor expression and test keys.
        if(y0.expressionEnabled&&!confirm("Disable the existing Y expression in the new copy? The original composition will remain untouched."))return;
        if(x0.numKeys||x0.expressionEnabled)fail("Detail View already has horizontal animation. Run this scanner on the original formatted copy, or use manual focus instead.");
        var cleanKeys=false;

        stage="Validate detection mask";
        var masks0=d0.property("ADBE Mask Parade");
        if(!masks0||masks0.numProperties!==1)fail("Pixel Analysis requires exactly one stationary rectangle mask.");
        var box=bbox(masks0.property(1),d0.source.width,d0.source.height),band=(box.b-box.t)/CFG.bands;
        stage="Validate existing Detail View mask";
        var prevMasks=s0.property("ADBE Mask Parade");
        if(prevMasks&&prevMasks.numProperties>1)fail("Detail View has additional masks; preserve them manually.");
        if(prevMasks&&prevMasks.numProperties===1){
            var oldMask=prevMasks.property(1);
            if(!fixed(required(oldMask,"ADBE Mask Shape"))||!fixed(required(oldMask,"ADBE Mask Feather"))||!fixed(required(oldMask,"ADBE Mask Opacity"))||!fixed(required(oldMask,"ADBE Mask Offset")))
                fail("Detail View mask animation must be handled manually.");
        }
        stage="Read existing animation and scan range";
        var inside=0,prior=[],future=false;
        for(var k=1;!cleanKeys&&k<=y0.numKeys;k++){
            var kt=y0.keyTime(k);
            if(kt>=start-frame/2&&kt<end-frame/2)inside++;
            if(kt>=end-frame/2)future=true;
        }
        if(!formatOnly&&inside&&!confirm("The scan range contains "+inside+" existing Y keyframes. If useful new moves are found, replace those keys ONLY in the new copy? Outside keys are retained and converted to the new scale."))return;
        var markerSources=[original.markerProperty,cueProperty(original,false)];
        for(var mi=0;mi<markerSources.length;mi++){
            var originalMarkers=markerSources[mi];
            if(originalMarkers)for(k=1;k<=originalMarkers.numKeys;k++){
                var mt=originalMarkers.keyTime(k);
                if(mt<start&&mt>start-60&&/^AUTO Focus\b/.test(originalMarkers.keyValue(k).comment)){
                    var seen=false;for(var pi=0;pi<prior.length;pi++)if(Math.abs(prior[pi]-mt)<frame/2)seen=true;
                    if(!seen)prior.push(mt);
                }
            }
        }
        prior.sort(function(a,b){return a-b;});
        function detTime(t){return d0.startTime+(t-s0.startTime)*d0.stretch/s0.stretch;}
        function valid(t){var d=detTime(t);return t>=s0.inPoint&&t<s0.outPoint&&d>=Math.max(0,d0.inPoint)&&d<Math.min(original.duration,d0.outPoint);}
        if(!valid(start)||(!formatOnly&&!valid(end-frame)))fail("Scan is outside matching Detail View/Pixel Analysis footage times.");
        var a=anchor0.value,oldS=scale0.value[1]/100,newS=original.width*0.96/(box.r-box.l),center=split+(original.height-split)/2;
        var geo={anchor:a[1],scale:newS,top:split,height:original.height-split,center:center,min:original.height-(box.b-a[1])*newS,max:split-(box.t-a[1])*newS};
        var fixedPanel=geo.min>geo.max;
        function transfer(y){return fixedPanel?center-((box.t+box.b)/2-a[1])*newS:clamp(center+(y-center)*newS/oldS,geo.min,geo.max);}
        var initial=transfer(y0.valueAtTime(start,true)),endOld=transfer(y0.valueAtTime(Math.min(original.duration-frame,end),true));
        // Only the copy receives framing or animation edits.
        stage="Duplicate composition";
        copy=original.duplicate();copy.name=original.name+" - Control Cues";copy.comment=original.comment;
        var d=named(copy,"pixel analysis"),s=named(copy,"detail view");
        d.locked=false;s.locked=false;d.enabled=true;
        var ref=named(copy,"analysis reference",true);
        if(!formatOnly){
        stage="Configure Time Difference";
        var fx=findEffect(d);fx.enabled=true;
        var offset=effectParam(fx,"time offset (sec)","ADBE Difference-0002")||effectParam(fx,"time offset");
        var abs=effectParam(fx,"absolute difference","ADBE Difference-0004");
        if(offset){if(!fixed(offset))fail("Time Difference offset is animated.");offset.setValue(-0.5);}
        if(abs){if(!fixed(abs))fail("Time Difference Absolute Difference is animated.");abs.setValue(1);}
        // If the target is a separate reference, its footage and timing must match.
        var target=effectParam(fx,"target","ADBE Difference-0001");
        if(target&&typeof target.value==="number"&&target.value>0){
            var tl=copy.layer(target.value);
            if(!tl||!tl.source||tl.source.id!==d.source.id||Math.abs(tl.startTime-d.startTime)>frame/2||Math.abs(tl.stretch-d.stretch)>0.001||tl.timeRemapEnabled)
                fail("Time Difference Target must use the same aligned footage (Pixel Analysis or Reference).");
        }
        if(ref)ref.locked=false;
        if(ref&&(!ref.source||ref.source.id!==d.source.id||Math.abs(ref.startTime-d.startTime)>frame/2||Math.abs(ref.stretch-d.stretch)>0.001||ref.timeRemapEnabled))
            fail("Reference is not aligned with Pixel Analysis.");
        }
        stage="Fit Detail View scale and position";
        var p=tr(s,"ADBE Position"),x=p.getSeparationFollower(0),y=p.getSeparationFollower(1);
        if(x.expressionEnabled)x.expressionEnabled=false;
        if(y.expressionEnabled)y.expressionEnabled=false;
        for(k=x.numKeys;k>=1;k--)x.removeKey(k);
        if(cleanKeys)for(k=y.numKeys;k>=1;k--)y.removeKey(k);
        tr(s,"ADBE Scale").setValue([newS*100,newS*100]);x.setValue(copy.width/2-((box.l+box.r)/2-a[0])*newS);
        if(y.numKeys){for(k=1;k<=y.numKeys;k++)y.setValueAtKey(k,transfer(y.keyValue(k)));}
        else y.setValue(initial);
        stage="Create or update Detail View mask";
        var masks=s.property("ADBE Mask Parade"),m=masks.numProperties?masks.property(1):masks.addProperty("ADBE Mask Atom");
        m.name="Detail panel bounds";m.maskMode=MaskMode.ADD;m.inverted=false;
        required(m,"ADBE Mask Shape").setValue(rect(box));required(m,"ADBE Mask Feather").setValue([0,0]);
        required(m,"ADBE Mask Opacity").setValue(100);required(m,"ADBE Mask Offset").setValue(0);
        var summary="",plan={moves:[],stats:{visible:0,small:0,dwell:0,budget:0},last:initial};
        if(!formatOnly&&!fixedPanel){
            stage="Create temporary pixel probe";
            probe=copy.layers.addNull(copy.duration);probe.name="__Temporary Handoff Probe";
            var pt=probe.property("ADBE Effect Parade").addProperty("ADBE Point Control").property(1);
            var expr=[
                "var L=thisComp.layer("+d.index+"), x="+((box.l+box.r)/2)+", y0="+box.t+", h="+band+", n="+CFG.bands+";",
                "var a=[],peak=0,k=0,active=0,total=0;",
                "for(var i=0;i<n;i++){var c=L.sampleImage([x,y0+(i+0.5)*h],["+((box.r-box.l)/2)+",h/2],true,time);var v=(Math.abs(c[0])+Math.abs(c[1])+Math.abs(c[2]))/3;a[i]=v;total+=v;if(v>peak){peak=v;k=i;}}",
                "var cut=Math.max("+CFG.threshold+",peak*0.25);for(var i=0;i<n;i++){if(a[i]>=cut)active++;}",
                "var local=0,w=0;for(var i=Math.max(0,k-1);i<=Math.min(n-1,k+1);i++){local+=a[i];w+=a[i]*(y0+(i+0.5)*h);}",
                "if(peak<"+CFG.threshold+")[-1,peak];else if(active>9||local<total*0.38||local<=0)[-2,peak];else[w/local,peak];"
            ].join("\n");
            pt.expression=expr;
            var samples=[],maximum=0;
            stage="Sample Time Difference";
            progressUI=openProgress();
            scanBlocks(start,end,frame,CFG.step,300,function(st){
                var v=pt.valueAtTime(detTime(st),false);
                if(pt.expressionError)fail("Pixel probe: "+pt.expressionError);
                if(!v||!isFinite(v[0])||!isFinite(v[1]))fail("Invalid pixel result.");
                samples.push({t:st,y:v[0],peak:v[1]});maximum=Math.max(maximum,v[1]);
            },function(n,total,st){
                progress(progressUI,total?0.80*n/total:0.8,"Analyzing "+((st-start)/60).toFixed(1)+" / "+((end-start)/60).toFixed(1)+" min; "+n+" / "+total+" samples");
            });
            var grouped=collectBursts(samples,band,CFG),confirmed=[],rejectStable=0,edge=0,recovered=0,reviewTimes=[],reviewCount=0;
            // Compare the ORIGINAL pixels before and after each localized event.
            // Accept only if a local patch stays different across two post-event observations.
            // This is conservative visual evidence, not semantic feature recognition.
            stage="Validate persistent changes";
            for(k=0;k<grouped.events.length;k++){
                if(k%10===0)progress(progressUI,0.8+0.08*k/Math.max(1,grouped.events.length),"Validating local changes "+k+" / "+grouped.events.length);
                var ev=grouped.events[k],pre=ev.start-0.55,postA=ev.end+0.20,postB=ev.end+0.55;
                if(pre<start||postB>=end||!valid(pre)||!valid(postA)||!valid(postB)){edge++;continue;}
                var top=Math.max(box.t,ev.y-band),bottom=Math.min(box.b,ev.y+band);
                var validation=[
                    "var L=thisComp.layer("+d.index+"), a="+detTime(pre)+",b="+detTime(postA)+",c="+detTime(postB)+";",
                    "var x0="+box.l+",w="+((box.r-box.l)/5)+",y0="+top+",h="+((bottom-top)/3)+";",
                    "function delta(p,q){return (Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1])+Math.abs(p[2]-q[2]))/3;}",
                    "var stable=0,peak=0;",
                    "for(var i=0;i<5;i++)for(var j=0;j<3;j++){var p=[x0+(i+0.5)*w,y0+(j+0.5)*h],r=[w/2,h/2];var x=L.sampleImage(p,r,false,a),y=L.sampleImage(p,r,false,b),z=L.sampleImage(p,r,false,c);var d1=delta(x,y),d2=delta(x,z),dr=delta(y,z),m=Math.min(d1,d2);if(m>0.004&&dr<m*0.40+0.002){stable++;peak=Math.max(peak,m);}}",
                    "[stable,peak]"
                ].join("\n");
                pt.expression=validation;
                var state=pt.valueAtTime(detTime(ev.start),false);
                if(pt.expressionError)fail("Persistence check: "+pt.expressionError);
                if(state&&state[0]>=1&&state[1]>=0.004)confirmed.push(ev);else rejectStable++;
            }
            // A broad Time Difference response may include a scroll or page change.
            // Recover it ONLY when raw source pixels show a spatially localized,
            // enduring before/after change. Otherwise make one review cue, no pan.
            stage="Recover localized changes from broad activity";
            for(k=0;k<grouped.broadRanges.length;k++){
                if(k%5===0)progress(progressUI,0.88+0.08*k/Math.max(1,grouped.broadRanges.length),"Reviewing broad changes "+k+" / "+grouped.broadRanges.length);
                var be=grouped.broadRanges[k],bp=be.start-0.55,ba=be.end+0.30,bb=be.end+0.65;
                var bt=Math.min(end-frame,Math.max(start,Math.round(be.end/frame)*frame));
                if(!be.settled||bp<start||bb>=end||!valid(bp)||!valid(ba)||!valid(bb)){reviewTimes.push(bt);continue;}
                var broadValidation=[
                    "var L=thisComp.layer("+d.index+"),a="+detTime(bp)+",b="+detTime(ba)+",c="+detTime(bb)+";",
                    "var x0="+box.l+",w="+((box.r-box.l)/4)+",y0="+box.t+",h="+band+",n="+CFG.bands+";",
                    "function delta(p,q){return (Math.abs(p[0]-q[0])+Math.abs(p[1]-q[1])+Math.abs(p[2]-q[2]))/3;}",
                    "var scores=[],peak=0,idx=0,total=0,active=0;",
                    "for(var j=0;j<n;j++){var row=0;for(var i=0;i<4;i++){var p=[x0+(i+0.5)*w,y0+(j+0.5)*h],r=[w/2,h/2];var q=L.sampleImage(p,r,false,a),s=L.sampleImage(p,r,false,b),t=L.sampleImage(p,r,false,c);var m=Math.min(delta(q,s),delta(q,t));if(m>0.004&&delta(s,t)<m*0.40+0.002)row+=m;}scores[j]=row;total+=row;if(row>peak){peak=row;idx=j;}}",
                    "var cut=Math.max(0.004,peak*0.20),local=0,y=0;for(var j=0;j<n;j++){if(scores[j]>=cut)active++;if(Math.abs(j-idx)<=1){local+=scores[j];y+=scores[j]*(y0+(j+0.5)*h);}}",
                    "if(peak>=0.008&&active<=6&&local>=total*0.58&&local>0)[y/local,peak];else[-1,peak];"
                ].join("\n");
                pt.expression=broadValidation;
                var recoveredState=pt.valueAtTime(detTime(be.end),false);
                if(pt.expressionError)fail("Broad recovery: "+pt.expressionError);
                if(recoveredState&&isFinite(recoveredState[0])&&recoveredState[0]>=box.t&&recoveredState[0]<=box.b&&recoveredState[1]>=0.008){
                    confirmed.push({start:bt,end:bt,y:recoveredState[0],peak:recoveredState[1]});recovered++;
                }else reviewTimes.push(bt);
            }
            confirmed.sort(function(a,b){return a.start-b.start;});
            stage="Plan and write focus keyframes";
            progress(progressUI,0.97,"Writing focus keyframes and verified event markers...");
            probe.remove();probe=null;
            plan=planMoves(confirmed,geo,initial,start,end,frame,CFG,prior);
            if(plan.moves.length){
                // Keep all keys outside the chosen range. Add a boundary hold only
                // if later authored keys need a controlled return to their prior trajectory.
                for(k=y.numKeys;k>=1;k--)if(y.keyTime(k)>=start-frame/2&&y.keyTime(k)<end-frame/2)y.removeKey(k);
                var times=plan.times,values=plan.values;
                if(future&&end<copy.duration&&Math.abs(endOld-plan.last)>0.01){
                    var guard=Math.max(times[times.length-1],end-Math.max(frame,Math.round(CFG.transition/frame)*frame));
                    if(guard>times[times.length-1]+frame/2){times.push(guard);values.push(plan.last);}
                    times.push(end);values.push(endOld);
                }else if(future&&end<copy.duration){times.push(end);values.push(plan.last);}
                y.setValuesAtTimes(times,values);
                for(k=0;k<times.length;k++){var ki=y.nearestKeyIndex(times[k]);if(Math.abs(y.keyTime(ki)-times[k])<frame/2)ease(y,ki);}

            }
            stage="Write and verify local-event markers";
            var localCount=0;
            for(k=0;k<confirmed.length;k++){
                var ct=Math.round(confirmed[k].start/frame)*frame,moved=false;
                for(var j=0;j<plan.moves.length;j++)if(Math.abs(plan.moves[j].time-ct)<frame/2){moved=true;break;}
                if(ct>=start&&ct<end){
                    safeMark(copy,ct,(moved?"AUTO Focus":"LOCAL")+" | Y="+confirmed[k].y.toFixed(2)+" | "+(moved?"pan - review":"no automatic pan - review"),frame);
                    localCount++;
                }
            }
            stage="Write and verify broad review markers";
            // Review cues are capped separately from keyframes, and add no animation.
            var lastReview=-Infinity,reviewHistory=[];
            for(k=0;k<reviewTimes.length;k++){
                var rt=reviewTimes[k];while(reviewHistory.length&&reviewHistory[0]<=rt-60)reviewHistory.shift();
                if(rt-lastReview<2.5||reviewHistory.length>=8)continue;
                if(safeMark(copy,rt,"REVIEW | broad UI change - choose control if needed",frame)){reviewCount++;lastReview=rt;reviewHistory.push(rt);}
            }
            summary="Scanned "+samples.length+" samples; peak "+maximum.toFixed(4)+".\n"+
              "Samples: "+grouped.stats.localSamples+" localized, "+grouped.stats.broadSamples+" broad, "+grouped.stats.quietSamples+" quiet.\n"+
              "Broad ranges: "+grouped.stats.broad+"; recovered local change: "+recovered+"; review markers: "+reviewCount+".\n"+
              "Short or unresolved: "+grouped.stats.shortEvents+"; scattered: "+grouped.stats.spread+".\n"+
              "Persistent localized candidates: "+confirmed.length+"; local markers: "+localCount+"; failed persistence: "+rejectStable+"; boundary: "+edge+".\n"+
              "Already visible: "+plan.stats.visible+"; tiny/clamped: "+plan.stats.small+"; dwell/rate limit: "+(plan.stats.dwell+plan.stats.budget)+".";
        }else summary=formatOnly?"Formatting only: no automatic analysis or new movement.":"The full panel fits vertically at its correct width. No panning is necessary.";
        // Analysis layers stay available but invisible. Never attempt to set Solo on disabled layers.
        stage="Restore preview and add review markers";
        var note="";
        for(k=1;k<=copy.numLayers;k++)try{var l=copy.layer(k);if(l.enabled&&l.solo)l.solo=false;}catch(ignore){note="Check Solo switches in the copy.";}
        try{d.enabled=false;if(d.hasAudio)d.audioEnabled=false;if(ref){ref.enabled=false;if(ref.hasAudio)ref.audioEnabled=false;}s.enabled=true;named(copy,"main view").enabled=true;}catch(ignore){note+=" Hide analysis layers and show Main View/Detail View manually.";}
        stage="Write and verify scan-end marker";
        if(!formatOnly&&end<copy.duration)safeMark(copy,end,"AUTO Scan end - next range starts here",frame);
        try{copy.openInViewer();copy.time=start;}catch(ignore){note+=" Open the Handoff copy manually.";}
        stage="Verify output keyframes";
        var finalY=tr(named(copy,"detail view"),"ADBE Position").getSeparationFollower(1);
        var moveCount=plan.moves.length,actualKeys=finalY.numKeys,motionReport,rangeReport;
        if(moveCount>0){
            if(actualKeys<plan.times.length)fail("Expected planned Y keyframes but found only "+actualKeys+".");
            for(k=0;k<plan.times.length;k++){
                var verifyIndex=finalY.nearestKeyIndex(plan.times[k]);
                if(Math.abs(finalY.keyTime(verifyIndex)-plan.times[k])>=frame/2||Math.abs(finalY.keyValue(verifyIndex)-plan.values[k])>0.05)
                    fail("Generated Y keyframe readback mismatch at "+fmt(plan.times[k])+" sec.");
            }
            motionReport="Verified "+plan.times.length+" written Y keyframes. Review the proposed movements.";
        }else if(cleanKeys){motionReport="No new movements. Legacy Y keys removed from the copy.";}
        else{motionReport="No new movements. Existing fitted Y keys retained.";}
        rangeReport="Scanned "+fmt(start)+"-"+fmt(end)+" sec. Cues are on the VT Review Cues layer.";
        if(formatOnly)rangeReport="Formatting only. No analysis performed.";
        progress(progressUI,1,"Complete");closeProgress(progressUI);progressUI=null;
        alert("Handoff copy created. "+moveCount+" actual focus movements.\n"+summary+"\n\n"+
            "Full composition duration retained. Detail View fitted to 96% of frame width. No trimming or automatic captions.\n"+
            "Total Detail View Y keyframes: "+actualKeys+". "+motionReport+"\n"+rangeReport+"\n"+note);
    }catch(e){
        closeProgress(progressUI);progressUI=null;
        if(copy)try{copy.remove();}catch(ignore){}
        alert("Control scan stopped; original composition unchanged.\nStep: "+stage+"\n"+e.toString()+"\nScript line: "+(e.line||"unavailable"));
    }finally{closeProgress(progressUI);app.endUndoGroup();}
}());
