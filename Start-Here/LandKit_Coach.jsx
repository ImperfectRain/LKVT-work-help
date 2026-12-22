// Vertical Video Toolkit 4 - choose what matters, not where the cursor goes.
(function(){
    var BG="VT Focus Backdrop",REF="VT Focus Picture",TARGET="VT Yellow Target";
    var c=null,ui=null,choice=null,status=null,view="Detail",shownView=null;
    function fail(s){throw Error(s);}
    function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
    function quant(t,f){return Math.round(t/f)*f;}
    function tr(l,n){return l.property("ADBE Transform Group").property(n);}
    function pos(l){var p=tr(l,"ADBE Position");if(p.dimensionsSeparated)p.dimensionsSeparated=false;return p;}
    function fixed(p){return p&&p.numKeys===0&&!p.expressionEnabled;}
    function find(c,n){return c.layer(n);}
    function marker(l){return l.marker||l.property("ADBE Marker");}
    function geom(c,v){
        var l=find(c,v+" View");
        if(!l)fail("This edit does not have a "+v.toLowerCase()+" picture.");
        var a=tr(l,"ADBE Anchor Point"),s=tr(l,"ADBE Scale"),p=tr(l,"ADBE Position"),r=tr(l,"ADBE Rotate Z");
        if(l.parent||l.threeDLayer||l.timeRemapEnabled||l.stretch<=0||!fixed(a)||!fixed(s)||!fixed(r)||Math.abs(r.value)>0.001||!p.dimensionsSeparated||Math.abs(s.value[0]-s.value[1])>0.01||s.value[0]<=0)fail("Use the flat, uniformly scaled edit from step 02.");
        var x=p.getSeparationFollower(0),y=p.getSeparationFollower(1);
        if(x.expressionEnabled||y.expressionEnabled)fail("Turn off Position expressions on a copy before using this tool.");
        var masks=l.property("ADBE Mask Parade");if(masks.numProperties!==1)fail("Expected one crop mask from step 02.");
        var shape=masks.property(1).property("ADBE Mask Shape");
        if(!fixed(shape)||shape.value.vertices.length!==4)fail("Expected a fixed rectangle.");
        var b={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity},pts=shape.value.vertices;
        for(var i=0;i<pts.length;i++){b.l=Math.min(b.l,pts[i][0]);b.r=Math.max(b.r,pts[i][0]);b.t=Math.min(b.t,pts[i][1]);b.b=Math.max(b.b,pts[i][1]);}
        var split=Number(/top=(\d+)/.exec(c.comment)[1]),top=v==="Main"?0:split,h=v==="Main"?split:c.height-split;
        if(h<=0||b.r<=b.l||b.b<=b.t)fail("Invalid viewport.");
        var sc=s.value[0]/100,ax=a.value[0],ay=a.value[1],cx=c.width/2,cy=top+h/2;
        return {l:l,b:b,x:x,y:y,ax:ax,ay:ay,s:sc,cx:cx,cy:cy,minX:c.width-(b.r-ax)*sc,maxX:-(b.l-ax)*sc,minY:top+h-(b.b-ay)*sc,maxY:top-(b.t-ay)*sc};
    }
    function aim(g,x,y){
        return [g.minX>g.maxX?g.cx-((g.b.l+g.b.r)/2-g.ax)*g.s:clamp(g.cx-(x-g.ax)*g.s,g.minX,g.maxX),
                g.minY>g.maxY?g.cy-((g.b.t+g.b.b)/2-g.ay)*g.s:clamp(g.cy-(y-g.ay)*g.s,g.minY,g.maxY)];
    }
    function decision(c,v,create){
        var l=find(c,"VT "+v+" Decisions");
        if(!l&&create){var g=geom(c,v);l=c.layers.addNull(c.duration);l.name="VT "+v+" Decisions";l.startTime=0;l.inPoint=0;l.outPoint=c.duration;l.comment="BASEX="+g.x.valueAtTime(0,true)+"|BASEY="+g.y.valueAtTime(0,true);}
        return l;
    }
    function coord(s,n){var m=new RegExp("\\b"+n+"=([+-]?[0-9]+(?:\\.[0-9]+)?)").exec(s);return m?Number(m[1]):null;}
    function record(c,v,t,x,y,cut){
        var g=geom(c,v);if(!isFinite(x)||!isFinite(y)||x<g.b.l-1||x>g.b.r+1||y<g.b.t-1||y>g.b.b+1)fail("Move the yellow square inside the chosen picture area.");
        var m=marker(decision(c,v,true)),at=clamp(quant(t,c.frameDuration),0,c.duration-c.frameDuration);
        var txt="FOCUS | X="+clamp(x,g.b.l,g.b.r).toFixed(2)+" | Y="+clamp(y,g.b.t,g.b.b).toFixed(2)+" | "+(cut?"CUT":"PAN");
        m.setValueAtTime(at,new MarkerValue(txt));var k=m.nearestKeyIndex(at);
        if(Math.abs(m.keyTime(k)-at)>c.frameDuration/2||m.keyValue(k).comment!==txt)fail("Could not verify focus decision.");
    }
    function events(c,v){
        var l=decision(c,v,false),out=[];if(!l)return out;var m=marker(l);
        for(var i=1;i<=m.numKeys;i++){var s=m.keyValue(i).comment,x=coord(s,"X"),y=coord(s,"Y");if(/^FOCUS/.test(s)&&x!==null&&y!==null)out.push({t:m.keyTime(i),x:x,y:y,cut:/\| CUT$/.test(s)});}return out;
    }
    function cues(c){
        var names=["VT Scene Cues","VT Review Cues"],out=[];
        for(var j=0;j<names.length;j++){var l=find(c,names[j]);if(!l)continue;var m=marker(l);for(var i=1;i<=m.numKeys;i++){var s=m.keyValue(i).comment;if(/^(SHOT|LOCAL|REVIEW|AUTO Focus)/.test(s))out.push({t:m.keyTime(i),s:s,y:coord(s,"Y")});}}
        out.sort(function(a,b){return a.t-b.t;});return out;
    }
    function cueHere(){var es=cues(c);for(var i=0;i<es.length;i++)if(Math.abs(es[i].t-c.time)<c.frameDuration/2)return es[i];return null;}
    function rect(b){var sh=new Shape();sh.vertices=[[b.l,b.t],[b.r,b.t],[b.r,b.b],[b.l,b.b]];sh.inTangents=[[0,0],[0,0],[0,0],[0,0]];sh.outTangents=sh.inTangents;sh.closed=true;return sh;}
    function hide(c,remove){
        var ns=[TARGET,REF,BG];for(var i=0;i<ns.length;i++){var l=find(c,ns[i]);if(l){l.locked=false;if(remove)l.remove();else{l.enabled=false;l.selected=false;}}}
        shownView=null;
    }
    function displayGeo(g){return {s:Math.min(c.width*0.90/(g.b.r-g.b.l),c.height*0.94/(g.b.b-g.b.t)),ax:(g.b.l+g.b.r)/2,ay:(g.b.t+g.b.b)/2,x:c.width/2,y:c.height/2};}
    function solid(n,col,w,h){var l=c.layers.addSolid(col,n,w,h,1,c.duration);l.startTime=0;l.guideLayer=true;return l;}
    function show(){
        var g=geom(c,view),v=displayGeo(g),x=g.ax+(g.cx-g.x.valueAtTime(c.time,true))/g.s,y=g.ay+(g.cy-g.y.valueAtTime(c.time,true))/g.s;
        var approved=false,made=events(c,view);for(var i=0;i<made.length;i++)if(Math.abs(made[i].t-c.time)<c.frameDuration/2){x=made[i].x;y=made[i].y;approved=true;break;}
        var cue=cueHere();if(!approved&&view==="Detail"&&cue&&cue.y!==null)y=cue.y;
        hide(c,false);
        var bg=find(c,BG)||solid(BG,[0.05,0.05,0.05],c.width,c.height),ref=find(c,REF);
        if(!ref){ref=c.layers.add(g.l.source);ref.name=REF;ref.guideLayer=true;}
        else if(ref.source.id!==g.l.source.id)ref.replaceSource(g.l.source,false);
        ref.stretch=g.l.stretch;ref.startTime=g.l.startTime;ref.inPoint=g.l.inPoint;ref.outPoint=g.l.outPoint;
        if(ref.hasAudio)ref.audioEnabled=false;
        var masks=ref.property("ADBE Mask Parade"),m=masks.numProperties?masks.property(1):masks.addProperty("ADBE Mask Atom");m.maskMode=MaskMode.ADD;m.property("ADBE Mask Shape").setValue(rect(g.b));
        tr(ref,"ADBE Anchor Point").setValue([v.ax,v.ay]);pos(ref).setValue([v.x,v.y]);tr(ref,"ADBE Scale").setValue([v.s*100,v.s*100]);
        var target=find(c,TARGET)||solid(TARGET,[1,0.82,0.05],24,24);pos(target).setValue([v.x+(clamp(x,g.b.l,g.b.r)-v.ax)*v.s,v.y+(clamp(y,g.b.t,g.b.b)-v.ay)*v.s]);
        bg.moveToBeginning();ref.moveToBeginning();target.moveToBeginning();bg.enabled=true;ref.enabled=true;target.enabled=true;
        for(var j=1;j<=c.numLayers;j++)try{c.layer(j).selected=false;}catch(ignore){}
        bg.locked=true;ref.locked=true;target.selected=true;shownView=view;c.openInViewer();
    }
    function saveTarget(cut){
        if(shownView!==view||!find(c,TARGET)||!find(c,TARGET).enabled)fail("First click Show picture, then drag the yellow square using V.");
        var g=geom(c,view),v=displayGeo(g),p=tr(find(c,TARGET),"ADBE Position");
        if(!fixed(p))fail("Do not animate the yellow square.");
        record(c,view,c.time,v.ax+(p.value[0]-v.x)/v.s,v.ay+(p.value[1]-v.y)/v.s,cut);
    }
    // A focus is an arrival, not a continuous mouse trace. Each deliberate pan has a hold and eased arrival.
    function plan(ev,g,base,f,lastTime){
        var ts=[0],vs=[base],holds=[false],last=base,arr=-Infinity,moves=0,skips=0;
        for(var i=0;i<ev.length;i++){
            var e=ev[i],t=clamp(quant(e.t,f),0,lastTime),a=aim(g,e.x,e.y);
            if(Math.max(Math.abs(a[0]-last[0]),Math.abs(a[1]-last[1]))<(e.cut?0.01:24)){skips++;continue;}
            if(t<f/2){vs[0]=a;last=a;arr=0;continue;}
            if(t<=ts[ts.length-1]+f/2||(!e.cut&&t-arr<0.50)){skips++;continue;}
            var start=Math.max(ts[ts.length-1],quant(t-(e.cut?f:0.33),f));
            if(t-start<f/2){skips++;continue;}
            if(start>ts[ts.length-1]+f/2){ts.push(start);vs.push(last);holds.push(false);}
            if(e.cut)holds[holds.length-1]=true;
            ts.push(t);vs.push(a);holds.push(false);last=a;arr=t;moves++;
        }
        return {ts:ts,vs:vs,holds:holds,moves:moves,skips:skips};
    }
    function writeAxis(p,z,index,f){
        var val=[],different=false;for(var i=0;i<z.vs.length;i++){val.push(z.vs[i][index]);if(Math.abs(val[i]-val[0])>0.001)different=true;}
        for(i=p.numKeys;i>=1;i--)p.removeKey(i);
        if(!different){p.setValue(val[0]);return 0;}
        p.setValuesAtTimes(z.ts,val);
        for(i=1;i<=p.numKeys;i++){
            var incoming=KeyframeInterpolationType.BEZIER,outgoing=z.holds[i-1]?KeyframeInterpolationType.HOLD:KeyframeInterpolationType.BEZIER;
            p.setInterpolationTypeAtKey(i,incoming,KeyframeInterpolationType.BEZIER);
            p.setTemporalEaseAtKey(i,[new KeyframeEase(0,33.333)],[new KeyframeEase(0,33.333)]);
            if(z.holds[i-1])p.setInterpolationTypeAtKey(i,incoming,outgoing);
        }
        if(p.numKeys!==z.ts.length)fail("Animation key count verification failed.");
        for(i=1;i<=p.numKeys;i++)if(Math.abs(p.keyTime(i)-z.ts[i-1])>f/2||Math.abs(p.keyValue(i)-val[i-1])>0.05)fail("Animation verification failed.");
        return p.numKeys;
    }
    function guide(c,name,color,x,y,w,h){
        var l=c.layers.addSolid(color,name,Math.round(w),Math.round(h),1,c.duration);l.startTime=0;
        l.guideLayer=true;pos(l).setValue([x,y]);tr(l,"ADBE Opacity").setValue(25);return l;
    }
    function layer(c,n){var l=c.layer(n);if(!l)fail("Missing "+n+". Run 01 first.");return l;}
    function bounds(l,c){
        var a=tr(l,"ADBE Anchor Point"),p=tr(l,"ADBE Position"),s=tr(l,"ADBE Scale"),r=tr(l,"ADBE Rotate Z");
        if(l.parent||l.threeDLayer||p.dimensionsSeparated||!fixed(a)||!fixed(p)||!fixed(s)||!fixed(r)||Math.abs(r.value)>0.001||s.value[0]<=0||s.value[1]<=0)fail("Keep "+l.name+" a flat, unrotated, unanimated rectangle.");
        var x=p.value[0]-a.value[0]*s.value[0]/100,y=p.value[1]-a.value[1]*s.value[1]/100;
        var b={l:Math.max(0,x),t:Math.max(0,y),r:Math.min(c.width,x+l.source.width*s.value[0]/100),b:Math.min(c.height,y+l.source.height*s.value[1]/100)};
        if(b.r-b.l<32||b.b-b.t<32)fail(l.name+" is too small or outside the video.");return b;
    }
    function mask(l,b){var m=l.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");m.name="Selected picture area";m.maskMode=MaskMode.ADD;m.property("ADBE Mask Shape").setValue(rect(b));}
    function picture(c,item,name,b,top,h,mode,audio){
        var l=c.layers.add(item);l.startTime=0;l.name=name+" View";mask(l,b);
        var scale=name==="Detail"?96*c.width/(b.r-b.l):(mode==="1"?Math.max:Math.min)(c.width/(b.r-b.l),h/(b.b-b.t))*100;
        tr(l,"ADBE Anchor Point").setValue([(b.l+b.r)/2,(b.t+b.b)/2]);
        tr(l,"ADBE Scale").setValue([scale,scale]);
        pos(l).setValue([c.width/2,top+h/2]);tr(l,"ADBE Position").dimensionsSeparated=true;
        if(l.hasAudio)l.audioEnabled=audio;
        var m=c.layers.addSolid([1,1,1],name+" Window",c.width,h,1,c.duration);
        pos(m).setValue([c.width/2,top+h/2]);m.moveBefore(l);
        if(typeof l.setTrackMatte==="function")l.setTrackMatte(m,TrackMatteType.ALPHA);else l.trackMatteType=TrackMatteType.ALPHA;
        m.enabled=false;m.locked=true;return l;
    }

    var setup=null,output=null,step="Start",win,body,info,idx=-1;
    function report(err){
        var msg="Land Kit Coach 1.0 | AE "+app.version+" | "+step+" | line "+(err.line||"?")+"\n"+err.toString();
        try{var z=app.project.activeItem;if(z instanceof CompItem)msg+="\n"+z.width+" x "+z.height+" | "+z.frameRate+" fps | "+z.time.toFixed(2)+"s | "+z.numLayers+" layers";}catch(ignore){}
        alert("Stopped. Keep your original project. Send Elijah a photo of this message.\n"+msg);
    }
    function active(z){
        var a=app.project.activeItem;
        if(!a||a.id!==z.id){z.openInViewer();alert("I opened "+z.name+". Check the picture and click the button again.");return false;}return true;
    }
    function buildEdit(){
        if(!active(setup))return;
        var item=layer(setup,"VT Original Video").source,main=bounds(layer(setup,"VT Main Area"),setup),detail=bounds(layer(setup,"VT Detail Area"),setup);
        if(detail.b-detail.t<50)fail("The gold area is too short. Include the whole settings panel.");
        if(detail.r-detail.l>detail.b-detail.t&&!confirm("The gold box is wider than it is tall. Is this really the settings panel?"))return;
        var z=app.project.items.addComp("02 - Choose focus",1080,1920,1,item.duration,30);
        try{
            z.comment="VT_EDIT|top=960|mode=split|coach=1";
            var bg=z.layers.addSolid([0.04,0.04,0.04],"Background",1080,1920,1,z.duration);bg.locked=true;
            picture(z,item,"Main",main,0,960,"1",true);
            picture(z,item,"Detail",detail,960,960,"1",false);
            geom(z,"Main");geom(z,"Detail");z.openInViewer();z.time=Math.min(setup.time,z.duration-z.frameDuration);
        }catch(e){z.remove();throw e;}
        c=z;editPage();
    }
    function start(){
        var f=File.openDialog("Choose the original widescreen recording");if(!f)return;
        var item=app.project.importFile(new ImportOptions(f));
        if(!(item instanceof FootageItem)||!item.hasVideo||item.duration<1||item.width<=item.height||Math.abs(item.pixelAspect-1)>0.001)fail("Choose a widescreen video with square pixels, at least one second long.");
        var w=item.width,h=item.height;
        setup=app.project.items.addComp("01 - Frame the recording",w,h,1,item.duration,30);
        setup.comment="VT_SETUP|top=960|mode=split|coach=1";
        var l=setup.layers.add(item);l.startTime=0;l.name="VT Original Video";l.locked=true;
        guide(setup,"VT Main Area",[0.08,0.6,1],w*0.36,h/2,w*0.72,h);
        guide(setup,"VT Detail Area",[1,0.65,0.08],w*0.90,h/2,w*0.20,h);
        setup.openInViewer();setupPage();
    }
    function page(msg){
        while(body.children.length)body.remove(body.children[0]);
        info=body.add("statictext",undefined,msg,{multiline:true});info.preferredSize=[355,94];
    }
    function button(label,fn){
        var btn=body.add("button",undefined,label);
        btn.onClick=function(){step=label;app.beginUndoGroup(label);try{fn();}catch(e){report(e);}finally{app.endUndoGroup();}};
    }
    function finish(){win.layout.layout(true);win.size=[395,155+body.children.length*35];win.layout.resize();}
    function setupPage(){
        page("1 / 3   Frame the recording\nPress V. Drag the blue box over the drawing. Fit the gold box around the whole Land Kit settings panel. Drag a side handle to resize. Leave out the separate list of Rhino layers.");
        function select(n){if(!active(setup))return;for(var i=1;i<=setup.numLayers;i++)if(!setup.layer(i).locked)setup.layer(i).selected=false;layer(setup,n).selected=true;}
        button("Select blue drawing box",function(){select("VT Main Area");});
        button("Select gold settings box",function(){select("VT Detail Area");});
        button("Make my 50/50 preview",buildEdit);finish();
    }
    function pick(v){if(!active(c))return;view=v;show();info.text="Press V. Drag the yellow square onto the "+(v==="Main"?"part of the drawing that changes.":"setting that changes.")+"\nClick Save focus. The square is only a guide. Use Create review copy to see the movement.";}
    function editPage(){
        page("2 / 3   Pick important moments\nMove the blue timeline handle to a change. Choose a picture below. At the start, set the opening view. Later choices make smooth moves. Skip anything already clear.");
        button("Choose a setting below",function(){pick("Detail");});
        button("Choose the drawing above",function(){pick("Main");});
        button("Save focus here",function(){
            if(!active(c))return;
            if(!shownView){alert("Choose a picture first, then drag the yellow square.");return;}
            saveTarget(false);hide(c,false);
            info.text="Saved at "+c.time.toFixed(2)+" seconds.\n"+events(c,"Detail").length+" settings targets / "+events(c,"Main").length+" drawing targets.\nPick another moment or create a review copy. Your moves appear in that copy.";
        });
        button("Remove this target",function(){
            if(!active(c))return;
            if(!shownView){alert("Choose the drawing or settings first at the time you saved.");return;}
            var l=decision(c,view,false),m=l?marker(l):null,k=m&&m.numKeys?m.nearestKeyIndex(c.time):0;
            if(!k||Math.abs(m.keyTime(k)-c.time)>c.frameDuration/2){alert("No saved target here. Use Show next saved moment in Review, then Adjust focus.");return;}
            m.removeKey(k);hide(c,false);info.text="Removed. Create a new review copy to check the result.";
        });
        button("Cancel yellow square",function(){hide(c,false);});
        button("Create review copy",review);
        if(setup)button("Return to boxes and start a fresh edit",function(){hide(c,false);setup.openInViewer();setupPage();});
        finish();
    }
    function review(){
        if(!active(c))return;
        if(shownView){alert("Save focus or cancel the yellow square first.");return;}
        var out=c.duplicate(),keys=0,moves=0,skip=0;
        try{
            out.comment="VT_EDIT|top=960|mode=split|coachOutput=1";out.name="03 - Review before sharing";hide(out,true);
            var views=["Main","Detail"];
            for(var j=0;j<2;j++){
                var v=views[j],g=geom(out,v),ev=events(out,v);
                if(!g.l.enabled||g.l.source.footageMissing||!g.l.hasTrackMatte||g.l.trackMatteType!==TrackMatteType.ALPHA)fail("Check the video and window for "+v+".");
                if(!ev.length)continue;
                var z=plan(ev,g,[g.cx,g.cy],out.frameDuration,out.duration-out.frameDuration);
                keys+=writeAxis(g.x,z,0,out.frameDuration)+writeAxis(g.y,z,1,out.frameDuration);moves+=z.moves;skip+=z.skips;
            }
            out.workAreaStart=0;out.workAreaDuration=out.duration;out.openInViewer();out.time=c.time;
        }catch(e){out.remove();throw e;}
        output=out;idx=-1;
        page("3 / 3   Check the result\n"+moves+" moves, "+keys+" verified keys, "+skip+" tiny or close targets skipped. Zero moves can mean a static crop.\nPress Space to play. Can you read the full label and see what changes above?");
        var list=events(c,"Main").concat(events(c,"Detail"));list.sort(function(a,b){return a.t-b.t;});
        button("Show next saved moment",function(){
            if(!active(output))return;
            if(!list.length){alert("No saved targets. Check the opening, middle and end manually.");return;}
            idx=(idx+1)%list.length;output.time=Math.max(0,list[idx].t-0.6);
            info.text="Check "+(idx+1)+" of "+list.length+" at "+list[idx].t.toFixed(2)+" seconds. Press Space.\nLook for the setting, the result and any blank edges. Check fullscreen changes separately.";
        });
        button("Adjust focus at this time",function(){var t=idx>=0?list[idx].t:output.time;c.openInViewer();c.time=t;editPage();});
        button("How to share the project",function(){alert("Watch the review copy first. Save with Command + S. For an editable handoff, use File > Dependencies > Collect Files. Send the collected folder privately. No files have been sent.");});
        finish();
    }
    try{
        if($.global.lkCoach)try{$.global.lkCoach.close();}catch(ignore){}
        win=new Window("palette","Land Kit Coach 1.0");body=win.add("group");body.orientation="column";body.alignChildren=["fill","top"];
        page("Land Kit   /   Vertical video\nStart with the original wide recording. This makes a new 1080 x 1920, 30 fps edit with equal windows. Save your project before starting.");
        var current=app.project.activeItem;
        if(current instanceof CompItem&&/\|coach=1$/.test(current.comment||"")){
            button("Continue "+current.name,function(){if(/^VT_SETUP/.test(current.comment)){setup=current;setupPage();}else{c=current;editPage();}});
        }
        button("Choose a new recording",start);
        button("What should I look for?",function(){alert("Look for a setting followed by a visible result.\n\nWidth changes the path edges. Slope changes how it climbs. Cross slope tilts it sideways. Contours reveal elevation.\n\nIf the mouse only moves or the list scrolls, wait for a result. If unsure, keep the picture steady and ask for review.");});
        win.onClose=function(){try{if(c)hide(c,false);}catch(ignore){}return true;};
        $.global.lkCoach=win;win.center();win.show();
    }catch(e){report(e);}
}());
