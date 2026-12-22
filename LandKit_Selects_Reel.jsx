// Assemble source intervals around user labels or Sidebar Y Position changes.
// Generates a NEW review reel; source comp is never modified.
(function(){
    var source=app.project.activeItem, output=null;
    function findSidebar(c) {
        var found=null;
        for(var i=1;i<=c.numLayers;i++) if(c.layer(i).name.toLowerCase()==="sidebar"){
            if(found)throw new Error("More than one Sidebar layer.");found=c.layer(i);
        }
        if(!found)throw new Error("Name the bottom footage Sidebar, or add LK: composition markers.");
        return found;
    }
    if(!(source instanceof CompItem)){alert("Open the finished or test Land Kit composition first.");return;}
    var raw=prompt("Seconds BEFORE each focus change (lead-in).","1.5");
    if(raw===null)return;
    var pre=Number(raw);
    raw=prompt("Seconds AFTER each focus change (show the result).","3");
    if(raw===null)return;
    var post=Number(raw);
    if(!isFinite(pre)||!isFinite(post)||pre<0||pre>15||post<0.5||post>20){alert("Lead 0–15 seconds, result 0.5–20 seconds.");return;}
    app.beginUndoGroup("LandKit Selects Reel");
    try{
        var i,f=source.frameDuration,events=[],markers=source.markerProperty, limitStart=source.workAreaStart,limitEnd=Math.min(source.duration,limitStart+source.workAreaDuration);
        if(limitEnd-limitStart<f)throw new Error("Set a valid work area.");
        for(i=1;i<=source.numLayers;i++){
            var layer=source.layer(i),name=layer.name.toLowerCase();
            if(layer.solo)throw new Error("Turn off Solo switches before building a reel.");
            if((name==="reference"||name==="change detection")&&layer.enabled)throw new Error("Hide Change Detection and Reference before building a reel.");
        }
        if(markers)for(i=1;i<=markers.numKeys;i++){
            var mk=markers.keyValue(i),label=mk.comment,t=markers.keyTime(i);
            if(/^LK:\s*\S/i.test(label)&&t>=limitStart&&t<limitEnd)
                events.push({t:t,tail:Math.max(post,mk.duration||0),label:label.replace(/^LK:\s*/i,"")});
        }
        var manual=events.length>0;
        if(!manual){
            var p=findSidebar(source).property("ADBE Transform Group").property("ADBE Position");
            if(!p.dimensionsSeparated)throw new Error("Separate Sidebar Position dimensions or add LK: markers.");
            var y=p.getSeparationFollower(1);
            if(y.expressionEnabled)throw new Error("Bake or disable the Y Position expression first.");
            for(i=2;i<=y.numKeys;i++){
                var kt=y.keyTime(i);
                if(kt>=limitStart&&kt<limitEnd&&Math.abs(y.keyValue(i)-y.keyValue(i-1))>=5)
                    events.push({t:kt,tail:post,label:"Focus change"});
            }
        }
        if(!events.length)throw new Error("No eligible events in the work area. Add a few LK: feature markers or animate Sidebar Y Position.");
        events.sort(function(a,b){return a.t-b.t;});
        var ranges=[],lo=Math.ceil(limitStart/f-0.0001)*f,hi=Math.floor(limitEnd/f+0.0001)*f;
        for(i=0;i<events.length;i++){
            var a=Math.max(lo,Math.floor((events[i].t-pre)/f+0.0001)*f),b=Math.min(hi,Math.ceil((events[i].t+events[i].tail)/f-0.0001)*f);
            if(b-a<f/2)continue;
            var last=ranges.length?ranges[ranges.length-1]:null;
            if(last&&a<=last.b+0.25){last.b=Math.max(last.b,b);last.count++;}
            else ranges.push({a:a,b:b,count:1,label:events[i].label});
        }
        if(!ranges.length)throw new Error("No complete source intervals in the work area.");
        var duration=0;
        for(i=0;i<ranges.length;i++)duration+=ranges[i].b-ranges[i].a;
        duration=Math.round(duration/f)*f;
        output=app.project.items.addComp(source.name+" - Selects",source.width,source.height,source.pixelAspect,duration,source.frameRate);
        output.parentFolder=source.parentFolder;
        var cursor=0;
        for(i=0;i<ranges.length;i++){
            var r=ranges[i],len=r.b-r.a,l=output.layers.add(source);
            l.name="Select "+(i+1)+" - "+r.label;
            l.startTime=cursor-r.a;l.inPoint=cursor;l.outPoint=cursor+len;
            if(output.markerProperty)output.markerProperty.setValueAtTime(cursor,new MarkerValue(r.label));
            cursor+=len;
        }
        try{output.openInViewer();}catch(ignore){}
        alert("Created "+ranges.length+" chronological selects from "+events.length+" "+(manual?"labeled markers":"focus changes")+".\nReel duration: "+duration.toFixed(1)+" seconds.\nNo playback speed changes; source comp untouched. Review the cuts before delivery.");
    }catch(e){
        if(output)try{output.remove();}catch(ignore){}
        alert("Stopped; original unchanged.\n"+e.toString());
    }finally{app.endUndoGroup();}
}());
