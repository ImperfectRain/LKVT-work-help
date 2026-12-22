// Vertical Video Toolkit 2 - build a non-destructive 9:16 edit.
(function(){
    function fail(s){throw Error(s);}
    function tr(l,n){return l.property("ADBE Transform Group").property(n);}
    function fixed(p){return p.numKeys===0&&!p.expressionEnabled;}
    function layer(c,n){var l=c.layer(n);if(!l)fail("Missing "+n+". Run 01 first.");return l;}
    function bounds(l,c){
        var a=tr(l,"ADBE Anchor Point"),p=tr(l,"ADBE Position"),s=tr(l,"ADBE Scale"),r=tr(l,"ADBE Rotate Z");
        if(l.parent||l.threeDLayer||p.dimensionsSeparated||!fixed(a)||!fixed(p)||!fixed(s)||!fixed(r)||Math.abs(r.value)>0.001||s.value[0]<=0||s.value[1]<=0)fail("Keep "+l.name+" a flat, unrotated, unanimated rectangle.");
        var x=p.value[0]-a.value[0]*s.value[0]/100,y=p.value[1]-a.value[1]*s.value[1]/100;
        var b={l:Math.max(0,x),t:Math.max(0,y),r:Math.min(c.width,x+l.source.width*s.value[0]/100),b:Math.min(c.height,y+l.source.height*s.value[1]/100)};
        if(b.r-b.l<32||b.b-b.t<32)fail(l.name+" is too small or outside the video.");return b;
    }
    function rect(b){var s=new Shape();s.vertices=[[b.l,b.t],[b.r,b.t],[b.r,b.b],[b.l,b.b]];s.inTangents=[[0,0],[0,0],[0,0],[0,0]];s.outTangents=s.inTangents;s.closed=true;return s;}
    function mask(l,b){var m=l.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");m.name="Selected picture area";m.maskMode=MaskMode.ADD;m.property("ADBE Mask Shape").setValue(rect(b));}
    function choose(n,def){var s=prompt(n+"\n1 - Fill the window (may crop edges)\n2 - Show the entire chosen area (may leave dark space)",def);if(s===null)return null;if(s!=="1"&&s!=="2")fail("Choose 1 or 2.");return s;}
    function picture(c,item,name,b,top,h,mode,audio){
        var l=c.layers.add(item);l.name=name+" View";mask(l,b);
        var scale=(mode==="1"?Math.max:Math.min)(c.width/(b.r-b.l),h/(b.b-b.t))*100;
        tr(l,"ADBE Anchor Point").setValue([(b.l+b.r)/2,(b.t+b.b)/2]);
        tr(l,"ADBE Scale").setValue([scale,scale]);
        tr(l,"ADBE Position").setValue([c.width/2,top+h/2]);tr(l,"ADBE Position").dimensionsSeparated=true;
        if(l.hasAudio)l.audioEnabled=audio;
        var m=c.layers.addSolid([1,1,1],name+" Window",c.width,h,1,c.duration);
        tr(m,"ADBE Position").setValue([c.width/2,top+h/2]);m.moveBefore(l);
        if(typeof l.setTrackMatte==="function")l.setTrackMatte(m,TrackMatteType.ALPHA);else l.trackMatteType=TrackMatteType.ALPHA;
        m.enabled=false;m.locked=true;return l;
    }
    var src=app.project.activeItem,out=null;
    try{
        if(!(src instanceof CompItem)||!/^VT_SETUP\|/.test(src.comment||""))fail("Open the Choose Areas composition from step 01.");
        var top=Number(/top=(\d+)/.exec(src.comment)[1]);
        if(top!==1920&&top!==960&&top!==1152&&top!==1344)fail("Unknown layout. Run 01 again.");
        var item=layer(src,"VT Original Video").source,b=bounds(layer(src,"VT Main Area"),src),detail=top<1920?bounds(layer(src,"VT Detail Area"),src):null;
        var fm=choose("Main picture","1");if(fm===null)return;
        var fd=detail?choose("Detail picture","1"):null;if(detail&&fd===null)return;
        app.beginUndoGroup("Build vertical edit");
        try{
            out=app.project.items.addComp(item.name+" - Vertical Edit",1080,1920,1,item.duration,30);
            out.comment="VT_EDIT|top="+top+"|mode="+(detail?"split":"single");
            var bg=out.layers.addSolid([0.035,0.035,0.035],"VT Background",1080,1920,1,out.duration);bg.locked=true;
            picture(out,item,"Main",b,0,top,fm,true);
            var scan=false;
            if(detail){
                picture(out,item,"Detail",detail,top,1920-top,fd,false);
                var ref=out.layers.add(item);ref.name="Analysis Reference";ref.moveToEnd();if(ref.hasAudio)ref.audioEnabled=false;ref.enabled=false;
                var d=out.layers.add(item);d.name="Pixel Analysis";d.moveToEnd();if(d.hasAudio)d.audioEnabled=false;d.enabled=false;mask(d,detail);
                try{
                    var fx=d.property("ADBE Effect Parade").addProperty("ADBE Difference");
                    fx.property("ADBE Difference-0001").setValue(ref.index);fx.property("ADBE Difference-0002").setValue(-0.5);fx.property("ADBE Difference-0004").setValue(1);scan=true;
                }catch(ignore){}
                d.locked=true;ref.locked=true;
            }
            out.openInViewer();
            alert("Your vertical edit is ready.\n\nOriginal source and Choose Areas are unchanged. Both windows preserve picture proportions.\n"+(detail?(scan?"For software settings, optional 03B can suggest control changes.\n":"Automatic control scanner unavailable; manual focus still works.\n"):"For footage with edits, optional 03A finds visual cuts.\n")+"Run 04 to choose important moments and move the picture.");
        }catch(e){if(out)try{out.remove();}catch(ignore){}throw e;}finally{app.endUndoGroup();}
    }catch(e){alert("Build stopped.\n"+e.toString()+"\nLine: "+(e.line||"?"));}
}());
