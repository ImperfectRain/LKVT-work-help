// Vertical Video Toolkit 5 - preserve the editable project and check delivery.
(function(){
    var src=app.project.activeItem,c=null;
    if(!(src instanceof CompItem)||!/^VT_EDIT\|/.test(src.comment||"")){alert("Open the finished vertical composition first.");return;}
    if(!confirm("Create a clean handoff copy? This keeps the complete duration, original media links, and editable keyframes. It does not export or delete the original."))return;
    app.beginUndoGroup("Prepare vertical handoff");
    try{
        c=src.duplicate();c.comment=src.comment;c.name=src.name+" - Ready for Review";
        var helper={"VT Focus Backdrop":true,"VT Focus Picture":true,"VT Yellow Target":true},warnings=[],seen={},missing=[];
        for(var i=c.numLayers;i>=1;i--){var l=c.layer(i);
            if(helper[l.name]){l.locked=false;l.remove();continue;}
            if(l.name==="Pixel Analysis"||l.name==="Analysis Reference"){l.locked=false;l.enabled=false;if(l.hasAudio)l.audioEnabled=false;}
            if(l.enabled&&l.solo)warnings.push("Solo enabled on "+l.name);
        }
        function inspect(comp){
            if(seen[comp.id])return;seen[comp.id]=true;
            for(var j=1;j<=comp.numLayers;j++){
                var a=comp.layer(j),s=a.source;if(!s)continue;
                if(s instanceof FootageItem&&s.footageMissing)missing.push(s.name);
                if(s instanceof CompItem)inspect(s);
            }
        }
        inspect(c);if(missing.length)warnings.push("Missing media: "+missing.join(", "));
        if(c.width!==1080||c.height!==1920)warnings.push("Unexpected picture dimensions.");
        c.workAreaStart=0;c.workAreaDuration=c.duration;c.openInViewer();
        alert("Ready for Review copy created.\n"+c.width+" x "+c.height+" | "+c.frameRate+" fps | "+(c.duration/60).toFixed(2)+" min\n"+(warnings.length?"CHECK BEFORE HANDOFF:\n"+warnings.join("\n"):"No missing media or enabled Solo switches found.")+"\n\nSave your project. Give your boss the AEP plus its source video files. To gather these in After Effects use File > Dependencies > Collect Files. This script does not render or copy the media.");
    }catch(e){if(c)try{c.remove();}catch(ignore){}alert("Handoff stopped; original unchanged.\n"+e.toString());}finally{app.endUndoGroup();}
}());
