// Creates restrained, readable feature captions from explicitly named LK: composition markers.
// Duplicates the original; never invents product descriptions.
(function(){
    var source=app.project.activeItem,copy=null;
    if(!(source instanceof CompItem)){alert("Open the Land Kit composition first.");return;}
    var markers=source.markerProperty,cues=[],i;
    if(markers)for(i=1;i<=markers.numKeys;i++){
        var m=markers.keyValue(i),t=markers.keyTime(i);
        if(/^LK:\s*\S/i.test(m.comment))cues.push({time:t,text:m.comment.replace(/^LK:\s*/i,"").replace(/[\r\n]+/g," "),duration:m.duration});
    }
    if(!cues.length){alert("Add composition markers with comments such as LK: Show Contours. The script uses exactly your feature names.");return;}
    app.beginUndoGroup("LandKit Feature Captions (copy)");
    try{
        copy=source.duplicate();copy.name=source.name+" - Feature Captions";
        var count=0,f=copy.frameDuration;
        for(i=0;i<cues.length;i++){
            var cue=cues[i],start=cue.time,end=Math.min(copy.duration,start+(cue.duration>0?Math.min(8,cue.duration):2.8),i+1<cues.length?cues[i+1].time:copy.duration);
            if(start<0||end-start<2*f)continue;
            var l=copy.layers.addText(cue.text);
            l.name="Caption - "+cue.text;
            l.startTime=start;l.inPoint=start;l.outPoint=end;
            var st=l.property("ADBE Text Properties").property("ADBE Text Document"),td=st.value;
            td.fontSize=copy.width*0.05;td.applyFill=true;td.fillColor=[1,1,1];
            td.applyStroke=true;td.strokeColor=[0.04,0.04,0.04];td.strokeWidth=copy.width*0.004;
            td.strokeOverFill=false;td.justification=ParagraphJustification.CENTER_JUSTIFY;
            st.setValue(td);
            var bounds=l.sourceRectAtTime(start,false);
            var transform=l.property("ADBE Transform Group");
            transform.property("ADBE Anchor Point").setValue([bounds.left+bounds.width/2,bounds.top+bounds.height/2]);
            var sz=Math.min(100,100*(copy.width*0.86)/Math.max(1,bounds.width),100*(copy.height*0.10)/Math.max(1,bounds.height));
            transform.property("ADBE Scale").setValue([sz,sz]);
            transform.property("ADBE Position").setValue([copy.width/2,copy.height*0.065]);
            var opacity=transform.property("ADBE Opacity"),fade=Math.min(4*f,(end-start)/3);
            opacity.setValuesAtTimes([start,start+fade,end-fade,end],[0,100,100,0]);
            count++;
        }
        if(!count)throw new Error("No captions had a usable duration.");
        try{copy.openInViewer();}catch(ignore){}
        alert("Created "+count+" feature captions in a new composition. Review wording and placement; original unchanged.");
    }catch(e){
        if(copy)try{copy.remove();}catch(ignore){}
        alert("Stopped; original unchanged.\n"+e.toString());
    }finally{app.endUndoGroup();}
}());
