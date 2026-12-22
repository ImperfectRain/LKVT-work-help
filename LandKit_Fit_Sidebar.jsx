// Fit the complete Land Kit settings panel to the bottom half without stretching.
// Uses the existing Change Detection mask as the source-space panel boundary.
// Creates a new composition; existing Y cues are converted to the new zoom.
(function(){
    var comp=app.project.activeItem,copy=null;
    function fail(m){throw new Error(m);}
    function named(c,n){
        var match=null;
        for(var i=1;i<=c.numLayers;i++)if(c.layer(i).name.toLowerCase()===n){
            if(match)fail("More than one layer named "+n+".");match=c.layer(i);
        }
        if(!match)fail("Missing layer "+n+". Open the framing composition, not the nested Selects reel.");
        return match;
    }
    function tr(l,n){return l.property("ADBE Transform Group").property(n);}
    function fixed(p){return p.numKeys===0&&!p.expressionEnabled;}
    function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
    if(!(comp instanceof CompItem)){alert("Open the Land Kit framing composition first.");return;}
    app.beginUndoGroup("LandKit Fit Sidebar (copy)");
    try{
        var sd=named(comp,"change detection"),ss=named(comp,"sidebar");
        if(!(ss instanceof AVLayer)||!(sd instanceof AVLayer)||!ss.source||!sd.source||ss.source.id!==sd.source.id)fail("Sidebar and Change Detection must share the source footage.");
        if(ss.parent||ss.threeDLayer||Math.abs(ss.source.pixelAspect-comp.pixelAspect)>0.001)fail("Requires square/equal pixel aspect, unparented 2D footage.");
        var scale=tr(ss,"ADBE Scale"),anchor=tr(ss,"ADBE Anchor Point"),rotation=tr(ss,"ADBE Rotate Z"),position=tr(ss,"ADBE Position");
        if(!fixed(scale)||!fixed(anchor)||!fixed(rotation)||Math.abs(rotation.value)>0.01||scale.value[1]<=0)fail("Sidebar Scale/Anchor must be static and rotation zero.");
        if(!position.dimensionsSeparated)fail("Separate Sidebar Position dimensions before fitting.");
        var oldX=position.getSeparationFollower(0),oldY=position.getSeparationFollower(1);
        if(!fixed(oldX)||oldY.expressionEnabled)fail("This helper requires fixed X Position and editable (not expression-driven) Y Position.");
        var md=sd.property("ADBE Mask Parade");
        if(!md||md.numProperties!==1)fail("Change Detection needs one rectangular mask around the entire sidebar.");
        var path=md.property(1).property("ADBE Mask Shape");
        if(!fixed(path))fail("Change Detection mask must be stationary.");
        var shape=path.value,vs=shape.vertices,l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
        if(vs.length!==4)fail("The detection mask must be rectangular.");
        for(var i=0;i<vs.length;i++){l=Math.min(l,vs[i][0]);r=Math.max(r,vs[i][0]);t=Math.min(t,vs[i][1]);b=Math.max(b,vs[i][1]);}
        l=Math.max(0,l);r=Math.min(ss.source.width,r);t=Math.max(0,t);b=Math.min(ss.source.height,b);
        if(r-l<25||b-t<50)fail("Sidebar mask is too small.");
        var existing=ss.property("ADBE Mask Parade");
        if(existing&&existing.numProperties>1)fail("Sidebar has multiple existing masks; fit helper will not replace them.");
        if(existing&&existing.numProperties===1&&!fixed(existing.property(1).property("ADBE Mask Shape")))fail("Sidebar has an animated mask; fit helper will not replace it.");
        var oldS=scale.value[1]/100,a=anchor.value,newS=comp.width*0.96/(r-l),center=comp.height*0.75;
        var minY=comp.height-(b-a[1])*newS,maxY=comp.height/2-(t-a[1])*newS;
        function converted(y){
            if(minY>maxY)return center-((t+b)/2-a[1])*newS;
            return clamp(center+(y-center)*(newS/oldS),minY,maxY);
        }
        copy=comp.duplicate();copy.name=comp.name+" - Fit Sidebar";
        var layer=named(copy,"sidebar");layer.locked=false;
        var xp=tr(layer,"ADBE Position").getSeparationFollower(0),yp=tr(layer,"ADBE Position").getSeparationFollower(1);
        tr(layer,"ADBE Scale").setValue([newS*100,newS*100]);
        xp.setValue(copy.width/2-((l+r)/2-a[0])*newS);
        if(yp.numKeys){for(i=1;i<=yp.numKeys;i++)yp.setValueAtKey(i,converted(yp.keyValue(i)));}
        else yp.setValue(converted(yp.value));
        // Restrict to the original Land Kit panel, leaving a small side margin.
        var masks=layer.property("ADBE Mask Parade");
        var mask=masks.numProperties?masks.property(1):masks.addProperty("ADBE Mask Atom");
        mask.name="Land Kit panel bounds";mask.maskMode=MaskMode.ADD;mask.inverted=false;
        var rectangle=new Shape();
        rectangle.vertices=[[l,t],[r,t],[r,b],[l,b]];rectangle.inTangents=[[0,0],[0,0],[0,0],[0,0]];rectangle.outTangents=[[0,0],[0,0],[0,0],[0,0]];rectangle.closed=true;
        mask.property("ADBE Mask Shape").setValue(rectangle);
        mask.property("ADBE Mask Feather").setValue([0,0]);
        mask.property("ADBE Mask Opacity").setValue(100);
        mask.property("ADBE Mask Expansion").setValue(0);
        if(mask.property("ADBE Mask Feather").numKeys||mask.property("ADBE Mask Expansion").numKeys)fail("Animated mask attributes need manual handling.");
        try{copy.openInViewer();}catch(ignore){}
        alert("Sidebar fitted to 96% of the frame width, preserving its proportions. Y cues converted at the new scale. Original unchanged.\n"+(minY>maxY?"Whole sidebar fits vertically; all cues are centered.":"Check the framing and run Selects Reel again from this new composition."));
    }catch(e){if(copy)try{copy.remove();}catch(ignore){}alert("Fit stopped; original unchanged.\n"+e.toString());}
    finally{app.endUndoGroup();}
}());
