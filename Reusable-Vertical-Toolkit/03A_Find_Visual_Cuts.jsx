// Optional: mark visual shot changes, without cutting or reframing footage.
(function(){
    var src=app.project.activeItem,c=null;
    if(!(src instanceof CompItem)||!/^VT_EDIT\|/.test(src.comment||"")){alert("Open the Vertical Edit from step 02.");return;}
    if(!confirm("Find shot changes in a new copy? This works best with already edited video. It does not detect people, speech or important events within a shot. Your original is unchanged."))return;
    app.beginUndoGroup("Find visual cuts");
    try{
        c=src.duplicate();c.name=src.name+" - Shot Cues";
        var l=c.layer("Main View");
        if(!l||!(l.source instanceof FootageItem)||l.timeRemapEnabled||typeof l.doSceneEditDetection!=="function"||typeof SceneEditDetectionMode==="undefined")throw Error("Scene Edit Detection requires ordinary video footage and a compatible After Effects version. Skip to step 04.");
        if(c.layer("VT Scene Cues")){var old=c.layer("VT Scene Cues");old.locked=false;old.remove();}
        var times=l.doSceneEditDetection(SceneEditDetectionMode.NONE);
        var cue=c.layers.addNull(c.duration);cue.name="VT Scene Cues";cue.startTime=0;cue.inPoint=0;cue.outPoint=c.duration;
        var m=cue.marker||cue.property("ADBE Marker"),count=0;
        for(var i=0;i<times.length;i++){
            var t=times[i];if(t<0||t>=c.duration)continue;
            m.setValueAtTime(t,new MarkerValue("SHOT | Review framing"));count++;
        }
        if(m.numKeys!==count)throw Error("Could not verify shot markers.");
        c.openInViewer();alert("Found "+count+" visual cut cues. Nothing was trimmed or animated. Use 04 to review and frame important shots.");
    }catch(e){if(c)try{c.remove();}catch(ignore){}alert("Shot scan stopped; original unchanged.\n"+e.toString());}finally{app.endUndoGroup();}
}());
