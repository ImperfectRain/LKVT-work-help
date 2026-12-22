// Vertical Video Toolkit 4 - choose what matters, not where the cursor goes.
(function(){
    var BG="VT Focus Backdrop",REF="VT Focus Picture",TARGET="VT Yellow Target";
    var c=null,ui=null,choice=null,status=null,view="Main",shownView=null;
    function fail(s){throw Error(s);}
    function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
    function quant(t,f){return Math.round(t/f)*f;}
    function tr(l,n){return l.property("ADBE Transform Group").property(n);}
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
    function solid(n,col,w,h){var l=c.layers.addSolid(col,n,w,h,1,c.duration);l.guideLayer=true;return l;}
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
        tr(ref,"ADBE Anchor Point").setValue([v.ax,v.ay]);tr(ref,"ADBE Position").setValue([v.x,v.y]);tr(ref,"ADBE Scale").setValue([v.s*100,v.s*100]);
        var target=find(c,TARGET)||solid(TARGET,[1,0.82,0.05],24,24);tr(target,"ADBE Position").setValue([v.x+(clamp(x,g.b.l,g.b.r)-v.ax)*v.s,v.y+(clamp(y,g.b.t,g.b.b)-v.ay)*v.s]);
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
    function jump(dir){
        var es=cues(c),next=null,f=c.frameDuration;
        if(dir>0){for(var i=0;i<es.length;i++)if(es[i].t>c.time+f/2){next=es[i];break;}}
        else{for(var j=es.length-1;j>=0;j--)if(es[j].t<c.time-f/2){next=es[j];break;}}
        if(!next)fail("No more cues in that direction. You can drag the timeline playhead to any time.");
        c.time=next.t;show();
    }
    function useDetected(){
        var q=cueHere();if(view!=="Detail"||!q||q.y===null)fail("Select Detail and go to a detected control cue, or choose the yellow square manually.");
        var g=geom(c,view);record(c,view,c.time,(g.b.l+g.b.r)/2,q.y,false);show();
    }
    function removeDecision(){var l=decision(c,view,false);if(!l)return;var m=marker(l);if(m.numKeys){var k=m.nearestKeyIndex(c.time);if(Math.abs(m.keyTime(k)-c.time)<c.frameDuration/2)m.removeKey(k);}}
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
    function build(){
        var out=null,views=find(c,"Detail View")?["Main","Detail"]:["Main"],total=0,keys=0,skipped=0;
        if(!confirm("Create a fresh animated copy? Only views with recorded decisions are rebuilt. Existing Position keys on those views are replaced by the recorded targets. Other views and the original are kept."))return;
        try{
            out=c.duplicate();out.comment=c.comment.replace(/\|review=1/g,"");out.name=c.name+" - Animated";hide(out,true);
            for(var j=0;j<views.length;j++){
                var v=views[j],ev=events(out,v);if(!ev.length)continue;
                var g=geom(out,v),meta=decision(out,v,false).comment,bx=coord(meta,"BASEX"),by=coord(meta,"BASEY");
                // BASE fields are adjacent to a separator; fallback to frame zero on old metadata.
                if(bx===null)bx=g.x.valueAtTime(0,true);if(by===null)by=g.y.valueAtTime(0,true);
                var base=aim(g,g.ax+(g.cx-bx)/g.s,g.ay+(g.cy-by)/g.s);
                var z=plan(ev,g,base,out.frameDuration,out.duration-out.frameDuration);
                keys+=writeAxis(g.x,z,0,out.frameDuration)+writeAxis(g.y,z,1,out.frameDuration);total+=z.moves;skipped+=z.skips;
            }
            out.openInViewer();out.time=c.time;alert("Animated copy created.\n"+total+" deliberate movements or cut reframes; "+keys+" Position keys; "+skipped+" tiny or too-close pans omitted.\nOriginal and focus decisions are retained. Review the new composition before handoff.");
        }catch(e){if(out)try{out.remove();}catch(ignore){}throw e;}
    }
    function refresh(){if(!status)return;try{var q=cueHere();status.text="Time: "+c.time.toFixed(2)+" sec | "+events(c,view).length+" recorded\n"+(q?q.s:"Scrub to any important moment.");}catch(e){status.text=e.toString();}}
    function action(label,fn){app.beginUndoGroup(label);try{fn();refresh();}catch(e){alert(label+" stopped.\n"+e.toString()+"\nLine: "+(e.line||"?"));}finally{app.endUndoGroup();}}
    function dialog(){
        var s=prompt("Focus commands for "+view+":\n1 Show picture / select target\n2 Record smooth pan\n3 Record instant cut\n4 Previous cue\n5 Next cue\n6 Use detected control\n7 Remove decision here\n8 Hide guide\n9 Create animated copy\n10 Switch picture","1");
        if(s===null)return;var a=[null,show,function(){saveTarget(false);},function(){saveTarget(true);},function(){jump(-1);},function(){jump(1);},useDetected,removeDecision,function(){hide(c,false);},build,function(){if(find(c,"Detail View"))view=view==="Main"?"Detail":"Main";hide(c,false);}];
        var n=Number(s);if(a[n])action("Focus command",a[n]);
    }
    try{
        var src=app.project.activeItem;if(!(src instanceof CompItem)||!/^VT_EDIT\|/.test(src.comment||""))fail("Open the Vertical Edit, Shot Cues or Control Cues composition.");
        app.beginUndoGroup("Set up focus decisions");
        try{
            if(/\|review=1/.test(src.comment||"")){c=src;hide(c,false);}
            else{
                if(!confirm("Create a Focus Review copy to choose important moments? Your existing edit is not changed."))return;
                c=src.duplicate();c.comment=src.comment+"|review=1";c.name=src.name+" - Focus Review";
                if(find(c,"Detail View")&&!decision(c,"Detail",false)){
                    var cs=cues(c),g=geom(c,"Detail");
                    for(var i=0;i<cs.length;i++)if(/^AUTO Focus/.test(cs[i].s)&&cs[i].y!==null)record(c,"Detail",cs[i].t,(g.b.l+g.b.r)/2,cs[i].y,false);
                }
            }
            c.openInViewer();
        }finally{app.endUndoGroup();}
        ui=new Window("palette","Vertical Video - Focus",undefined,{resizeable:true});ui.orientation="column";ui.alignChildren=["fill","top"];
        var row=ui.add("group");row.add("statictext",undefined,"Picture:");choice=row.add("dropdownlist",undefined,find(c,"Detail View")?["Main","Detail"]:["Main"]);choice.selection=0;
        choice.onChange=function(){action("Switch picture",function(){view=choice.selection.text;hide(c,false);});};
        status=ui.add("statictext",undefined,"",{multiline:true});status.preferredSize=[330,42];
        function button(label,fn){var b=ui.add("button",undefined,label);b.onClick=function(){action(label,fn);};}
        var nav=ui.add("group"),prev=nav.add("button",undefined,"Previous cue"),next=nav.add("button",undefined,"Next cue");
        prev.onClick=function(){action("Previous cue",function(){jump(-1);});};next.onClick=function(){action("Next cue",function(){jump(1);});};
        button("Show picture / select yellow square",show);
        button("Record smooth pan",function(){saveTarget(false);});
        button("Record instant cut",function(){saveTarget(true);});
        button("Use detected control (Detail)",useDetected);
        button("Remove decision here",removeDecision);
        button("Hide focus guide",function(){hide(c,false);});
        button("Create animated copy",build);button("Refresh status",refresh);
        ui.onClose=function(){try{hide(c,false);}catch(ignore){}return true;};
        ui.onResizing=ui.onResize=function(){this.layout.resize();};refresh();$.global.VerticalFocusWindow=ui;ui.center();ui.show();
    }catch(e){alert("Focus tool: "+e.toString()+"\nLine: "+(e.line||"?"));if(c)dialog();}
}());
