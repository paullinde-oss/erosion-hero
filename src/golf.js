  // =====================================================================
  //  BMP OPEN: a secret 18-hole golf match. Pick Tiger and Happy in 2 players (main game).
  //  Stroke play, farthest from the hole plays next, 10 strokes max per hole.
  //  Full shot: LEFT/RIGHT aim -> A -> pick SWING speed / SPIN / HEIGHT -> A -> the arrow sweeps, A locks it
  //  and starts the meter -> A sets power (far left with the driver + dead centre = SUPER SHOT) -> A on the
  //  line for accuracy (early = hook, late = slice). Putting: top-down green, LEFT/RIGHT aim, UP/DOWN putt
  //  strength, A starts the meter, A sets power. SELECT = scorecard, START = pause.
  //  Holes live in src/golf_holes.js (text grids). Club choice is all in gfPickClub (MANUAL_CLUBS for later).
  //  Names here all start with gf/golf: this file shares the game's scope (build.py checks for clashes).
  // =====================================================================
  const GF=(typeof GOLF_SRC!=='undefined')?GOLF_SRC:null;
  const GF_HOLES=(typeof GOLF_HOLES!=='undefined')?GOLF_HOLES:[];
  const GF_IMG={};
  let golf=false, gf=null;
  const isGolfPair=()=>!!GF && GF_HOLES.length===18 && P.length===2 && [P[0].hero.id,P[1].hero.id].sort().join()==='happy,tiger';

  // terrain codes (fine map) -> texture; t (tree) sits on deep rough, b (bush) on light rough, H is the cup on the green
  const GF_T={O:0,T:1,F:2,f:3,r:4,R:5,S:6,W:7,G:8,H:8,t:5,b:4};
  const GF_TEXK=['oob','tee','fairway','fringe','rough','deeprough','sand','water_1','green'];
  const GF_FLAT=['#3b3a22','#5fbf3a','#4fae35','#56b83a','#3f8f2e','#2f6e25','#e2c98f','#2f6fd8','#62d23e'];
  const GF_CLUBS=[
    {id:'1W',name:'DRIVER', carry:250, roll:1,   apex:.10, wood:true},
    {id:'3W',name:'3 WOOD', carry:225, roll:.9,  apex:.11, wood:true},
    {id:'3I',name:'3 IRON', carry:200, roll:.75, apex:.12},
    {id:'4I',name:'4 IRON', carry:190, roll:.7,  apex:.13},
    {id:'5I',name:'5 IRON', carry:180, roll:.65, apex:.14},
    {id:'6I',name:'6 IRON', carry:170, roll:.6,  apex:.15},
    {id:'7I',name:'7 IRON', carry:160, roll:.55, apex:.16},
    {id:'8I',name:'8 IRON', carry:145, roll:.5,  apex:.18},
    {id:'9I',name:'9 IRON', carry:130, roll:.45, apex:.20},
    {id:'PW',name:'P WEDGE',carry:115, roll:.35, apex:.22},
    {id:'SW',name:'S WEDGE',carry:85,  roll:.25, apex:.26},
    {id:'PT',name:'PUTTER', carry:0}];
  const GF_PT=11, GF_SW=10, MANUAL_CLUBS=false;
  // lies: distance %, distance randomness, direction randomness (degrees), aiming-arrow speed
  const GF_LIE={1:{name:'TEE',d:1,dr:.02,ar:1,sp:1}, 2:{name:'FAIRWAY',d:1,dr:.03,ar:1.5,sp:1}, 3:{name:'FRINGE',d:.95,dr:.04,ar:2,sp:1.1},
    4:{name:'ROUGH',d:.85,dr:.08,ar:3,sp:1.3}, 5:{name:'DEEP ROUGH',d:.65,dr:.15,ar:5,sp:1.6}, 6:{name:'FAIRWAY BUNKER',d:.8,dr:.1,ar:4,sp:1.5},
    9:{name:'GREENSIDE BUNKER',d:.55,dr:.15,ar:5,sp:1.7}, 8:{name:'GREEN',d:1,dr:0,ar:0,sp:1}};
  const GF_SPEED=[{name:'SLOW',d:.9,m:1.3},{name:'MEDIUM',d:1,m:1},{name:'FAST',d:1.1,m:.75}];
  const GF_SPIN=['CENTER','TOPSPIN','BACKSPIN','DRAW','FADE'];
  const GF_TRAJ=[{name:'LOW',carry:1.02,apex:.65,roll:1.5,wind:.6},{name:'MID',carry:1,apex:1,roll:1,wind:1},{name:'HIGH',carry:.95,apex:1.45,roll:.55,wind:1.4}];
  const GF_PUTT=[{name:'SOFT',d:8},{name:'MEDIUM',d:16},{name:'FIRM',d:32}];
  const GF_HZ=88, GF_F=150, GF_ROWS=240-GF_HZ, GF_FAR=700, GF_CUP=0.07;
  const GF_TREE_H=[15,9,13,8,14,3.5];
  const GF_PROP={cup:0,tee:1,stake:2,post:3,rock:4,bench:5,cart:6,washer:7,board:8};
  const GF_PROP_H={tee:.6,stake:1,post:1.3,rock:.8,bench:1.2,cart:2.2,washer:1.4,board:2.2,gallery:2.4,stand:7};
  const gfRad=d=>d*Math.PI/180;
  const gfAng=(dx,dy)=>Math.atan2(dx,-dy);       // 0 = up the screen (toward the green)
  const gfToPar=n=>n===0?'E':(n>0?'+'+n:String(n));

  function gfArt(){
    if(GF_IMG.ready) return GF_IMG;
    const fr=a=>a.map(f=>({...f, src:undefined, img:mkImg(f.src)}));
    for(const who of ['tiger','happy']){ GF_IMG[who]={}; for(const k in GF[who]) GF_IMG[who][k]=fr(GF[who][k]); }
    for(const k of ['clubs','trees','flag','props','gallery','sock','ballroll']) GF_IMG[k]=fr(GF[k]);
    for(const k of ['spin','sky','title','cup','card']) GF_IMG[k]=mkImg(GF[k]);
    GF_IMG.tex={}; GF_IMG.texPx=null;
    const keys=Object.keys(GF.tex); let left=keys.length;
    for(const k of keys){ const im=mkImg(GF.tex[k]); GF_IMG.tex[k]=im; im.onload=()=>{ if(--left===0) gfTexPixels(); }; }
    GF_IMG.ground=document.createElement('canvas'); GF_IMG.ground.width=256; GF_IMG.ground.height=GF_ROWS;
    GF_IMG.gctx=GF_IMG.ground.getContext('2d'); GF_IMG.gdata=GF_IMG.gctx.createImageData(256,GF_ROWS);
    GF_IMG.g32=new Uint32Array(GF_IMG.gdata.data.buffer);
    GF_IMG.ready=true; return GF_IMG;
  }
  // textures -> pixel arrays with mip levels 128/64/32/16 (one 128px tile = 32 yards)
  function gfTexPixels(){
    const cv=document.createElement('canvas'); cv.width=cv.height=128; const c=cv.getContext('2d');
    const px={};
    for(const k in GF_IMG.tex){
      c.clearRect(0,0,128,128); c.drawImage(GF_IMG.tex[k],0,0,128,128);
      const lv=[new Uint32Array(c.getImageData(0,0,128,128).data.buffer.slice(0))];
      for(let L=1;L<4;L++){
        const S=128>>L, src=lv[L-1], s2=S*2, out=new Uint32Array(S*S);
        for(let y=0;y<S;y++) for(let x=0;x<S;x++){
          let r=0,g=0,b=0; for(const [dx,dy] of [[0,0],[1,0],[0,1],[1,1]]){ const v=src[(y*2+dy)*s2+x*2+dx]; r+=v&255; g+=(v>>8)&255; b+=(v>>16)&255; }
          out[y*S+x]=0xff000000|((b>>2)<<16)|((g>>2)<<8)|(r>>2);
        }
        lv.push(out);
      }
      px[k]=lv;
    }
    GF_IMG.texPx=px;
    if(gf && gf.H) gfMapCanvas(gf.H);
  }
  const gfFlat32=GF_FLAT.map(h=>{ const n=parseInt(h.slice(1),16); return 0xff000000|((n&255)<<16)|(n&0xff00)|(n>>16); });
  function gfTexFor(t, L){
    const px=GF_IMG.texPx; if(!px) return null;
    let k=GF_TEXK[t]; if(t===7) k='water_'+(1+Math.floor(gameTime*3)%3);
    return px[k][L];
  }

  // ---------- holes ----------
  // the grid (5 yd cells) is smoothed into a 2 px/yd terrain map: each pixel takes the terrain with the most
  // weight among the four nearest cells, so edges come out rounded instead of blocky
  function gfLoadHole(i){
    const def=GF_HOLES[i], rows=def.grid.length, cols=def.grid[0].length;
    const ch=def.grid.map(r=>r.split(''));
    const cell=new Uint8Array(rows*cols);
    let pin=null, tee=[0,0,0];
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      const k=ch[r][c]; cell[r*cols+c]=GF_T[k]??5;
      if(k==='H') pin={x:(c+0.5)*5, y:(r+0.5)*5};
      if(k==='T'){ tee[0]+=(c+0.5)*5; tee[1]+=(r+0.5)*5; tee[2]++; }
    }
    const last=def.path[def.path.length-1];
    if(!pin) pin={x:last[0], y:last[1]}; else pin={x:last[0], y:last[1]};   // exact pin from the layout
    const teeP=tee[2]?{x:tee[0]/tee[2], y:tee[1]/tee[2]-2}:{x:def.path[0][0], y:def.path[0][1]};
    const fw=cols*10, fh=rows*10, fine=new Uint8Array(fw*fh), wsum=new Float32Array(9);
    for(let y=0;y<fh;y++){
      const v=(y+0.5)/10-0.5, r0=Math.floor(v), ty=v-r0;
      for(let x=0;x<fw;x++){
        const u=(x+0.5)/10-0.5, c0=Math.floor(u), tx=u-c0;
        wsum.fill(0);
        for(let k=0;k<4;k++){
          const rr=clamp(r0+(k>>1),0,rows-1), cc=clamp(c0+(k&1),0,cols-1);
          const w=((k&1)?tx:1-tx)*((k>>1)?ty:1-ty);
          wsum[cell[rr*cols+cc]]+=w;
        }
        let best=0; for(let t=1;t<9;t++) if(wsum[t]>wsum[best]) best=t;
        fine[y*fw+x]=best;
      }
    }
    // trees and bushes: one per cell, nudged off the grid so they don't stand in rows
    const trees=[];
    const hash=(a,b)=>{ let h=(a*374761393+b*668265263+i*982451653)|0; h=(h^(h>>>13))*1274126177; return ((h^(h>>>16))>>>0)/4294967296; };
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      const k=ch[r][c]; if(k!=='t'&&k!=='b') continue;
      const h1=hash(r,c), h2=hash(c,r+77), h3=hash(r+13,c+31);
      const kind=k==='b'?5:def.palms&&h3<0.6?4:h3<0.35?0:h3<0.55?1:h3<0.8?2:3;
      trees.push({x:(c+0.2+h1*0.6)*5, y:(r+0.2+h2*0.6)*5, k:kind, h:GF_TREE_H[kind]*(0.85+h3*0.3)});
    }
    const props=def.props.map(([k,x,y])=>({k,x,y,h:GF_PROP_H[k]||1}));
    const H={i, def, rows, cols, ch, cell, fine, fw, fh, pin, tee:teeP, trees, props, path:def.path.map(([x,y])=>({x,y}))};
    // the strip of the map worth showing: the hole's line plus 60 yards either side
    const xs=H.path.map(q=>q.x); H.cx0=Math.max(0,Math.min(...xs)-60); H.cx1=Math.min(cols*5,Math.max(...xs)+60);
    gfMapCanvas(H);
    return H;
  }
  const gfChar=(H,x,y)=>{ const c=Math.floor(x/5), r=Math.floor(y/5); return (c<0||r<0||c>=H.cols||r>=H.rows)?'O':H.ch[r][c]; };
  const gfTerrain=(H,x,y)=>{ const ix=Math.floor(x*2), iy=Math.floor(y*2); return (ix<0||iy<0||ix>=H.fw||iy>=H.fh)?0:H.fine[iy*H.fw+ix]; };
  // overhead map (1 px per yard) for the hole intro and the mini-map
  function gfMapCanvas(H){
    const w=H.cols*5, h=H.rows*5, cv=document.createElement('canvas'); cv.width=w; cv.height=h;
    const c=cv.getContext('2d'), id=c.createImageData(w,h), o=new Uint32Array(id.data.buffer);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const t=gfTerrain(H,x+0.5,y+0.5), T=gfTexFor(t,2);
      o[y*w+x]=T?T[((y)&31)*32+((x)&31)]:gfFlat32[t];
    }
    c.putImageData(id,0,0);
    c.imageSmoothingEnabled=false;
    const tr=GF_IMG.trees;
    for(const t of H.trees){ const f=tr[t.k]; if(!imgReady(f.img)) continue; const s=t.h*0.55, w2=s*f.w/f.h; c.drawImage(f.img, t.x-w2/2, t.y-s*0.8, w2, s); }
    H.map=cv;
  }
  // how far along the layout's centre line a point is (to aim tee shots down doglegs)
  function gfAlong(H,x,y){
    let best=1e9, at=0, acc=0;
    for(let k=0;k<H.path.length-1;k++){
      const a=H.path[k], b=H.path[k+1], dx=b.x-a.x, dy=b.y-a.y, L=Math.hypot(dx,dy);
      const t=clamp(((x-a.x)*dx+(y-a.y)*dy)/(L*L),0,1), d=Math.hypot(x-a.x-t*dx, y-a.y-t*dy);
      if(d<best){ best=d; at=acc+t*L; } acc+=L;
    }
    return at;
  }
  function gfPathPoint(H,along){
    let acc=0;
    for(let k=0;k<H.path.length-1;k++){
      const a=H.path[k], b=H.path[k+1], L=Math.hypot(b.x-a.x,b.y-a.y);
      if(acc+L>=along){ const t=(along-acc)/L; return {x:a.x+t*(b.x-a.x), y:a.y+t*(b.y-a.y)}; }
      acc+=L;
    }
    return {...H.pin};
  }

  // ---------- clubs and aim ----------
  const gfPinDist=pl=>Math.hypot(gf.H.pin.x-pl.x, gf.H.pin.y-pl.y);
  function gfLieAt(H,x,y,first){
    const t=gfTerrain(H,x,y);
    if(t===1) return first?1:2;
    if(t===6) return Math.hypot(H.pin.x-x,H.pin.y-y)<38?9:6;
    if(t===0||t===7) return 5;
    return t;
  }
  function gfEffCarry(ci, lie){
    const c=GF_CLUBS[ci], L=GF_LIE[lie]||GF_LIE[2];
    return c.carry*L.d*(c.wood&&(lie===4||lie===5)?0.9:1);
  }
  // THE club choice: shortest club that gets there at full power, from the clubs this lie allows.
  // (Manual choice later: set MANUAL_CLUBS and UP/DOWN on the aim screen steps through gfClubsFor.)
  function gfClubsFor(lie){
    if(lie===8) return [GF_PT];
    if(lie===9) return [GF_SW];
    const all=[0,1,2,3,4,5,6,7,8,9,10];
    if(lie===1) return all;
    if(lie===5||lie===6) return all.filter(i=>i>=2);
    return all.filter(i=>i>=1);
  }
  function gfPickClub(lie, dist){
    if(lie===8 || (lie===3 && dist<18)) return GF_PT;
    const ok=gfClubsFor(lie);
    for(let k=ok.length-1;k>=0;k--) if(gfEffCarry(ok[k],lie)>=dist*0.97) return ok[k];
    return ok[0];
  }
  function gfAimTarget(pl){
    const H=gf.H, d=gfPinDist(pl), reach=gfEffCarry(pl.club,pl.lie)*1.05;
    if(d<=reach) return {...H.pin};
    const a0=gfAlong(H,pl.x,pl.y);
    for(let a=a0; a<a0+700; a+=2){ const p=gfPathPoint(H,a); if(Math.hypot(p.x-pl.x,p.y-pl.y)>=reach*0.95) return p; }
    return {...H.pin};
  }

  // ---------- input (only the player whose turn it is) ----------
  function gfIn(i){
    const h=(P[i]&&P[i].raw)||{}, prev=gf.prev[i], e={};
    const cur={up:!!h.up, down:!!h.down, left:!!h.left, right:!!h.right, a:!!h.action, b:!!h.back};
    for(const k in cur){ e[k]=cur[k]&&!prev[k]; prev[k]=cur[k]; }
    return {h:cur, e};
  }

  // ---------- sounds ----------
  const gfSnd={
    swing:()=>Snd.noise(0.22,{gain:0.1,filter:'bandpass',freq:900}),
    hit:()=>{ Snd.tone(1900,0.05,{type:'square',gain:0.06}); Snd.noise(0.05,{gain:0.16,freq:3000}); },
    putt:()=>Snd.tone(1200,0.04,{type:'triangle',gain:0.08}),
    cup:()=>{ [1568,1175,784].forEach((f,k)=>setTimeout(()=>Snd.tone(f,0.09,{type:'triangle',gain:0.08}),k*70)); },
    splash:()=>{ Snd.noise(0.6,{gain:0.22,freq:700}); Snd.tone(300,0.3,{type:'triangle',slide:120,gain:0.05}); },
    thud:()=>{ Snd.noise(0.12,{gain:0.18,freq:400}); Snd.tone(110,0.12,{type:'triangle',slide:60,gain:0.08}); },
    cheer:(big)=>{ Snd.noise(big?1.8:1.0,{gain:big?0.12:0.07,freq:1400}); for(let k=0;k<(big?10:5);k++) setTimeout(()=>Snd.noise(0.03,{gain:0.08,freq:2500}),k*110+Math.random()*60); },
    groan:()=>{ Snd.tone(220,0.5,{type:'triangle',slide:150,gain:0.05}); Snd.noise(0.6,{gain:0.05,freq:500}); },
    tick:()=>Snd.tone(880,0.04,{type:'square',gain:0.04}),
    select:()=>Snd.tone(660,0.06,{type:'square',gain:0.05}),
  };

  // ---------- flow ----------
  function startGolf(){
    gfArt(); startSound(); duel=true; coop=true; golf=true; wrestle=false; wr=null;
    basins=[]; obstacles=[]; stakes=[]; particles=[]; popups=[]; banner=null; duelWin=null;
    const mk=(p,i)=>({p, i, hero:p.hero, x:0, y:0, lie:1, strokes:0, scores:[], done:false, prev:null, club:0,
      set:{speed:1, spin:0, traj:1}, putt:1, pickedUp:false});
    gf={phase:'intro', page:0, t:0, hole:0, pl:[mk(P[0],0), mk(P[1],1)], turn:0, honor:0, prev:[{},{}],
      cam:{x:0,y:0,h:2.6,yaw:0}, aim:0, off:0, row:0, meter:null, shot:null, msg:null, card:false, react:null, fade:0, close:null};
    P.forEach(p=>{ p.lives=1; p.inv=0; p.out=false; });
    score=0; lives=0;
    hideAll(); state='PLAYING';
    Snd.play('golf');
  }
  function gfSay(text, col='#fff3c4', dur=1.6, sub=''){ gf.msg={text, sub, col, t:0, dur}; }
  function gfStartHole(i){
    gf.hole=i; gf.H=gfLoadHole(i);
    const H=gf.H, r=Math.random();
    gf.wind={mph:r<0.12?0:Math.round(2+Math.random()*13), dir:Math.floor(Math.random()*8)};
    gf.pl.forEach(pl=>Object.assign(pl,{x:H.tee.x, y:H.tee.y, lie:1, strokes:0, done:false, prev:null, pickedUp:false}));
    gf.phase='holeintro'; gf.t=0; gf.msg=null; gf.close=null;
  }
  function gfOrder(){
    const left=gf.pl.filter(pl=>!pl.done);
    if(!left.length) return null;
    if(left.length===1) return left[0];
    const [a,b]=left, da=gfPinDist(a), db=gfPinDist(b);
    if(Math.abs(da-db)<0.01) return gf.pl[gf.honor];
    return da>db?a:b;
  }
  function gfNextTurn(){
    const pl=gfOrder();
    if(!pl){ gfHoleEnd(); return; }
    gf.turn=pl.i; gfSetupShot(pl);
  }
  function gfSetupShot(pl){
    const H=gf.H, d=gfPinDist(pl);
    gf.fade=0.35; gf.react=null; gf.swingT=null; gf.msg=null; gf.close=null; gf.shot=null; gf.meter=null; gf.off=0;
    gf.prev[pl.i]={up:true,down:true,left:true,right:true,a:true,b:true};   // a held button doesn't fire on the new screen
    pl.club=gfPickClub(pl.lie, d);
    if(pl.club===GF_PT){
      gf.phase='putt'; gf.t=0; gf.aim=gfAng(H.pin.x-pl.x, H.pin.y-pl.y);
      pl.putt=GF_PUTT.findIndex(p=>p.d>=d*1.3); if(pl.putt<0) pl.putt=2;
      gfPuttView(pl);
      return;
    }
    const tg=gfAimTarget(pl);
    gf.aim=gfAng(tg.x-pl.x, tg.y-pl.y);
    gfPlaceCam(pl);
    gf.phase='aim'; gf.t=0;
  }
  function gfPlaceCam(pl){
    const s=Math.sin(gf.aim), c=Math.cos(gf.aim);
    Object.assign(gf.cam,{x:pl.x-s*4, y:pl.y+c*4, h:2.6, yaw:gf.aim});
  }
  function gfHoleEnd(){
    const i=gf.hole;
    gf.pl.forEach(pl=>{ pl.scores[i]=pl.strokes; });
    const [a,b]=gf.pl;
    if(a.strokes!==b.strokes) gf.honor=a.strokes<b.strokes?0:1;
    gf.phase='holeend'; gf.t=0; gf.msg=null;
  }
  const gfTotal=pl=>pl.scores.reduce((s,v)=>s+(v||0),0);
  const gfParThru=pl=>pl.scores.reduce((s,v,k)=>s+(v!=null?GF_HOLES[k].par:0),0);
  function gfScoreName(strokes, par){
    if(strokes===1) return 'HOLE IN ONE!';
    const d=strokes-par;
    return {'-3':'ALBATROSS!','-2':'EAGLE!','-1':'BIRDIE!','0':'PAR','1':'BOGEY','2':'DOUBLE BOGEY','3':'TRIPLE BOGEY'}[d]||(d>0?'+'+d:String(d));
  }

  // ---------- full shots ----------
  function gfHit(power, err){
    const pl=gf.pl[gf.turn], c=GF_CLUBS[pl.club], L=GF_LIE[pl.lie]||GF_LIE[2], sp=GF_SPEED[pl.set.speed], tr=GF_TRAJ[pl.set.traj], spin=pl.set.spin;
    const sup=pl.club===0 && power>=0.97 && Math.abs(err)<0.35;
    let carry=c.carry*power*sp.d*L.d*(c.wood&&(pl.lie===4||pl.lie===5)?0.9:1)*tr.carry*(spin===1?0.97:spin===2?0.98:1);
    carry*=1+(Math.random()*2-1)*L.dr;
    if(sup) carry*=1.15;
    if(pl.set.speed===2 && Math.abs(err)>0.6) carry*=0.94;     // swinging hard and missing costs a bit more
    const A0=gf.aim+gf.off+gfRad((Math.random()*2-1)*L.ar);
    const fx=Math.sin(A0), fy=-Math.cos(A0), rx=Math.cos(A0), ry=Math.sin(A0);
    const wa=gfRad(gf.wind.dir*45), wx=Math.sin(wa)*gf.wind.mph, wy=-Math.cos(wa)*gf.wind.mph;
    const hk=c.apex/0.15*tr.wind, tail=wx*fx+wy*fy, cross=wx*rx+wy*ry;
    carry*=1+0.006*tail*hk;
    const lat=cross*0.5*hk*(carry/200) + err*carry*0.11 + (spin===3?-1:spin===4?1:0)*carry*0.05;
    const apex=carry*c.apex*tr.apex;
    pl.prev={x:pl.x, y:pl.y, lie:pl.lie};
    pl.strokes++;
    gf.shot={sx:pl.x, sy:pl.y, fx, fy, rx, ry, carry:Math.max(2,carry), lat, apex:Math.max(1,apex), T:1.1+carry/115+(tr.apex-1)*0.5,
      s:0, x:pl.x, y:pl.y, z:0, sup, club:pl.club, spin, tr, power, hitTree:false, punch:gfNearTree(gf.H,pl.x,pl.y)};
    if(sup){ gfSay('SUPER SHOT!','#ffd23a',1.4); shake(2,0.3); }
  }
  const gfNearTree=(H,x,y)=>{ for(let dx=-6;dx<=6;dx+=3) for(let dy=-6;dy<=6;dy+=3) if(gfChar(H,x+dx,y+dy)==='t') return true; return false; };
  // ball position along the flight: straight down the aim line, curving more and more toward the end
  function gfFlightPos(S,s){
    const d=S.carry*s, l=S.lat*s*s;
    return {x:S.sx+S.fx*d+S.rx*l, y:S.sy+S.fy*d+S.ry*l, z:4*S.apex*s*(1-s)};
  }
  function gfUpdateFlight(dt){
    const S=gf.shot, H=gf.H, s0=S.s;
    S.s=Math.min(1, S.s+dt/S.T);
    // trees: check every yard flown since last frame
    const steps=Math.max(1,Math.ceil(S.carry*(S.s-s0)));
    for(let k=1;k<=steps;k++){
      const s=s0+(S.s-s0)*k/steps, p=gfFlightPos(S,s);
      if(S.carry*s<(S.punch?16:8)) continue;   // from in among the trees, the first few yards are a punch out under the branches
      if(gfChar(H,p.x,p.y)==='t' && p.z<9.5){
        // each tree cell the ball passes through low gets one roll of the dice per shot (it used to be the same
        // trees every time, so a ball behind them could never get out)
        const cell=Math.floor(p.x/5)*1000+Math.floor(p.y/5), seen=S.trees||(S.trees={});
        if(seen[cell]==null) seen[cell]=Math.random()<0.4;
        if(seen[cell]){
          Object.assign(S,{x:p.x-S.fx*1.5, y:p.y-S.fy*1.5, z:0, s}); gfSnd.thud(); gfSay('TREE!','#e8805e',1.2);
          gfLanded(true); return;
        }
      }
    }
    const p=gfFlightPos(S,S.s); Object.assign(S,p);
    gfChaseCam(dt, S.x, S.y, S.z, S);
    if(S.s>=1) gfLanded(false);
  }
  function gfChaseCam(dt, x, y, z, S){
    const back=12+z*0.5, k=Math.min(1,dt*2.4);
    const tx=x-S.fx*back, ty=y-S.fy*back, th=2.6+z*0.72;
    gf.cam.x+=(tx-gf.cam.x)*k; gf.cam.y+=(ty-gf.cam.y)*k; gf.cam.h+=(th-gf.cam.h)*k;
    const want=gfAng(x-gf.cam.x, y-gf.cam.y); let dy=want-gf.cam.yaw; dy=Math.atan2(Math.sin(dy),Math.cos(dy));
    gf.cam.yaw+=dy*Math.min(1,dt*1.5);
  }
  function gfLanded(tree){
    const S=gf.shot, H=gf.H, pl=gf.pl[gf.turn];
    const t=gfTerrain(H,S.x,S.y);
    if(!tree && t===7) return gfWater(S.carry);
    if(t===0) return gfOB();
    // roll: how far, then walk it yard by yard through whatever it rolls into
    const rf=[0,1,1,.8,.35,.12,0,0,.7][t];
    let R=tree?0:S.carry*0.1*(GF_CLUBS[S.club].roll||0)*S.tr.roll*(S.spin===1?1.6:S.spin===2?0.3:1)*rf;
    if(!tree && S.spin===2 && (t===8||t===2) && GF_CLUBS[S.club].apex>=0.18) R=-(1+2.5*S.power);   // backspin: it zips back
    if(!tree && Math.hypot(S.x-H.pin.x,S.y-H.pin.y)<0.25) return gfHoled(true);
    const dirx=S.fx+S.rx*2*S.lat/S.carry, diry=S.fy+S.ry*2*S.lat/S.carry, n=Math.hypot(dirx,diry), sg=R<0?-1:1;
    const pts=[{x:S.x,y:S.y}]; let E=Math.abs(R), x=S.x, y=S.y, end=null;
    const cost=[99,1,1,1.3,.9,3,7,99,.9];
    while(E>0){
      x+=dirx/n*0.5*sg; y+=diry/n*0.5*sg; const tt=gfTerrain(H,x,y);
      pts.push({x,y});
      if(tt===7){ end='water'; break; }
      if(tt===0){ end='ob'; break; }
      if(tt===6){ break; }
      if(Math.hypot(x-H.pin.x,y-H.pin.y)<0.16 && E<6){ end='holed'; break; }
      E-=0.5*cost[tt];
    }
    S.roll={pts, t:0, T:0.35+Math.abs(R)/11, end, hop:tree?0:S.apex*0.06};
    gf.phase='roll'; gf.t=0;
    if(!tree) gfSnd.thud();
  }
  function gfUpdateRoll(dt){
    const S=gf.shot, Rl=S.roll;
    Rl.t+=dt; const u=Math.min(1,Rl.t/Rl.T), e=1-(1-u)*(1-u);   // slows down as it rolls
    const k=Math.min(Rl.pts.length-1, Math.floor(e*(Rl.pts.length-1))), p=Rl.pts[k];
    S.x=p.x; S.y=p.y; S.z=Rl.hop*Math.abs(Math.sin(u*Math.PI*2))*(1-u);
    gfChaseCam(dt, S.x, S.y, S.z, S);
    if(u>=1){
      if(Rl.end==='water') return gfWater(null);
      if(Rl.end==='ob') return gfOB();
      if(Rl.end==='holed') return gfHoled(true);
      gfRest(S.x, S.y);
    }
  }
  function gfRest(x,y){
    const pl=gf.pl[gf.turn], H=gf.H;
    pl.x=x; pl.y=y; pl.lie=gfLieAt(H,x,y,false);
    const d=gfPinDist(pl), L=GF_LIE[pl.lie];
    const good=pl.lie===8||(pl.lie===2&&gf.shot&&gf.shot.carry>200);
    const bad=pl.lie===9||pl.lie===6||pl.lie===5;
    if(!gf.msg || gf.msg.t>0.8) gfSay(pl.lie===8?'ON THE GREEN':L.name, pl.lie===8?'#7dff7a':bad?'#e8805e':'#fff3c4', 1.6, `${Math.round(d)} YDS TO PIN`);
    if(good) gfSnd.cheer(false);
    gf.react={who:pl, kind:good?'yay':bad?'sad':'wait', t:0};
    gfAfterStroke();
  }
  function gfAfterStroke(){
    const pl=gf.pl[gf.turn];
    if(!pl.done && pl.strokes>=10){ pl.done=true; pl.pickedUp=true; gfSay('PICKED UP','#e8805e',1.6,'10 STROKES MAX'); }
    gf.phase='rest'; gf.t=0;
  }
  // water: +1, drop where it crossed into the hazard (a couple of yards back)
  function gfWater(){
    const S=gf.shot, H=gf.H, pl=gf.pl[gf.turn];
    gfSnd.splash(); burstAt(S.x,S.y);
    let p=S.putt?{x:pl.prev.x,y:pl.prev.y}:{x:S.sx,y:S.sy};
    if(!S.putt) for(let s=S.s; s>0; s-=0.005){ const q=gfFlightPos(S,s), t=gfTerrain(H,q.x,q.y); if(t!==7 && t!==0){ p={x:q.x-S.fx*2,y:q.y-S.fy*2}; break; } }
    if(gfTerrain(H,p.x,p.y)===7||gfTerrain(H,p.x,p.y)===0) p={x:pl.prev.x,y:pl.prev.y};
    pl.strokes++; gfSay('WATER!','#4aa3df',1.8,'+1 STROKE  DROP');
    gfSnd.groan();
    pl.x=p.x; pl.y=p.y; pl.lie=gfLieAt(H,p.x,p.y,false);
    gf.react={who:pl, kind:'sad', t:0}; gfAfterStroke();
  }
  function gfOB(){
    const pl=gf.pl[gf.turn];
    pl.strokes++; gfSay('OUT OF BOUNDS','#e8805e',1.8,'+1 STROKE  REPLAY');
    gfSnd.groan();
    if(pl.prev) Object.assign(pl,{x:pl.prev.x, y:pl.prev.y, lie:pl.prev.lie});
    gf.react={who:pl, kind:'sad', t:0}; gfAfterStroke();
  }
  function burstAt(x,y){ gf.splash={x,y,t:0}; }
  function gfHoled(fromShot){
    const pl=gf.pl[gf.turn], par=gf.H.def.par;
    pl.x=gf.H.pin.x; pl.y=gf.H.pin.y; pl.done=true;
    const name=gfScoreName(pl.strokes, par), d=pl.strokes-par;
    gfSay(fromShot&&pl.strokes>1&&d<=0?'CHIP IN! '+name:name, d<0?'#ffd23a':d===0?'#7dff7a':'#fff3c4', 2.4, `${pTagI(pl.i)} ${pl.hero.name}  ${pl.strokes} STROKES`);
    gfSnd.cup(); setTimeout(()=>gfSnd.cheer(d<0||fromShot), 250);
    gf.react={who:pl, kind:d<=0?'yay':'sad', t:0};
    gf.phase='holed'; gf.t=0;
  }

  // ---------- putting ----------
  function gfSlope(H,x,y){
    const s=H.def.slope, a=gfRad(s.dir), pin=H.pin;
    let vx=Math.sin(a)*s.amt*0.12, vy=-Math.cos(a)*s.amt*0.12;
    const dx=x-pin.x, dy=y-pin.y, r=Math.max(4,Math.hypot(dx,dy));
    vx+=dx/r*s.crown*0.08*Math.min(1,r/12); vy+=dy/r*s.crown*0.08*Math.min(1,r/12);
    return [vx,vy];
  }
  function gfPuttView(pl){
    const H=gf.H, cx=(pl.x+H.pin.x)/2, cy=(pl.y+H.pin.y)/2;
    const span=Math.max(Math.abs(pl.x-H.pin.x)+12, (Math.abs(pl.y-H.pin.y)+12)*256/200, 26);
    const sc=clamp(240/span,4,16);
    gf.pv={cx, cy, sc, ox:128-cx*sc, oy:124-cy*sc};
    const cv=gf.pv.cv=document.createElement('canvas'); cv.width=256; cv.height=240;
    const c=cv.getContext('2d'), id=c.createImageData(256,240), o=new Uint32Array(id.data.buffer);
    const tpp=4/sc, L=tpp<1.2?0:tpp<2.4?1:2, S=128>>L, k=S/32;
    for(let y=0;y<240;y++) for(let x=0;x<256;x++){
      const wx=(x+0.5-gf.pv.ox)/sc, wy=(y+0.5-gf.pv.oy)/sc, t=gfTerrain(H,wx,wy), T=gfTexFor(t,L);
      o[y*256+x]=T?T[((Math.floor(wy*k))&(S-1))*S+((Math.floor(wx*k))&(S-1))]:gfFlat32[t];
    }
    c.putImageData(id,0,0);
  }
  const gfPV=(x,y)=>[gf.pv.ox+x*gf.pv.sc, gf.pv.oy+y*gf.pv.sc];
  function gfPutt(power){
    const pl=gf.pl[gf.turn], D=GF_PUTT[pl.putt].d*Math.max(0.03,power), a=gf.aim+gfRad((Math.random()*2-1)*0.4);
    const v0=Math.sqrt(2*1.0*D);
    pl.prev={x:pl.x, y:pl.y, lie:pl.lie}; pl.strokes++;
    gf.shot={x:pl.x, y:pl.y, vx:Math.sin(a)*v0, vy:-Math.cos(a)*v0, z:0, putt:true, t:0, rolled:0};
    gf.phase='puttroll'; gf.t=0; gfSnd.putt();
  }
  function gfUpdatePutt(dt){
    const S=gf.shot, H=gf.H, pin=H.pin, n=Math.ceil(dt*240);
    for(let k=0;k<n;k++){
      const h=dt/n, sp=Math.hypot(S.vx,S.vy), t=gfTerrain(H,S.x,S.y);
      if(t===7){ return gfWater(); }
      if(t===0){ return gfOB(); }
      if(t===6){ S.vx=S.vy=0; }
      const fr=t===8?1.0:t===3?2.6:t===2||t===1?3.2:t===4?6:10;
      if(sp<0.06 && t!==8){ S.vx=S.vy=0; }
      if(sp>0){
        const [sx,sy]=t===8?gfSlope(H,S.x,S.y):[0,0], g=H.def.slope.grain, ga=gfRad(g);
        const gx=t===8?Math.sin(ga)*0.03:0, gy=t===8?-Math.cos(ga)*0.03:0;
        const ax=-S.vx/sp*fr+sx+gx, ay=-S.vy/sp*fr+sy+gy;
        const nvx=S.vx+ax*h, nvy=S.vy+ay*h;
        if(nvx*S.vx+nvy*S.vy<=0 && Math.hypot(sx,sy)<fr*0.12){ S.vx=S.vy=0; } else { S.vx=nvx; S.vy=nvy; }
        S.x+=S.vx*h; S.y+=S.vy*h; S.rolled+=sp*h;
      }
      const d=Math.hypot(S.x-pin.x, S.y-pin.y), v=Math.hypot(S.vx,S.vy);
      if(d<GF_CUP){
        if(v<1.35){ gf.close&&(gf.close.drop=0); return gfHoled(false); }
        if(v<2.3 && !S.lipped){ S.lipped=true; const a=Math.atan2(S.vy,S.vx)+(Math.random()<0.5?-1:1)*(0.6+Math.random()*0.6); S.vx=Math.cos(a)*v*0.45; S.vy=Math.sin(a)*v*0.45; gfSay('LIP OUT!','#e8805e',1.0); }
      }
    }
    // the low close-up camera at the cup when the ball's rolling at it
    const dx=pin.x-S.x, dy=pin.y-S.y, d=Math.hypot(dx,dy), v=Math.hypot(S.vx,S.vy);
    if(!gf.close && v>0.2 && d<1.3 && d>0.15){
      const ux=S.vx/v, uy=S.vy/v, along=dx*ux+dy*uy, miss=Math.abs(-dx*uy+dy*ux);
      if(along>0.3 && miss<0.45) gf.close={ux, uy, t:0};
    }
    if(gf.close){ gf.close.t+=dt; if(d>2.6) gf.close=null; }
    if(v===0){
      gf.close&&(gf.close.hold=(gf.close.hold||0)+dt);
      if(!gf.close || gf.close.hold>0.7){
        const pl=gf.pl[gf.turn];
        pl.x=S.x; pl.y=S.y; pl.lie=gfLieAt(H,S.x,S.y,false);
        gf.close=null;
        const dd=gfPinDist(pl);
        gfSay(dd<0.6?'TAP-IN LEFT':`${Math.round(dd*3)} FT LEFT`, '#fff3c4', 1.3);
        gf.react={who:pl, kind:dd<0.6?'wait':'sad', t:0};
        gfAfterStroke();
      }
    }
  }

  // ---------- CPU golfer (Mini Games): presses A through the same aim, setup, sweep and meter as a player ----------
  // easy: rough aim, loose power and accuracy; hard: allows for the wind, stops the sweep near centre, tight meter
  // where the CPU wants to put it: a fan of aims and carries, each scored by how close it ends up, the ground it
  // lands on, and trees in the low part of the flight (so it chips out sideways instead of hitting the same tree)
  function gfCpuPlan(pl){
    const H=gf.H, cl=GF_CLUBS[pl.club], max=gfEffCarry(pl.club,pl.lie)*GF_SPEED[pl.set.speed].d, pin=H.pin;
    const base=gfAng(pin.x-pl.x, pin.y-pl.y), LIEC={0:300,7:300,5:30,4:12,6:22,9:14,3:2,1:0,2:0,8:-6};
    const bad=(x,y)=>{ const t=gfTerrain(H,x,y); return t===0||t===7; };
    let best=null;
    for(let da=-75; da<=75; da+=5) for(const f of [1,0.92,0.84,0.76,0.68,0.6,0.5,0.4,0.3,0.22]){
      const carry=max*f, a=base+gfRad(da), fx=Math.sin(a), fy=-Math.cos(a), rx=Math.cos(a), ry=Math.sin(a);
      const apex=carry*cl.apex, m=gfRad((GF_LIE[pl.lie]||GF_LIE[2]).ar+2); let tree=0;
      for(const [da2,wt] of [[0,1],[-m,0.6],[m,0.6]]){   // the line, and a shot's worth of spray either side of it
        const gx=Math.sin(a+da2), gy=-Math.cos(a+da2);
        for(let u=8; u<carry; u+=2){ const q=u/carry; if(4*apex*q*(1-q)<9.5 && gfChar(H,pl.x+gx*u,pl.y+gy*u)==='t'){ tree+=wt; } }
      }
      const lx=pl.x+fx*carry, ly=pl.y+fy*carry, roll=carry*0.07, ex=lx+fx*roll, ey=ly+fy*roll;
      const t=gfTerrain(H,ex,ey);
      let cost=Math.hypot(pin.x-ex,pin.y-ey)+(LIEC[t]??10)+tree*70+Math.abs(da)*0.04;
      if(bad(lx,ly)) cost+=300;
      for(const m of [-7,7]) if(bad(ex+rx*m,ey+ry*m)) cost+=40;   // stay a few yards off water and OB
      if(!best || cost<best.cost) best={cost, a, pow:f};
    }
    return best;
  }
  function gfCpu(dt, pl){
    const L=cpuLv(), key=gf.turn+':'+pl.strokes+':'+gf.phase+':'+gf.hole;
    for(const k in cpuHeld) cpuHeld[k]=false;
    let c=gf.cpu; if(!c || c.key!==key) c=gf.cpu={key, t:0};
    c.t+=dt;
    const N=()=>Math.random()*2-1;
    const press=()=>{ if(gf.cpuLast){ gf.cpuLast=false; return; } cpuHeld.action=true; gf.cpuLast=true; };
    if(gf.cpuLast && !['meter'].includes(gf.phase)) gf.cpuLast=false;
    switch(gf.phase){
      case 'aim': {
        if(c.t>0.7 && !c.aimed){
          c.aimed=true;
          const plan=gfCpuPlan(pl); gf.cpuPow=plan.pow; gf.aim=plan.a;
          if(L===2){   // play the crosswind: aim off by however far it would blow the ball
            const cl=GF_CLUBS[pl.club], A0=gf.aim, rx=Math.cos(A0), ry=Math.sin(A0), wa=gfRad(gf.wind.dir*45);
            const cross=Math.sin(wa)*gf.wind.mph*rx-Math.cos(wa)*gf.wind.mph*ry, carry=Math.min(gfPinDist(pl), gfEffCarry(pl.club,pl.lie));
            gf.aim-=Math.atan2(cross*0.5*(cl.apex/0.15)*(carry/200)*0.8, carry);
          }
          gf.aim+=gfRad(N()*[8,3.5,0.8][L]); gfPlaceCam(pl);
        }
        if(c.t>1.2) press();
        break;
      }
      case 'setup': if(c.t>0.45) press(); break;
      case 'sweep': {
        const Lie=GF_LIE[pl.lie]||GF_LIE[2], amp=gfRad(2+Lie.ar);
        if(c.t>0.5 && (Math.abs(gf.off)<=amp*[0.8,0.4,0.12][L] || c.t>4)) press();
        break;
      }
      case 'meter': {
        const M=gf.meter;
        if(c.pow==null){
          let want=gf.cpuPow??1;
          if(L===2){ const A0=gf.aim, wa=gfRad(gf.wind.dir*45), tail=Math.sin(wa)*gf.wind.mph*Math.sin(A0)+(-Math.cos(wa))*gf.wind.mph*(-Math.cos(A0)); want/=1+0.006*tail*(GF_CLUBS[pl.club].apex/0.15)*0.8; }
          c.pow=want*(1+N()*[0.18,0.09,0.025][L]); c.acc=N()*[0.05,0.025,0.006][L];
        }
        if(M.st===1){ if(M.u>=Math.min(0.995,c.pow)) press(); else gf.cpuLast=false; }
        else if(M.st===2){ if(M.u<=c.acc) press(); else gf.cpuLast=false; }
        break;
      }
      case 'putt': {
        if(c.t>0.8 && !c.aimed){ c.aimed=true; const H=gf.H; gf.aim=gfAng(H.pin.x-pl.x, H.pin.y-pl.y)+gfRad(N()*[5,2.5,0.6][L]); }
        if(c.t>1.3 && gf.t>0.3) press();
        break;
      }
      case 'pmeter': {
        if(c.pow==null){ const d=gfPinDist(pl); c.pow=(d+0.35)/GF_PUTT[pl.putt].d*(1+N()*[0.32,0.16,0.045][L]); }
        if(gf.meter.u>=Math.min(1,c.pow)) press();
        break;
      }
    }
  }
  // ---------- update ----------
  function gfToggleCard(){ if(!gf || ['intro','final','board','over'].includes(gf.phase)) return; gf.card=!gf.card; gfSnd.select(); }
  function updateGolf(dt){
    gf.t+=dt; if(gf.fade>0) gf.fade-=dt;
    if(gf.msg){ gf.msg.t+=dt; if(gf.msg.t>gf.msg.dur) gf.msg=null; }
    if(gf.react) gf.react.t+=dt;
    if(gf.swingT!=null) gf.swingT+=dt;
    if(gf.splash){ gf.splash.t+=dt; if(gf.splash.t>1) gf.splash=null; }
    if(gf.card){ for(const i of [0,1]){ const {e}=gfIn(i); if(e.b||e.a) gf.card=false; } return; }
    const pl=gf.pl[gf.turn];
    if(P[gf.turn] && P[gf.turn].cpu) gfCpu(dt, pl); else if(P.some(p=>p.cpu)) for(const k in cpuHeld) cpuHeld[k]=false;
    switch(gf.phase){
      case 'intro': {
        const ins=[gfIn(0).e, gfIn(1).e];
        if(gf.t>0.6 && ins.some(e=>e.a)){ gfSnd.select(); gf.page++; gf.t=0; if(gf.page>3) gfStartHole(0); }
        break;
      }
      case 'holeintro': {
        const ins=[gfIn(0).e, gfIn(1).e];
        if(gf.t>4.5 || (gf.t>0.5 && ins.some(e=>e.a))) gfNextTurn();
        break;
      }
      case 'aim': {
        const {h,e}=gfIn(gf.turn), dir=(h.right?1:0)-(h.left?1:0);
        if(dir){ gf.aimHeld=(gf.aimHeld||0)+dt; gf.aim+=gfRad(dir*(gf.aimHeld<0.35?6:gf.aimHeld<1?18:40))*dt; gfPlaceCam(pl); } else gf.aimHeld=0;
        if(MANUAL_CLUBS && (e.up||e.down)){ const ok=gfClubsFor(pl.lie), k=ok.indexOf(pl.club); pl.club=ok[clamp(k+(e.up?-1:1),0,ok.length-1)]; gfSnd.tick(); }
        if(e.a){ gf.phase='setup'; gf.row=0; gfSnd.select(); }
        break;
      }
      case 'setup': {
        const {e}=gfIn(gf.turn);
        if(e.up){ gf.row=(gf.row+2)%3; gfSnd.tick(); }
        if(e.down){ gf.row=(gf.row+1)%3; gfSnd.tick(); }
        if(e.left||e.right){
          const d=e.right?1:-1, s=pl.set;
          if(gf.row===0) s.speed=clamp(s.speed+d,0,2);
          else if(gf.row===1) s.spin=(s.spin+d+5)%5;
          else s.traj=clamp(s.traj+d,0,2);
          gfSnd.tick();
        }
        if(e.b){ gf.phase='aim'; gfSnd.select(); }
        if(e.a){ gf.phase='sweep'; gf.t=0; gf.sweepT=Math.random()*3; gfSnd.select(); }
        break;
      }
      case 'sweep': {
        const {e}=gfIn(gf.turn), L=GF_LIE[pl.lie]||GF_LIE[2];
        gf.sweepT+=dt*0.55*L.sp; gf.off=gfRad(2+L.ar)*Math.sin(gf.sweepT*Math.PI*2);
        if(e.b){ gf.phase='setup'; gf.off=0; gfSnd.select(); }
        else if(e.a){ gf.phase='meter'; gf.meter={u:0, st:1, power:0, acc:0}; gfSnd.tick(); }
        break;
      }
      case 'meter': {
        const {e}=gfIn(gf.turn), M=gf.meter, v=1/(1.5*GF_SPEED[pl.set.speed].m);   // ~1.5 s to fill at MEDIUM
        if(M.st===1){
          M.u+=v*dt;
          if(e.a || M.u>=1){ M.power=Math.min(1,M.u); M.u=Math.min(1,M.u); M.st=2; gfSnd.tick(); }
        } else {
          M.u-=v*1.05*dt;
          if(e.a || M.u<=-0.08){ M.acc=Math.max(-0.08,M.u); M.st=3;
            gfHit(M.power, clamp(-M.acc/0.035,-3,3)*(Math.abs(M.acc)<0.012?0:1));   // early = hook (left), late = slice (right)
            gf.shotTee=pl.lie===1; gf.phase='swing'; gf.t=0; gf.swingT=0; gfSnd.swing(); }
        }
        break;
      }
      case 'swing': {     // the meter already took the club back and brought it down: this is contact
        if(gf.t>=0.05){ gf.phase='flight'; gfSnd.hit(); }
        break;
      }
      case 'flight': gfUpdateFlight(dt); break;
      case 'roll': gfUpdateRoll(dt); break;
      case 'rest': {
        const ins=[gfIn(0).e, gfIn(1).e];
        if(gf.t>2.4 || (gf.t>0.7 && ins.some(e=>e.a))) gfNextTurn();
        break;
      }
      case 'holed': {
        const ins=[gfIn(0).e, gfIn(1).e];
        if(gf.t>3 || (gf.t>1 && ins.some(e=>e.a))) gfNextTurn();
        break;
      }
      case 'putt': {
        const {h,e}=gfIn(gf.turn), dir=(h.right?1:0)-(h.left?1:0);
        if(dir){ gf.aimHeld=(gf.aimHeld||0)+dt; gf.aim+=gfRad(dir*(gf.aimHeld<0.35?4:gf.aimHeld<1?12:30))*dt; } else gf.aimHeld=0;
        if(e.up){ pl.putt=Math.min(2,pl.putt+1); gfSnd.tick(); }
        if(e.down){ pl.putt=Math.max(0,pl.putt-1); gfSnd.tick(); }
        if(e.a && gf.t>0.3){ gf.phase='pmeter'; gf.meter={u:0, st:1}; gfSnd.tick(); }
        break;
      }
      case 'pmeter': {
        const {e}=gfIn(gf.turn), M=gf.meter;
        M.u+=dt/1.3;
        if(e.b){ gf.phase='putt'; gf.meter=null; break; }
        if(e.a || M.u>=1){ M.power=Math.min(1,M.u); gf.puttT=0; gfPutt(M.power); }
        break;
      }
      case 'puttroll': gfUpdatePutt(dt); break;
      case 'holeend': {
        const ins=[gfIn(0).e, gfIn(1).e];
        if(gf.t>1 && ins.some(e=>e.a) || gf.t>8){ if(gf.hole<17) gfStartHole(gf.hole+1); else gfFinal(); }
        break;
      }
      case 'final': {
        const ins=[gfIn(0).e, gfIn(1).e];
        if(gf.t>1.2 && ins.some(e=>e.a)) gfSaveNames();
        break;
      }
      case 'board': {
        const ins=[gfIn(0).e, gfIn(1).e];
        if(gf.t>1 && ins.some(e=>e.a)) gfFinish();
        break;
      }
    }
  }
  function gfFinal(){
    gf.phase='final'; gf.t=0; gf.msg=null;
    const [a,b]=gf.pl, ta=gfTotal(a), tb=gfTotal(b);
    gf.winner=ta===tb?null:ta<tb?a:b;
    gfSnd.cheer(true);
  }
  // after 18: each player types a name, both rounds are saved to this computer's BMP Open board
  function gfSaveNames(){
    if(P[1].cpu){   // vs the CPU: only the player's round goes on the board
      openTextEntry('ENTER YOUR NAME','BMP OPEN',10,n1=>{
        const now=new Date().toISOString(), pl=gf.pl[0];
        const rows=[{name:(n1||'').trim()||'ANONYMOUS', hero:pl.hero.id, total:gfTotal(pl), date:now}];
        gfBoardAdd(rows); gf.saved=rows;
        hideAll(); state='PLAYING'; gf.phase='board'; gf.t=0;
        gf.prev=[{a:true,b:true},{a:true,b:true}];
      });
      return;
    }
    openTextEntry('1P: ENTER NAME','BMP OPEN  1 OF 2',10,n1=>
      openTextEntry('2P: ENTER NAME','BMP OPEN  2 OF 2',10,n2=>{
        const now=new Date().toISOString();
        const rows=gf.pl.map((pl,k)=>({name:((k?n2:n1)||'').trim()||'ANONYMOUS', hero:pl.hero.id, total:gfTotal(pl), date:now}));
        gfBoardAdd(rows); gf.saved=rows;
        hideAll(); state='PLAYING'; gf.phase='board'; gf.t=0;
        gf.prev=[{a:true,b:true},{a:true,b:true}];
      }, 1));
  }
  function gfEntryBack(){ textEntry=null; hideAll(); state='PLAYING'; gf.phase='final'; gf.t=0; gf.prev=[{a:true,b:true},{a:true,b:true}]; }
  const GF_BOARD_KEY='eh_golf_board';
  function gfBoard(){ try{ return JSON.parse(localStorage.getItem(GF_BOARD_KEY)||'[]'); }catch(e){ return []; } }
  function gfBoardAdd(rows){
    const b=gfBoard().concat(rows).sort((p,q)=>p.total-q.total||p.date.localeCompare(q.date)).slice(0,50);
    try{ localStorage.setItem(GF_BOARD_KEY, JSON.stringify(b)); }catch(e){}
  }
  function gfFinish(){
    const w=gf.winner;
    gf.phase='over';
    HERO=(w||gf.pl[0]).hero;
    duelWin=w?{i:w.i, hero:w.hero}:null;
    showEnding();
    $('endTitle').textContent=!w?'ALL SQUARE!':P[w.i].cpu?'CPU WINS!':'YOU WIN!';
    $('endSub').textContent=w?`${pTagI(w.i)} ${w.hero.name}  ${gfTotal(w)} (${gfToPar(gfTotal(w)-72)})`:'';
  }

  // ---------- drawing ----------
  function gfFrame(f, x, y, k=1, flip=false){
    if(!f || !imgReady(f.img)) return;
    if(flip){ ctx.save(); ctx.translate(x,y); ctx.scale(-1,1); ctx.drawImage(f.img, f.ox*k, f.oy*k, f.w*k, f.h*k); ctx.restore(); }
    else ctx.drawImage(f.img, x+f.ox*k, y+f.oy*k, f.w*k, f.h*k);
  }
  function gfBox(x,y,w,h,col='rgba(8,20,12,.82)',edge='#e8b923'){
    ctx.fillStyle=col; ctx.fillRect(x,y,w,h);
    ctx.fillStyle=edge; ctx.fillRect(x,y,w,1); ctx.fillRect(x,y+h-1,w,1);
  }
  function gfSky(yaw){
    const sk=GF_IMG.sky;
    ctx.fillStyle='#3f8fe6'; ctx.fillRect(0,0,256,GF_HZ);
    if(imgReady(sk)){
      const W=256, off=(((-yaw/(Math.PI*2))*W*3)%W+W)%W;
      for(let x=off-W; x<256; x+=W) ctx.drawImage(sk, x, GF_HZ-72, W, 72);
    }
  }
  function gfRender3D(){
    const H=gf.H, cam=gf.cam, o=GF_IMG.g32, fine=H.fine, fw=H.fw, fh=H.fh;
    const fx=Math.sin(cam.yaw), fy=-Math.cos(cam.yaw), rx=Math.cos(cam.yaw), ry=Math.sin(cam.yaw);
    const texs=[0,1,2,3].map(L=>Array.from({length:9},(_,t)=>gfTexFor(t,L)));
    const fogR=150, fogG=190, fogB=150;
    for(let row=0; row<GF_ROWS; row++){
      const d=cam.h*GF_F/(row+0.5), base=row*256;
      if(d>GF_FAR){ o.fill(0xff96be96,base,base+256); continue; }
      const lat=d/GF_F, tpp=lat*4, L=tpp<1.4?0:tpp<2.8?1:tpp<5.6?2:3, S=128>>L, M=S-1, k=S/32, TL=texs[L];
      let wx=cam.x+fx*d-rx*lat*128, wy=cam.y+fy*d-ry*lat*128;
      const sx=rx*lat, sy=ry*lat, fog=clamp((d-200)/(GF_FAR-200),0,1)*0.8;
      for(let x=0;x<256;x++){
        const ix=Math.floor(wx*2), iy=Math.floor(wy*2);
        const t=(ix<0||iy<0||ix>=fw||iy>=fh)?0:fine[iy*fw+ix], T=TL[t];
        let c=T?T[((Math.floor(wy*k))&M)*S+((Math.floor(wx*k))&M)]:gfFlat32[t];
        if(fog>0){ const r=c&255, g=(c>>8)&255, b=(c>>16)&255;
          c=0xff000000|((b+(fogB-b)*fog)<<16)|((g+(fogG-g)*fog)<<8)|(r+(fogR-r)*fog); }
        o[base+x]=c; wx+=sx; wy+=sy;
      }
    }
    GF_IMG.gctx.putImageData(GF_IMG.gdata,0,0);
    ctx.drawImage(GF_IMG.ground, 0, GF_HZ, 256, GF_ROWS);
  }
  // world point -> screen (null if behind the camera)
  function gfProj(x,y,z=0){
    const cam=gf.cam, fx=Math.sin(cam.yaw), fy=-Math.cos(cam.yaw), rx=Math.cos(cam.yaw), ry=Math.sin(cam.yaw);
    const dx=x-cam.x, dy=y-cam.y, d=dx*fx+dy*fy;
    if(d<0.8) return null;
    return {x:128+(dx*rx+dy*ry)*GF_F/d, y:GF_HZ+(cam.h-z)*GF_F/d, k:GF_F/d, d};
  }
  function gfDrawWorld(){
    const H=gf.H, list=[];
    const add=(x,y,hgt,f,minPx=0)=>{ const p=gfProj(x,y); if(!p||p.d>GF_FAR) return; let h=hgt*p.k; if(h<minPx) h=minPx; if(h<0.7) return;
      const w=h*f.w/f.h; if(p.x+w<0||p.x-w>256) return; list.push({d:p.d, f, x:p.x, y:p.y, w, h}); };
    const near=['flight','roll','rest'].includes(gf.phase)?7:0;   // the chase camera can end up among the trees: skip the ones right in its face
    for(const t of H.trees){ if(near){ const q=gfProj(t.x,t.y); if(q && q.d<near) continue; } add(t.x,t.y,t.h,GF_IMG.trees[t.k]); }
    for(const pr of H.props){
      const f=pr.k==='gallery'?GF_IMG.gallery[0]:pr.k==='stand'?GF_IMG.gallery[1]:GF_IMG.props[GF_PROP[pr.k]];
      if(f) add(pr.x,pr.y,pr.h,f);
    }
    add(H.pin.x,H.pin.y,3.2,GF_IMG.flag[Math.floor(gameTime*4)%3],10);
    // the other ball(s) still in play
    // (not one that hasn't been hit yet: it's still in his pocket, not sitting on the same tee)
    for(const pl of gf.pl) if(!pl.done && pl.i!==gf.turn && pl.strokes>0){ const p=gfProj(pl.x,pl.y); if(p) list.push({d:p.d, ball:true, x:p.x, y:p.y, r:Math.max(1,0.06*p.k), col:TAG_COL[pl.i]}); }
    list.sort((a,b)=>b.d-a.d);
    for(const o of list){
      if(o.ball){ gfBallAt(o.x, o.y, o.r/2.5, true, false); ctx.fillStyle=o.col; ctx.fillRect(o.x-1,o.y-o.r*2-4,2,2); continue; }
      if(imgReady(o.f.img)) ctx.drawImage(o.f.img, o.x-o.w/2, o.y-o.h, o.w, o.h);
    }
  }
  // the swing follows the meter: filling the power bar takes the club back, the bar coming back brings it
  // down, the second A is contact, then the follow-through plays out. Frames per golfer (indexes into .swing):
  // addr = over the ball, back = on the way up (last = top), down = on the way down, impact, follow.
  const GF_SEQ={tiger:{addr:0, back:[1,2], down:[3], impact:4, follow:[5,6,7]},    // 8-frame swing sheets:
                happy:{addr:0, back:[1,2], down:[3], impact:4, follow:[5,6,7]}};   // address, 2 back, down, impact, 3 through
  function gfSwingFrame(pl){
    const G=GF_IMG[pl.hero.id].swing, q=GF_SEQ[pl.hero.id]||GF_SEQ.happy, ph=gf.phase, M=gf.meter;
    if(ph==='meter' && M){
      if(M.st===1){ const n=q.back.length, i=Math.floor(clamp(M.u,0,0.999)*(n+1))-1; return G[i<0?q.addr:q.back[i]]; }
      const top=q.back[q.back.length-1], d=clamp((M.power-M.u)/Math.max(0.05,M.power),0,1), n=q.down.length, i=Math.floor(d*(n+1))-1;
      return G[i<0?top:q.down[i]];
    }
    if(ph==='swing') return G[q.impact];
    if(['flight','roll','rest'].includes(ph)){ const t=gf.swingT||0, i=Math.min(q.follow.length-1, Math.floor((t-0.05)/0.09)); return G[i<0?q.impact:q.follow[i]]; }
    return G[q.addr];
  }
  // ball (and tee, only for the tee shot) at the golfer's feet, drawn by the game rather than the art
  function gfBallAt(x, y, k, ball, tee){
    const r=Math.max(1, 2.5*k), th=tee?Math.max(1, 3.6*k):0;
    if(tee){ const w=Math.max(1, Math.round(1.3*k));
      ctx.fillStyle='#6b4a12'; ctx.fillRect(Math.round(x-w/2)-1, Math.round(y-th)-1, w+2, Math.round(th)+1);
      ctx.fillStyle='#e8c25a'; ctx.fillRect(Math.round(x-w/2), Math.round(y-th), w, Math.round(th));
      ctx.fillRect(Math.round(x-w*1.2), Math.round(y-th), Math.round(w*2.4), Math.max(1,Math.round(k*0.8))); }
    else { ctx.fillStyle='rgba(0,0,0,.3)'; ctx.fillRect(Math.round(x-r), Math.round(y-r*0.35), Math.round(r*2), Math.max(1,Math.round(r*0.6))); }
    if(!ball) return;
    const cy=y-th-r;
    ctx.fillStyle='#26301f'; ctx.beginPath(); ctx.arc(x, cy, r+0.6, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle='#f4f4ee'; ctx.beginPath(); ctx.arc(x, cy, r, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle='#c9cbc2'; ctx.beginPath(); ctx.arc(x+r*0.25, cy+r*0.3, r*0.6, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle='#fff'; ctx.fillRect(Math.round(x-r*0.45), Math.round(cy-r*0.55), Math.max(1,Math.round(r*0.45)), Math.max(1,Math.round(r*0.45)));
  }
  function gfDrawGolfer(pl){
    const S=gf.shot, ph=gf.phase, f=gfSwingFrame(pl);
    const after=S && !S.putt && ['flight','roll','rest'].includes(ph);
    const p=after?gfProj(S.sx,S.sy):gfProj(pl.x,pl.y); if(!p || (after && p.d<=1)) return;
    const k=p.k/37.5, before=['aim','setup','sweep','meter','swing'].includes(ph);
    const tee=before?pl.lie===1:after&&gf.shotTee;
    gfFrame(f, p.x, p.y, k);
    if(before||tee) gfBallAt(p.x, p.y, k, before, tee);
  }
  function gfDrawBall3D(){
    const S=gf.shot; if(!S || S.putt) return;
    if(!['swing','flight','roll','rest'].includes(gf.phase)) return;
    if(gf.phase==='swing') return;
    const g=gfProj(S.x,S.y,0), b=gfProj(S.x,S.y,S.z);
    if(!g||!b) return;
    const r=Math.max(1.5,0.07*b.k);
    ctx.fillStyle='rgba(0,0,0,.35)'; ctx.fillRect(g.x-r, g.y-r*0.5, r*2, r);
    // a short trail so the ball can be followed against the sky
    if(gf.phase==='flight'){ const q=gfProj(...Object.values(gfFlightPos(S,Math.max(0,S.s-0.03))).slice(0,2), gfFlightPos(S,Math.max(0,S.s-0.03)).z); if(q){ ctx.strokeStyle='rgba(255,255,255,.5)'; ctx.lineWidth=1; ctx.beginPath(); ctx.moveTo(q.x,q.y-r); ctx.lineTo(b.x,b.y-r); ctx.stroke(); } }
    ctx.fillStyle='#1d2a18'; ctx.beginPath(); ctx.arc(b.x, b.y-r, r+0.6, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(b.x, b.y-r, r, 0, Math.PI*2); ctx.fill();
    if(gf.splash){ const s=gfProj(gf.splash.x,gf.splash.y); if(s){ const u=gf.splash.t; ctx.fillStyle=`rgba(220,240,255,${1-u})`; for(let k=0;k<7;k++){ const a=k/7*Math.PI; ctx.fillRect(s.x+Math.cos(a)*u*14*s.k/10-1, s.y-Math.sin(a)*u*16*s.k/10*(1-u)-2, 2, 2); } } }
  }
  function gfAimGuide(pl){
    // landing marker at full-power carry, and the sweeping arrow on the ground
    const c=gfEffCarry(pl.club,pl.lie)*GF_SPEED[pl.set.speed].d*GF_TRAJ[pl.set.traj].carry;
    const a=gf.aim+(gf.phase==='sweep'||gf.phase==='meter'?gf.off:0), fx=Math.sin(a), fy=-Math.cos(a);
    const tx=pl.x+fx*c, ty=pl.y+fy*c, p=gfProj(tx,ty);
    if(p){ const s=Math.max(3,Math.min(10,p.k*3)); ctx.strokeStyle=Math.floor(gameTime*4)%2?'#ffd23a':'#fff'; ctx.lineWidth=1;
      ctx.beginPath(); ctx.moveTo(p.x-s,p.y-s/2); ctx.lineTo(p.x+s,p.y+s/2); ctx.moveTo(p.x+s,p.y-s/2); ctx.lineTo(p.x-s,p.y+s/2); ctx.stroke(); }
    if(gf.phase==='sweep'||gf.phase==='meter'){
      ctx.fillStyle='rgba(255,230,60,.9)';
      for(let d=6; d<Math.min(c,90); d+=d<20?3:6){ const q=gfProj(pl.x+fx*d, pl.y+fy*d); if(q) ctx.fillRect(q.x-1, q.y-1, 2, 2); }
    }
  }
  function gfHud(pl){
    const H=gf.H, def=H.def;
    // hole box
    gfBox(2,2,92,28);
    text(`HOLE ${def.n}`, 6, 5, {color:'#ffd23a'});
    text(`PAR ${def.par} ${def.yards}Y`, 6, 18, {color:'#fff3c4'});
    // player box
    gfBox(150,2,104,28);
    const face=pl.hero._wrFace||(pl.hero._wrFace=mkImg(pl.hero.face));
    ctx.fillStyle=TAG_COL[pl.i]; ctx.fillRect(152,4,24,24); if(imgReady(face)) ctx.drawImage(face,153,5,22,22);
    text(`${pTagI(pl.i)} ${pl.hero.name}`, P[pl.i].cpu?174:180, 5, {color:TAG_COL[pl.i]});
    const tp=gfTotal(pl)-gfParThru(pl);
    text(`SHOT ${pl.strokes+(['aim','setup','sweep','meter','putt','pmeter'].includes(gf.phase)?1:0)}`, 180, 18, {color:'#fff3c4'}); text(gfToPar(tp), 251, 18, {align:'right', color:tp<0?'#ff6b5a':'#fff'});
    // wind
    gfBox(98,2,48,28);
    const m=gf.wind.mph, sock=GF_IMG.sock[m<4?0:m<10?1:2];
    if(m>0){
      const rel=gfRad(gf.wind.dir*45)-(gf.phase.startsWith('p')?0:gf.cam.yaw);
      ctx.save(); ctx.translate(110,16); ctx.rotate(rel-Math.PI/2);   // the sock art blows to the right
      if(sock && imgReady(sock.img)) ctx.drawImage(sock.img, -4, -sock.h*0.45/2-2, sock.w*0.45, sock.h*0.45);
      ctx.restore();
    } else text('-', 110, 12, {align:'center'});
    text(`${m}`, 136, 6, {align:'center', color:'#fff3c4'}); text('MPH', 136, 18, {align:'center', color:'#8fd0ff'});
  }
  function gfClubBox(pl){
    const c=GF_CLUBS[pl.club], ic=GF_IMG.clubs[pl.club];
    gfBox(176,206,78,32);
    if(ic && imgReady(ic.img)) ctx.drawImage(ic.img, 180, 209, ic.w*1.15, ic.h*1.15);
    text(c.name, 250, 210, {align:'right', color:'#fff3c4'});
    text(pl.club===GF_PT?GF_PUTT[pl.putt].name:`${Math.round(gfEffCarry(pl.club,pl.lie))}Y`, 250, 224, {align:'right', color:'#ffd23a'});
  }
  function gfLieBox(pl){
    const L=GF_LIE[pl.lie]||GF_LIE[2];
    gfBox(2,206,96,32);
    text(L.name.length>10?L.name.split(' ')[0]:L.name, 6, 210, {color:pl.lie===9||pl.lie===5||pl.lie===6?'#e8805e':'#7dff7a'});
    text(`PIN ${Math.round(gfPinDist(pl))}Y`, 6, 224, {color:'#fff3c4'});
    if(L.d<1) text(`${Math.round(L.d*100)}%`, 94, 210, {align:'right', color:'#e8805e'});
  }
  function gfMeterBar(){
    const M=gf.meter, X0=44, X1=204, W=X1-X0, y=190;
    gfBox(34,y-6,184,22,'rgba(8,10,8,.85)');
    // power gradient, super-shot zone at the far left, the accuracy line at the right
    for(let x=0;x<W;x++){ const u=1-x/W; ctx.fillStyle=`rgb(${Math.round(60+195*u)},${Math.round(200-120*u)},40)`; ctx.fillRect(X0+x,y,1,8); }
    ctx.fillStyle='#ffd23a'; ctx.fillRect(X0,y,Math.round(W*0.03),8);
    ctx.fillStyle='#fff'; ctx.fillRect(X1,y-3,1,14); ctx.fillStyle='#000'; ctx.fillRect(X1+1,y,10,8);
    ctx.fillStyle='rgba(255,255,255,.35)'; ctx.fillRect(X1-Math.round(W*0.035),y,Math.round(W*0.07),8);
    if(M){
      if(M.st>=2){ const px=X1-M.power*W; ctx.fillStyle='#ff3a1a'; ctx.fillRect(px-1,y-3,2,14); }
      const mx=X1-M.u*W; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.moveTo(mx,y+9); ctx.lineTo(mx-3,y+14); ctx.lineTo(mx+3,y+14); ctx.fill();
      ctx.fillRect(mx,y-2,1,12);
    }
  }
  // help page: the meter, with a demo marker running a perfect swing (out to max, back to the line)
  function gfMeterHelp(){
    text('THE SWING METER', 128, 18, {size:16, align:'center', color:'#ffd23a'});
    const X0=44, X1=204, W=X1-X0, y=50, T=gameTime%4.2;
    for(let x=0;x<W;x++){ const u=1-x/W; ctx.fillStyle=`rgb(${Math.round(60+195*u)},${Math.round(200-120*u)},40)`; ctx.fillRect(X0+x,y,1,8); }
    ctx.fillStyle='#ffd23a'; ctx.fillRect(X0,y,Math.round(W*0.03),8);
    ctx.fillStyle='rgba(255,255,255,.35)'; ctx.fillRect(X1-Math.round(W*0.035),y,Math.round(W*0.07),8);
    ctx.fillStyle='#fff'; ctx.fillRect(X1,y-3,1,14);
    // demo: 0-0.4 wait, fill to max in 1.5 s, back to the line in 1.4 s, hold
    let u=0, st=1; if(T<0.4) u=0; else if(T<1.9) u=(T-0.4)/1.5; else if(T<3.3){ u=1-(T-1.9)/1.4; st=2; } else { u=0; st=3; }
    if(st>=2){ ctx.fillStyle='#ff3a1a'; ctx.fillRect(X0-1,y-3,2,14); }
    const mx=X1-u*W; ctx.fillStyle='#fff'; ctx.beginPath(); ctx.moveTo(mx,y+9); ctx.lineTo(mx-3,y+14); ctx.lineTo(mx+3,y+14); ctx.fill(); ctx.fillRect(mx,y-2,1,12);
    text('MAX', X0, y-12, {color:'#ffd23a'}); text('LINE', X1+4, y-12, {align:'right', color:'#fff'});
    text(T<0.4?'PRESS A...':T<1.9?'RUNS LEFT: A = POWER':T<3.3?'COMES BACK: A ON THE LINE':'PERFECT!', 128, y+20, {align:'center', color:'#8fd0ff'});
    const L=['1. A STARTS THE METER. THE','   MARKER RUNS LEFT.','2. A AGAIN SETS POWER.','   FARTHER LEFT = HARDER.','3. IT COMES BACK RIGHT: HIT','   A ON THE WHITE LINE.','EARLY = HOOKS LEFT','LATE  = SLICES RIGHT','TIP: SLOW SWING = SLOW METER'];
    L.forEach((l,n)=>text(l, 14, 86+n*14, {color:n>=6?(n===8?'#8fd0ff':'#ffb08a'):(n%2?'#fff':'#eee3c8')}));
  }
  function gfSetupPanel(pl){
    const s=pl.set, x=56, y=92;
    gfBox(x,y,144,88);
    const rows=[['SWING',GF_SPEED[s.speed].name],['SPIN',GF_SPIN[s.spin]],['HEIGHT',GF_TRAJ[s.traj].name]];
    rows.forEach(([k,v],i)=>{
      const yy=y+8+i*18, on=gf.row===i;
      if(on){ ctx.fillStyle='rgba(232,185,35,.25)'; ctx.fillRect(x+2,yy-3,140,14); }
      text(k, x+6, yy, {color:on?'#ffd23a':'#c9c0a8'}); text(`${on?'< ':''}${v}${on?' >':''}`, x+138, yy, {align:'right', color:'#fff'});
    });
    // spin ball with the contact point
    const sb=GF_IMG.spin; if(imgReady(sb)) ctx.drawImage(sb, x+65, y+57, 14, 14);   // below the rows, where it covers no words
    const pos=[[0,0],[0,-4],[0,4],[-4,0],[4,0]][s.spin]; ctx.fillStyle='#ff3a1a'; ctx.fillRect(x+71+pos[0], y+63+pos[1], 2, 2);
    text('CONTACT', x+60, y+60, {align:'right', color:'#c9c0a8'});
    text('A: GO   B: BACK', 128, y+76, {align:'center', color:'#8fd0ff'});
  }
  function gfMiniMap(pl){
    const H=gf.H, mp=H.map; if(!mp) return;
    const cw=H.cx1-H.cx0, sc=Math.min(140/mp.height, 56/cw), w=cw*sc, h=mp.height*sc, x=254-w, y=40;
    ctx.fillStyle='#000'; ctx.fillRect(x-1,y-1,w+2,h+2);
    ctx.drawImage(mp, H.cx0, 0, cw, mp.height, x, y, w, h);
    const P2=(px,py)=>[x+(px-H.cx0)*sc, y+py*sc];
    const [px,py]=P2(H.pin.x,H.pin.y); ctx.fillStyle='#ff7a1a'; ctx.fillRect(px-1,py-3,1,3); ctx.fillRect(px,py-3,2,1);
    const c=gfEffCarry(pl.club,pl.lie), a=gf.aim+gf.off, [bx,by]=P2(pl.x,pl.y), [ex,ey]=P2(pl.x+Math.sin(a)*c, pl.y-Math.cos(a)*c);
    ctx.strokeStyle='rgba(255,240,80,.9)'; ctx.beginPath(); ctx.moveTo(bx,by); ctx.lineTo(ex,ey); ctx.stroke();
    for(const q of gf.pl) if(!q.done){ const [qx,qy]=P2(q.x,q.y); ctx.fillStyle=TAG_COL[q.i]; ctx.fillRect(qx-1,qy-1,3,3); }
  }
  function gfReactInset(){
    const R=gf.react; if(!R || R.t>2.6) return;
    const G=GF_IMG[R.who.hero.id].react, base=R.kind==='yay'?0:R.kind==='sad'?2:4, f=G[base+(Math.floor(R.t*3)%2)];
    gfBox(4,112,56,72,'rgba(8,20,12,.85)',TAG_COL[R.who.i]);
    ctx.save(); ctx.beginPath(); ctx.rect(4,112,56,72); ctx.clip();
    gfFrame(f, 32, 180, 1); ctx.restore();
  }
  function gfMsg(){
    const m=gf.msg; if(!m) return;
    const a=Math.min(1,m.t/0.12, (m.dur-m.t)/0.25), w=Math.max(m.text.length, m.sub.length)*8+20, h=m.sub?34:22;
    ctx.globalAlpha=clamp(a,0,1);
    gfBox(128-w/2, 52, w, h, 'rgba(10,9,7,.88)', m.col);
    text(m.text, 128, 59, {align:'center', color:m.col});
    if(m.sub) text(m.sub, 128, 71, {align:'center', color:'#fff3c4'});
    ctx.globalAlpha=1;
  }
  function gfDrawPutt(pl){
    const H=gf.H, pv=gf.pv; if(!pv) return;
    ctx.drawImage(pv.cv, 0, 0, 256, 240);
    // slope arrows on the green, every 2 yards
    const step=pv.sc>9?1.5:2.5;
    for(let wy=Math.floor((0-pv.oy)/pv.sc/step)*step; wy<(240-pv.oy)/pv.sc; wy+=step)
      for(let wx=Math.floor((0-pv.ox)/pv.sc/step)*step; wx<(256-pv.ox)/pv.sc; wx+=step){
        if(gfTerrain(H,wx,wy)!==8) continue;
        const [sx,sy]=gfSlope(H,wx,wy), m=Math.hypot(sx,sy); if(m<0.01) continue;
        const [x,y]=gfPV(wx,wy), L=2+Math.min(5,m*40), ux=sx/m, uy=sy/m, ph=((gameTime*1.2+wx*0.13+wy*0.07)%1);
        ctx.fillStyle=`rgba(255,255,255,${0.25+0.35*ph})`;
        for(let k=0;k<L;k++) ctx.fillRect(Math.round(x+ux*k),Math.round(y+uy*k),1,1);
        ctx.fillRect(Math.round(x+ux*L-uy),Math.round(y+uy*L+ux),1,1); ctx.fillRect(Math.round(x+ux*L+uy),Math.round(y+uy*L-ux),1,1);
      }
    // cup and flag
    const [cx,cy]=gfPV(H.pin.x,H.pin.y), cr=Math.max(2,GF_CUP*pv.sc*1.6);
    ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(cx,cy,cr+1,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#111'; ctx.beginPath(); ctx.arc(cx,cy,cr,0,Math.PI*2); ctx.fill();
    // (the flag is pulled when putting)
    // aim line
    if(gf.phase==='putt'||gf.phase==='pmeter'){
      const L=Math.min(GF_PUTT[pl.putt].d, gfPinDist(pl)+3);
      ctx.fillStyle='rgba(255,240,80,.9)';
      for(let d=0.6; d<L; d+=0.6){ if(Math.floor(d/0.6+gameTime*6)%3===0) continue; const [x,y]=gfPV(pl.x+Math.sin(gf.aim)*d, pl.y-Math.cos(gf.aim)*d); ctx.fillRect(x-0.5,y-0.5,1.5,1.5); }
    }
    // balls
    const bp=gf.phase==='puttroll'&&gf.shot?gf.shot:pl;
    for(const q of gf.pl){ if(q.done) continue; const b=q===pl?bp:q, [x,y]=gfPV(b.x,b.y), r=Math.max(1.5,0.045*pv.sc*1.4);
      ctx.fillStyle='rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(x+1,y+1,r,0,Math.PI*2); ctx.fill();
      ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill();
      if(q!==pl){ ctx.fillStyle=TAG_COL[q.i]; ctx.fillRect(x-1,y-r-4,2,2); } }
    // putter inset (side view)
    gfBox(4,112,56,72,'rgba(8,20,12,.85)',TAG_COL[pl.i]);
    const fr=GF_IMG[pl.hero.id].putt, idx=gf.phase==='pmeter'?(gf.meter.u<0.15?0:1):gf.phase==='puttroll'?(gf.shot.rolled<0.4?2:3):0;
    ctx.save(); ctx.beginPath(); ctx.rect(4,112,56,72); ctx.clip(); gfFrame(fr[idx], 30, 180, 1); ctx.restore();
    // putt meter
    if(gf.phase==='pmeter'||gf.phase==='putt'){
      const X0=70, W=120, y=196, u=gf.meter?gf.meter.u:0;
      gfBox(X0-6,y-6,W+12,20,'rgba(8,10,8,.85)');
      ctx.fillStyle='#1d3a1d'; ctx.fillRect(X0,y,W,8);
      ctx.fillStyle='#7dff7a'; ctx.fillRect(X0,y,Math.round(W*u),8);
      for(let k=1;k<4;k++){ ctx.fillStyle='rgba(255,255,255,.4)'; ctx.fillRect(X0+W*k/4,y,1,8); }
      text(`${Math.round(GF_PUTT[pl.putt].d*3*(gf.meter?Math.min(1,u):1))} FT`, 128, 206, {align:'center', color:'#fff3c4'});
    }
    if(gf.phase==='putt'){
      text('L/R: AIM', 118, 216, {align:'center', color:'#fff'});
      text('U/D: RANGE', 118, 227, {align:'center', color:'#fff'});
    }
    const g=H.def.slope.grain, ga=gfRad(g);
    gfBox(2,184,60,20); text('GRAIN', 6, 190, {color:'#8fd0ff'});
    ctx.fillStyle='#fff'; const ax=52, ay=194; for(let k=-4;k<=4;k++) ctx.fillRect(Math.round(ax+Math.sin(ga)*k),Math.round(ay-Math.cos(ga)*k),1,1);
    ctx.fillRect(Math.round(ax+Math.sin(ga)*4)-1,Math.round(ay-Math.cos(ga)*4)-1,3,3);
  }
  function gfDrawClose(){
    const C=gf.close, S=gf.shot, H=gf.H; if(!C) return;
    const im=GF_IMG.cup; if(!imgReady(im)) return;
    ctx.drawImage(im, 0, -8, 256, 256);
    const rx=S.x-H.pin.x, ry=S.y-H.pin.y, along=-(rx*C.ux+ry*C.uy), lat=rx*-C.uy+ry*C.ux;
    const Fc=421, z=2.2-along;
    if(gf.phase==='holed'){ const u=Math.min(1,gf.t/0.3); if(u<1){ ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(128, 174+u*3, 4.5*(1-u*0.7), 0, Math.PI*2); ctx.fill(); } text('IN THE HOLE!', 128, 40, {size:16, align:'center', color:'#ffd23a'}); return; }
    if(z<0.55) return;
    const sx=128-lat*Fc/z, sy=107+0.35*Fc/z, r=0.024*Fc/z*1.7;
    const fr=GF_IMG.ballroll[Math.floor(S.rolled*6)%4];
    if(fr && imgReady(fr.img)) ctx.drawImage(fr.img, sx-r, sy-r*2, r*2, r*2);
    else { ctx.fillStyle='#fff'; ctx.beginPath(); ctx.arc(sx,sy-r,r,0,Math.PI*2); ctx.fill(); }
  }
  function gfScorecard(final){
    const im=GF_IMG.card;
    if(imgReady(im)) ctx.drawImage(im, 4, 16, 248, 212); else { ctx.fillStyle='#f1ead8'; ctx.fillRect(4,16,248,212); }
    text('BMP OPEN SCORECARD', 128, 24, {align:'center', color:'#fff', outline:'#1d4a22'});
    const col=(n)=>38+n*19, ink='#1d2a18', half=(h0,y)=>{
      text('NO.', 10, y, {color:'#2c6a2c', outline:false});
      text('PAR', 10, y+12, {color:ink, outline:false});
      gf.pl.forEach((pl,k)=>text(pTagI(k), 10, y+24+k*12, {color:TAG_COL[k], outline:'#1d2a18'}));
      let pars=0; const tot=[0,0];
      for(let n=0;n<9;n++){
        const i=h0+n, x=col(n)+8, def=GF_HOLES[i]; pars+=def.par;
        text(String(i+1), x, y, {align:'center', color:'#2c6a2c', outline:false});
        text(String(def.par), x, y+12, {align:'center', color:ink, outline:false});
        gf.pl.forEach((pl,k)=>{ const v=pl.scores[i]; if(v==null) return; tot[k]+=v; const d=v-def.par;
          if(d<0){ ctx.strokeStyle='#c0281a'; ctx.beginPath(); ctx.arc(x, y+27+k*12, 6, 0, Math.PI*2); ctx.stroke(); }
          if(d>0){ ctx.strokeStyle='#1d4aa0'; ctx.strokeRect(x-6, y+21+k*12, 12, 11); }
          text(String(v), x, y+24+k*12, {align:'center', color:ink, outline:false}); });
      }
      const x=col(9)+12; text(h0?'IN':'OUT', x, y, {align:'center', color:'#2c6a2c', outline:false}); text(String(pars), x, y+12, {align:'center', color:ink, outline:false});
      tot.forEach((v,k)=>text(String(v), x, y+24+k*12, {align:'center', color:ink, outline:false}));
    };
    half(0, 40); half(9, 96);
    ctx.fillStyle='#2c6a2c'; ctx.fillRect(10,150,236,1);
    gf.pl.forEach((pl,k)=>{ const t=gfTotal(pl), tp=t-gfParThru(pl);
      text(`${pTagI(k)} ${pl.hero.name}`, 12, 156+k*13, {color:TAG_COL[k], outline:'#1d2a18'});
      text(`${t}  (${gfToPar(tp)})`, 244, 156+k*13, {align:'right', color:ink, outline:false}); });
    if(!final) text('A OR B TO CLOSE', 128, 212, {align:'center', color:'#2c6a2c', outline:false});
  }
  function gfDrawBoard(){
    ctx.fillStyle='#0d2414'; ctx.fillRect(0,0,256,240);
    text('BMP OPEN', 128, 14, {size:16, align:'center', color:'#ffd23a'});
    text('LOWEST ROUNDS (18 HOLES)', 128, 36, {align:'center', color:'#8fd0ff'});
    const b=gfBoard().slice(0,12), saved=gf.saved||[];
    b.forEach((r,k)=>{
      const y=54+k*13, me=saved.some(s=>s.date===r.date && s.name===r.name && s.total===r.total), col=me&&Math.floor(gameTime*4)%2?'#fff':me?'#ffd23a':'#eee3c8';
      text(`${k+1}.`, 24, y, {align:'right', color:col}); text(r.name, 30, y, {color:col});
      text(r.hero==='tiger'?'TIGER':'HAPPY', 176, y, {align:'right', color:'#8a9a7a'});
      text(`${r.total} ${gfToPar(r.total-72)}`, 240, y, {align:'right', color:col});
    });
    if(Math.floor(gameTime*2.5)%2===0) text('PRESS A', 128, 222, {align:'center', color:'#fff3c4'});
  }
  function drawGolf(){
    const sxs=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0, sys=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0;
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,sxs*RENDER_SCALE,sys*RENDER_SCALE);
    ctx.fillStyle='#000'; ctx.fillRect(0,0,256,240);
    const ph=gf.phase, pl=gf.pl[gf.turn], blink=Math.floor(gameTime*2.5)%2===0;
    if(ph==='intro'){
      const t=GF_IMG.title;
      if(gf.page===0){
        if(imgReady(t)) ctx.drawImage(t, 0, -8, 256, 256);
        text('BMP OPEN', 128, 14, {size:24, align:'center', color:'#ffd23a', outline:'#1d2a18'});
        text(`${P[0].hero.name}  VS  ${P[1].hero.name}`, 128, 44, {align:'center', color:'#fff'});
        text('18 HOLES  STROKE PLAY', 128, 56, {align:'center', color:'#fff3c4'});
      } else {
        ctx.fillStyle='#0d2414'; ctx.fillRect(0,0,256,240);
        if(gf.page===2){ gfMeterHelp(); }
        else {
          const page=gf.page===1
            ? ['HOW TO SWING', ['LEFT/RIGHT = AIM','A = SHOT SETUP','  SWING SPEED, SPIN, HEIGHT','A = START THE ARROW','A = LOCK AIM + START METER','  (NEXT PAGE: THE METER)','','DRIVER + MAX + DEAD ON','  = SUPER SHOT!']]
            : ['ON THE GREEN', ['LEFT/RIGHT = AIM THE PUTT','UP/DOWN = SOFT/MEDIUM/FIRM','A = START, A = POWER','ARROWS SHOW THE SLOPE','','SELECT = SCORECARD','START = PAUSE','FARTHEST FROM THE HOLE','  PLAYS NEXT. 10 MAX A HOLE.']];
          text(page[0], 128, 22, {size:16, align:'center', color:'#ffd23a'});
          page[1].forEach((l,n)=>text(l, 18, 52+n*17, {color:n%2?'#fff':'#eee3c8'}));
        }
        text(`${gf.page}/3`, 248, 222, {align:'right', color:'#8a7a5a'});
      }
      if(gf.t>0.6 && blink) text('PRESS A', 128, 222, {align:'center', color:'#fff3c4'});
      return;
    }
    if(ph==='board'){ gfDrawBoard(); return; }
    if(ph==='over'){ ctx.fillStyle='#0d2414'; ctx.fillRect(0,0,256,240); return; }
    if(ph==='holeintro'){
      const H=gf.H, mp=H.map, def=H.def;
      ctx.fillStyle='#0d2414'; ctx.fillRect(0,0,256,240);
      if(mp){ const cw=H.cx1-H.cx0, sc=Math.min(224/mp.height, 130/cw), w=cw*sc, h=mp.height*sc, x0=252-w, y0=8+(224-h)/2;
        ctx.fillStyle='#000'; ctx.fillRect(x0-1,y0-1,w+2,h+2);
        ctx.drawImage(mp, H.cx0, 0, cw, mp.height, x0, y0, w, h);
        const px=x0+(H.pin.x-H.cx0)*sc, py=y0+H.pin.y*sc; ctx.fillStyle='#ff7a1a'; ctx.fillRect(px, py-5, 1, 5); ctx.fillRect(px+1, py-5, 3, 2);
        const tx=x0+(H.tee.x-H.cx0)*sc, ty=y0+H.tee.y*sc; ctx.fillStyle='#fff'; ctx.fillRect(tx-1,ty-1,2,2); }
      text(`HOLE ${def.n}`, 10, 30, {size:16, color:'#ffd23a'});
      text(`PAR ${def.par}`, 10, 56, {color:'#fff'});
      text(`${def.yards} YARDS`, 10, 70, {color:'#fff'});
      def.name.split(' ').forEach((w,k)=>text(w, 10, 90+k*12, {color:'#8fd0ff'}));
      text(`WIND ${gf.wind.mph} MPH`, 10, 140, {color:'#fff3c4'});
      const first=gfOrder(); if(first) text(`${pTagI(first.i)} ${first.hero.name}`, 10, 164, {color:TAG_COL[first.i]}), text('ON THE TEE', 10, 176, {color:'#fff3c4'});
      gf.pl.forEach((q,k)=>{ const tp=gfTotal(q)-gfParThru(q); text(`${pTagI(k)} ${gfToPar(tp)}`, 10, 200+k*12, {color:TAG_COL[k]}); });
      return;
    }
    if(ph==='holeend'||ph==='final'){
      gfScorecard(true);
      if(ph==='final'){
        const w=gf.winner;
        gfBox(20,188,216,38,'rgba(10,9,7,.92)','#ffd23a');
        text(w?`${pTagI(w.i)} ${w.hero.name} WINS!`:'ALL SQUARE!', 128, 194, {align:'center', color:w?TAG_COL[w.i]:'#fff'});
        if(gf.t>1.2 && blink) text('PRESS A TO SAVE SCORES', 128, 210, {align:'center', color:'#fff3c4'});
      } else {
        const def=gf.H.def;
        gfBox(20,186,216,40,'rgba(10,9,7,.92)','#ffd23a');
        gf.pl.forEach((q,k)=>text(`${pTagI(k)} ${q.pickedUp?'PICKED UP 10':gfScoreName(q.scores[gf.hole],def.par)}`, 128, 192+k*12, {align:'center', color:TAG_COL[k]}));
        if(gf.t>1 && blink) text(gf.hole<17?'A: NEXT HOLE':'A: FINAL SCORES', 128, 216, {align:'center', color:'#fff3c4'});
      }
      return;
    }
    if(['putt','pmeter','puttroll'].includes(ph) || (['holed','rest'].includes(ph) && gf.shot && gf.shot.putt)){
      gfDrawPutt(pl);
      if(gf.close) gfDrawClose();
      gfHud(pl); gfClubBox(pl);
      gfMsg();
      if(gf.card) gfScorecard(false);
      return;
    }
    // full-shot view
    gfSky(gf.cam.yaw);
    gfRender3D();
    gfDrawWorld();
    if(['aim','setup','sweep','meter'].includes(ph)) gfAimGuide(pl);
    gfDrawGolfer(pl);
    gfDrawBall3D();
    gfHud(pl);
    if(['aim','setup','sweep','meter'].includes(ph)){ gfLieBox(pl); gfClubBox(pl); gfMiniMap(pl); }
    if(ph==='aim'){ text('LEFT/RIGHT AIM   A: SETUP', 128, 194, {align:'center', color:'rgba(255,255,255,.85)'}); }
    if(ph==='setup') gfSetupPanel(pl);
    if(ph==='sweep'||ph==='meter') gfMeterBar();
    if(ph==='sweep' && blink) text('A: LOCK AIM', 128, 176, {align:'center', color:'#fff'});
    gfReactInset();
    gfMsg();
    if(gf.fade>0){ ctx.fillStyle=`rgba(0,0,0,${clamp(gf.fade/0.35,0,1)})`; ctx.fillRect(0,0,256,240); }
    if(gf.card) gfScorecard(false);
  }
