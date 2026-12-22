// Vertical Video Toolkit 1 - choose what the viewer should see.
(function(){
    function fail(s){throw Error(s);}
    function tr(l,n){return l.property("ADBE Transform Group").property(n);}
    function guide(c,name,color,x,y,w,h){
        var l=c.layers.addSolid(color,name,Math.round(w),Math.round(h),1,c.duration);
        l.guideLayer=true;tr(l,"ADBE Position").setValue([x,y]);tr(l,"ADBE Opacity").setValue(25);return l;
    }
    var c=null;
    try{
        var sel=app.project.selection,item=sel.length===1?sel[0]:null;
        if(!(item instanceof FootageItem)&&!(item instanceof CompItem)){
            alert("In the Project panel (not Timeline), click the original video once. Then run this script again.");return;
        }
        if(!item.hasVideo||item.duration<=0||item.width<32||item.height<32||Math.abs(item.pixelAspect-1)>0.001)fail("Choose a video or composition with square pixels and a valid duration.");
        if(item instanceof FootageItem&&item.footageMissing)fail("The source video is missing. Relink it first.");
        var pick=prompt("How should the vertical video look?\n1 - One full-screen picture (people, products, scenery)\n2 - Two windows, 50/50 (tutorials)\n3 - Two windows, 60/40\n4 - Two windows, 70/30\n\nOutput: 1080 x 1920, 30 fps. Original stays unchanged.","1");
        if(pick===null)return;
        var n=Number(pick),split=n>1,top=n===1?1920:n===2?960:n===3?1152:n===4?1344:0;
        if(!top)fail("Enter 1, 2, 3 or 4.");
        app.beginUndoGroup("Choose picture areas");
        try{
            c=app.project.items.addComp(item.name+" - Choose Areas",item.width,item.height,1,item.duration,Math.max(1,Math.min(99,item.frameRate||30)));
            c.comment="VT_SETUP|top="+top+"|mode="+(split?"split":"single");
            var l=c.layers.add(item);l.name="VT Original Video";l.locked=true;
            var w=item.width,h=item.height;
            guide(c,"VT Main Area",[0.12,0.65,1],split?w*0.35:w/2,h/2,split?w*0.70:w,h);
            if(split)guide(c,"VT Detail Area",[1,0.66,0.10],w*0.85,h/2,w*0.30,h);
            c.openInViewer();
            alert("Choose Areas created.\n\nBlue = main picture. "+(split?"Gold = detail picture. ":"")+"\nSelect a colored layer in the Timeline and press V. Drag its edges/corners to resize, and drag the middle to move it. Cover the WHOLE region you might want to show, not just one button. Keep the boxes inside the original video.\n\nWhen ready, run 02 Build Vertical Edit.");
        }catch(e){if(c)try{c.remove();}catch(ignore){}throw e;}finally{app.endUndoGroup();}
    }catch(e){alert("Choose Areas stopped.\n"+e.toString()+"\nLine: "+(e.line||"?"));}
}());
