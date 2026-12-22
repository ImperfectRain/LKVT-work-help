// LandKit Focus Review - visual, marker-based decision editor.
// Work on a duplicate; no source footage, top workspace, or original comp changes.
(function(thisObj){
    var CUES="LK Review Cues",DECISIONS="LK Focus Decisions";
    var BG="LK Guide Background",REF="LK Guide Full Sidebar",LINE="LK Guide Target";
    var TRANSITION=0.33,SMALL_MOVE=24,MIN_SPACING=0.50;
    function fail(s){throw Error(s);}
    function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
    function quant(t,f){return Math.round(t/f)*f;}
    function targetY(sourceY,g){return g.min>g.max?g.center-((g.topSource+g.bottomSource)/2-g.anchor)*g.scale:clamp(g.center-(sourceY-g.anchor)*g.scale,g.min,g.max);}
    // Only approved coordinates become animation. Each pan starts from a stable hold.
    function makePlan(events,g,base,frame,lastTime){
        var times=[0],values=[base],moves=0,small=0,close=0,last=base,arrival=-Infinity;
        for(var i=0;i<events.length;i++){
            var t=clamp(quant(events[i].time,frame),0,lastTime);
            var aim=targetY(events[i].sourceY,g);
            if(Math.abs(aim-last)<SMALL_MOVE){small++;continue;}
            if(t<frame/2){values[0]=aim;times[0]=0;last=aim;arrival=0;continue;}
            if(t-arrival<MIN_SPACING){close++;continue;}
            var begin=Math.max(0,quant(t-TRANSITION,frame),times[times.length-1]);
            if(t-begin<frame/2){close++;continue;}
            if(begin-times[times.length-1]>=frame/2){times.push(begin);values.push(last);}
            times.push(t);values.push(aim);last=aim;arrival=t;moves++;
        }
        return {times:times,values:values,moves:moves,small:small,close:close};
    }
    function find(c,n,optional){
        var l=null;for(var i=1;i<=c.numLayers;i++)if(c.layer(i).name.toLowerCase()===n.toLowerCase()){
            if(l)fail("Duplicate layer name: "+n);l=c.layer(i);
        }
        if(!l&&!optional)fail("Missing layer: "+n);return l;
    }
    function property(g,n){var p=g&&g.property(n);if(!p)fail("Missing property: "+n);return p;}
    function tr(l,n){return property(property(l,"ADBE Transform Group"),n);}
    function fixed(p){return p&&p.numKeys===0&&!p.expressionEnabled;}
    function mk(l){var p=l.marker||l.property("ADBE Marker")||l.property("Marker");if(!p)fail("Missing marker property on "+l.name);return p;}
    function maskBounds(s,d){
        var masks=property(s,"ADBE Mask Parade");if(masks.numProperties!==1)masks=property(d,"ADBE Mask Parade");
        if(masks.numProperties!==1)fail("Run formatting stage first. Exactly one sidebar bounds mask is required.");
        var p=property(masks.property(1),"ADBE Mask Shape");if(!fixed(p))fail("Sidebar mask is animated.");
        var points=p.value.vertices;if(points.length!==4)fail("Sidebar bounds must be rectangular.");
        var box={l:Infinity,r:-Infinity,t:Infinity,b:-Infinity};
        for(var i=0;i<points.length;i++){box.l=Math.min(box.l,points[i][0]);box.r=Math.max(box.r,points[i][0]);box.t=Math.min(box.t,points[i][1]);box.b=Math.max(box.b,points[i][1]);}
        box.l=clamp(box.l,0,s.source.width);box.r=clamp(box.r,0,s.source.width);box.t=clamp(box.t,0,s.source.height);box.b=clamp(box.b,0,s.source.height);
        if(box.r-box.l<20||box.b-box.t<20)fail("Invalid panel bounds.");
        return box;
    }
    function geom(c){
        var s=find(c,"sidebar"),d=find(c,"change detection"),sc=tr(s,"ADBE Scale"),an=tr(s,"ADBE Anchor Point"),p=tr(s,"ADBE Position"),ro=tr(s,"ADBE Rotate Z");
        if(s.parent||s.threeDLayer||s.timeRemapEnabled||!fixed(sc)||!fixed(an)||!fixed(ro)||Math.abs(ro.value)>0.001||!p.dimensionsSeparated)fail("Use the V5/V7 formatted 2D Handoff composition with separated Position.");
        var x=p.getSeparationFollower(0),y=p.getSeparationFollower(1);
        if(!fixed(x)||y.expressionEnabled||Math.abs(sc.value[0]-sc.value[1])>0.01||sc.value[1]<=0)fail("Sidebar requires uniform scale, fixed X and independent Y Position.");
        var b=maskBounds(s,d),a=an.value[1],scale=sc.value[1]/100;
        return {sidebar:s,det:d,box:b,y:y,anchor:a,scale:scale,center:c.height*0.75,topSource:b.t,bottomSource:b.b,
            min:c.height-(b.b-a)*scale,max:c.height/2-(b.t-a)*scale};
    }
    function getSourceY(comment){var m=/\bY=([+-]?[0-9]+(?:\.[0-9]+)?)/.exec(comment);return m?Number(m[1]):null;}
    function decisionLayer(c,create){
        var l=find(c,DECISIONS,true);
        if(!l&&create){l=c.layers.addNull(c.duration);l.name=DECISIONS;l.startTime=0;l.inPoint=0;l.outPoint=c.duration;l.shy=false;}
        if(!l)fail("Focus decisions layer is missing.");return l;
    }
    function putDecision(c,t,sourceY){
        var g=geom(c);if(!isFinite(sourceY)||sourceY<g.box.t-0.1||sourceY>g.box.b+0.1)fail("Target line is outside the source sidebar.");
        sourceY=clamp(sourceY,g.box.t,g.box.b);t=clamp(quant(t,c.frameDuration),0,c.duration-c.frameDuration);
        var m=mk(decisionLayer(c,true)),comment="FOCUS | Y="+sourceY.toFixed(2);
        m.setValueAtTime(t,new MarkerValue(comment));var k=m.nearestKeyIndex(t);
        if(Math.abs(m.keyTime(k)-t)>=c.frameDuration/2||m.keyValue(k).comment!==comment)fail("Could not record the approved focus marker.");
    }
    function decisions(c){
        var m=mk(decisionLayer(c,false)),g=geom(c),out=[];
        for(var i=1;i<=m.numKeys;i++){
            var yy=getSourceY(m.keyValue(i).comment);
            if(yy!==null&&isFinite(yy)&&yy>=g.box.t-0.1&&yy<=g.box.b+0.1)out.push({time:m.keyTime(i),sourceY:clamp(yy,g.box.t,g.box.b)});
        }
        return out;
    }
    function eventList(c){
        var l=find(c,CUES,true),out=[];if(!l)return out;var m=mk(l);
        for(var i=1;i<=m.numKeys;i++){
            var comment=m.keyValue(i).comment;if(!/^(AUTO Focus|LOCAL|REVIEW)/.test(comment))continue;
            out.push({time:m.keyTime(i),comment:comment,sourceY:getSourceY(comment)});
        }
        return out;
    }
    function importAuto(c){
        var events=eventList(c),n=0;for(var i=0;i<events.length;i++)if(/^AUTO Focus/.test(events[i].comment)&&events[i].sourceY!==null){putDecision(c,events[i].time,events[i].sourceY);n++;}
        return n;
    }
    function makeRect(b){var q=new Shape();q.vertices=[[b.l,b.t],[b.r,b.t],[b.r,b.b],[b.l,b.b]];q.inTangents=[[0,0],[0,0],[0,0],[0,0]];q.outTangents=[[0,0],[0,0],[0,0],[0,0]];q.closed=true;return q;}
    function guideSolid(c,name,color,w,h){
        var l=c.layers.addSolid(color,name,Math.max(1,Math.round(w)),Math.max(1,Math.round(h)),1,c.duration);
        l.guideLayer=true;l.shy=false;l.startTime=0;l.inPoint=0;l.outPoint=c.duration;return l;
    }
    function guideGeometry(c,g){
        return {x:c.width/2,y:c.height/2,anchorX:(g.box.l+g.box.r)/2,anchorY:(g.box.t+g.box.b)/2,
            scale:Math.min(c.width*0.9/(g.box.r-g.box.l),c.height*0.94/(g.box.b-g.box.t))};
    }
    function ensureGuides(c){
        var g=geom(c),v=guideGeometry(c,g),bg=find(c,BG,true),ref=find(c,REF,true),line=find(c,LINE,true);
        if(!bg)bg=guideSolid(c,BG,[0.06,0.06,0.06],c.width,c.height);
        if(!ref){
            ref=c.layers.add(g.sidebar.source);ref.name=REF;ref.guideLayer=true;ref.shy=false;
            ref.stretch=g.sidebar.stretch;ref.startTime=g.sidebar.startTime;ref.inPoint=g.sidebar.inPoint;ref.outPoint=g.sidebar.outPoint;
            if(ref.hasAudio)ref.audioEnabled=false;
            var m=property(ref,"ADBE Mask Parade").addProperty("ADBE Mask Atom");
            m.name="Full sidebar review bounds";m.maskMode=MaskMode.ADD;
            property(m,"ADBE Mask Shape").setValue(makeRect(g.box));
        }
        tr(ref,"ADBE Anchor Point").setValue([v.anchorX,v.anchorY]);tr(ref,"ADBE Position").setValue([v.x,v.y]);tr(ref,"ADBE Scale").setValue([v.scale*100,v.scale*100]);
        if(!line)line=guideSolid(c,LINE,[1,0.72,0.05],Math.min(c.width,(g.box.r-g.box.l)*v.scale+80),5);
        // Topmost guide order: background, reference, target. Real footage remains enabled and unchanged.
        bg.moveToBeginning();ref.moveToBeginning();line.moveToBeginning();bg.locked=false;ref.locked=false;line.locked=false;
        return {bg:bg,ref:ref,line:line,view:v,g:g};
    }
    function showReview(c,sourceY){
        // Layer transform updates require unlocked guides; locking is only for user navigation.
        var old=find(c,REF,true);if(old)old.locked=false;old=find(c,BG,true);if(old)old.locked=false;
        var q=ensureGuides(c),g=q.g,v=q.view;
        if(sourceY===null||!isFinite(sourceY))sourceY=clamp(g.anchor+(g.center-g.y.valueAtTime(c.time,true))/g.scale,g.box.t,g.box.b);
        q.bg.enabled=true;q.ref.enabled=true;q.line.enabled=true;
        tr(q.line,"ADBE Position").setValue([v.x,v.y+(clamp(sourceY,g.box.t,g.box.b)-v.anchorY)*v.scale]);
        for(var i=1;i<=c.numLayers;i++)try{c.layer(i).selected=false;}catch(ignored){}q.line.selected=true;q.bg.locked=true;q.ref.locked=true;
        c.openInViewer();return q;
    }
    function hide(c){var ns=[LINE,REF,BG];for(var i=0;i<ns.length;i++){var l=find(c,ns[i],true);if(l){l.locked=false;l.enabled=false;l.selected=false;}}}
    function removeGuides(c){var ns=[LINE,REF,BG];for(var i=0;i<ns.length;i++){var l=find(c,ns[i],true);if(l){l.locked=false;l.remove();}}}
    function readTarget(c){
        var g=geom(c),v=guideGeometry(c,g),l=find(c,LINE);
        if(!l.enabled)fail("Click Show full sidebar, then drag the yellow line.");
        var p=tr(l,"ADBE Position");if(!fixed(p))fail("The target line must not have keyframes.");
        return v.anchorY+(p.value[1]-v.y)/v.scale;
    }
    function currentCue(c){
        var es=eventList(c),f=c.frameDuration;for(var i=0;i<es.length;i++)if(Math.abs(es[i].time-c.time)<f/2)return es[i];return null;
    }
    function jump(c,dir){
        var es=eventList(c),f=c.frameDuration,next=null;
        if(dir>0)for(var i=0;i<es.length;i++){if(es[i].time>c.time+f/2){next=es[i];break;}}
        else for(var j=es.length-1;j>=0;j--){if(es[j].time<c.time-f/2){next=es[j];break;}}
        if(!next)fail("No "+(dir>0?"later":"earlier")+" event cue. You can still scrub to any moment and use Show full sidebar.");
        c.time=next.time;showReview(c,next.sourceY);
    }
    function rebuild(c){
        var g=geom(c),ev=decisions(c),frame=c.frameDuration,y=g.y;
        // Store the pre-review static framing on a marker, so repeated previews do not drift.
        var l=decisionLayer(c,false),meta=/BASE=([+-]?[0-9]+(?:\.[0-9]+)?)/.exec(l.comment||"");
        var base=meta?Number(meta[1]):y.valueAtTime(0,true);if(!isFinite(base))fail("Invalid baseline.");
        if(g.min<=g.max)base=clamp(base,g.min,g.max);else base=targetY((g.box.t+g.box.b)/2,g);
        var plan=makePlan(ev,g,base,frame,c.duration-frame);
        for(var i=y.numKeys;i>=1;i--)y.removeKey(i);
        if(plan.times.length===1)y.setValue(plan.values[0]);
        else{
            y.setValuesAtTimes(plan.times,plan.values);
            for(i=1;i<=y.numKeys;i++){y.setInterpolationTypeAtKey(i,KeyframeInterpolationType.BEZIER,KeyframeInterpolationType.BEZIER);y.setTemporalEaseAtKey(i,[new KeyframeEase(0,33.333)],[new KeyframeEase(0,33.333)]);}
        }
        return plan;
    }
    function initialize(){
        var src=app.project.activeItem;if(!(src instanceof CompItem))fail("Open the formatted Handoff or V7 scan composition first.");
        if(find(src,DECISIONS,true)){geom(src);return src;}
        var g=geom(src),events=eventList(src),base=g.y.valueAtTime(0,true);
        if(!confirm("Create an editable Review copy?\nThe original remains untouched. The new copy will use approved focus markers to rebuild Sidebar Y. Existing automatic V7 focus cues are imported; other existing Y keys are NOT imported."))return null;
        var c=src.duplicate();try{c.name=src.name+" - Focus Review";
            var d=decisionLayer(c,true);d.comment="BASE="+base.toFixed(6);importAuto(c);hide(c);c.openInViewer();return c;
        }catch(e){try{c.remove();}catch(ignored){}throw e;}
    }
    var comp=null,ui=null,status=null;
    function textStatus(){
        if(!status||!comp)return;
        try{var ev=currentCue(comp),ds=decisions(comp);status.text="Time "+comp.time.toFixed(2)+"s | "+ds.length+" approved\n"+(ev?ev.comment:"No detected cue at playhead (manual focus available).");}catch(e){status.text=e.toString();}
    }
    function action(label,fn){
        app.beginUndoGroup(label);try{if(!comp)fail("Open the review copy first.");fn();textStatus();}
        catch(e){alert(label+" stopped.\n"+e.toString()+"\nLine: "+(e.line||"unavailable"));}finally{app.endUndoGroup();}
    }
    function selectManual(){var ev=currentCue(comp);showReview(comp,ev?ev.sourceY:null);}
    function addFocus(){putDecision(comp,comp.time,readTarget(comp));}
    function approveDetected(){var ev=currentCue(comp);if(!ev||ev.sourceY===null)fail("This cue has no reliable detected row. Use Show full sidebar and drag the yellow line.");putDecision(comp,comp.time,ev.sourceY);}
    function removeFocus(){var m=mk(decisionLayer(comp,false));if(m.numKeys){var k=m.nearestKeyIndex(comp.time);if(Math.abs(m.keyTime(k)-comp.time)<comp.frameDuration/2)m.removeKey(k);}}
    function preview(){
        hide(comp);var p=rebuild(comp);comp.openInViewer();alert("Preview updated: "+p.moves+" pans, "+p.small+" tiny changes omitted, "+p.close+" too-close decisions omitted.");
    }
    function bake(){
        var es=decisions(comp);if(!es.length&&!confirm("No approved targets. Create a formatted static handoff copy?"))return;
        var out=comp.duplicate();
        try{out.name=comp.name+" - Final Handoff";removeGuides(out);var p=rebuild(out);out.openInViewer();out.time=comp.time;
            alert("Final Handoff copy created. "+p.moves+" actual pans; "+p.times.length+" plan points ("+(p.times.length===1?0:p.times.length)+" keyframes). "+p.small+" tiny changes and "+p.close+" too-close decisions omitted. Original and Review copy preserved.");
        }catch(e){try{out.remove();}catch(ignored){}throw e;}
    }
    function menuFallback(){
        var choice=prompt("LandKit Focus Review commands:\n1 Show full sidebar\n2 Previous event\n3 Next event\n4 Record yellow-line position\n5 Use detected row\n6 Remove focus here\n7 Preview animation\n8 Create final handoff\n9 Hide review guides","1");
        if(choice===null)return;var arr=[null,selectManual,function(){jump(comp,-1);},function(){jump(comp,1);},addFocus,approveDetected,removeFocus,preview,bake,function(){hide(comp);}];var n=Number(choice);
        if(n>=1&&n<=9&&arr[n])action("LandKit Review "+n,arr[n]);
    }
    app.beginUndoGroup("LandKit Review setup");
    try{comp=initialize();}catch(e){alert("Review setup stopped: "+e.toString()+"\nLine: "+(e.line||"unavailable"));}finally{app.endUndoGroup();}
    if(!comp)return;
    // Modeless palette; if the host cannot build it, keep a command-dialog fallback.
    try{
        ui=(typeof Panel!=="undefined"&&thisObj instanceof Panel)?thisObj:new Window("palette","LandKit Focus Review",undefined,{resizeable:true});
        ui.orientation="column";ui.alignChildren=["fill","top"];
        status=ui.add("statictext",undefined,"",{multiline:true});status.preferredSize=[340,48];
        var nav=ui.add("group");nav.orientation="row";
        var prev=nav.add("button",undefined,"Previous cue"),next=nav.add("button",undefined,"Next cue");
        prev.onClick=function(){action("Previous cue",function(){jump(comp,-1);});};next.onClick=function(){action("Next cue",function(){jump(comp,1);});};
        function button(label,fn){var b=ui.add("button",undefined,label);b.onClick=function(){action(label,fn);};return b;}
        button("Show full sidebar / select yellow line",selectManual);
        button("Record focus at yellow line",addFocus);
        button("Approve detected row",approveDetected);
        button("Remove focus at playhead",removeFocus);
        button("Preview animation (hide guides)",preview);
        button("Create final handoff copy",bake);
        button("Hide review guides",function(){hide(comp);});
        button("Use command dialog",menuFallback);
        textStatus();ui.onResizing=ui.onResize=function(){this.layout.resize();};
        ui.onClose=function(){try{hide(comp);}catch(ignored){}return true;};
        if(ui instanceof Window){$.global.LandKitFocusReviewWindow=ui;ui.center();ui.show();}else{ui.layout.layout(true);ui.layout.resize();}
    }catch(e){alert("Floating panel unavailable. Use the command dialog. "+e.toString());menuFallback();}
}(this));
