// One keyframe per target. Convert long interpolation gaps into short eased moves.
// Only a new composition is edited.
(function(){
    var comp = app.project.activeItem, copy = null;
    function findSidebar(c) {
        var item = null;
        for(var i=1;i<=c.numLayers;i++) if(c.layer(i).name.toLowerCase()==="sidebar"){
            if(item) throw new Error("More than one Sidebar layer."); item=c.layer(i);
        }
        if(!item) throw new Error("Name the bottom footage layer Sidebar.");
        return item;
    }
    function getY(layer) {
        var p=layer.property("ADBE Transform Group").property("ADBE Position");
        if(!p.dimensionsSeparated) throw new Error("Separate Sidebar Position dimensions first.");
        var y=p.getSeparationFollower(1);
        if(y.expressionEnabled) throw new Error("Disable the Sidebar Y Position expression first.");
        return y;
    }
    function ease(y,i){
        y.setInterpolationTypeAtKey(i,KeyframeInterpolationType.BEZIER,KeyframeInterpolationType.BEZIER);
        y.setTemporalEaseAtKey(i,[new KeyframeEase(0,33.333)],[new KeyframeEase(0,33.333)]);
    }
    if(!(comp instanceof CompItem)){ alert("Open your Land Kit composition first."); return; }
    var input=prompt("Transition length in frames. 10 is about 0.33 seconds at 30 FPS.", "10");
    if(input===null) return;
    var frames=Number(input);
    if(!isFinite(frames)||frames<2||frames>60||frames!==Math.floor(frames)){alert("Enter 2–60 whole frames.");return;}
    app.beginUndoGroup("LandKit Focus Cues (copy)");
    try{
        var originalY=getY(findSidebar(comp));
        if(originalY.numKeys<2) throw new Error("Place at least two Y Position keyframes first.");
        copy=comp.duplicate(); copy.name=comp.name+" - Smooth Focus";
        var sidebar=findSidebar(copy); sidebar.locked=false;
        var y=getY(sidebar), ts=[], vs=[], i, additions=0, transition=frames*comp.frameDuration;
        for(i=1;i<=y.numKeys;i++){ts.push(y.keyTime(i));vs.push(y.keyValue(i));}
        for(i=1;i<ts.length;i++){
            if(Math.abs(vs[i]-vs[i-1])>0.01 && ts[i]-ts[i-1]>transition+comp.frameDuration/2){
                y.setValueAtTime(ts[i]-transition,vs[i-1]); additions++;
            }
        }
        for(i=1;i<=y.numKeys;i++) ease(y,i);
        try{copy.openInViewer();}catch(ignore){}
        alert("Created a separate Smooth Focus composition. "+additions+" hold keyframes added; all original target times and values retained. Review it before use.");
    }catch(e){
        if(copy)try{copy.remove();}catch(ignore){}
        alert("Stopped; original unchanged.\n"+e.toString());
    }finally{app.endUndoGroup();}
}());
