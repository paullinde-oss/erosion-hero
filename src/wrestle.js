  // =====================================================================
  //  BMP WRESTLE FEST: a secret 90s-arcade wrestling match. Pick Hogan and Brett in Stakes Only.
  //  B = punch (running: running punch that knocks down), A = heavy strike, hold away = block,
  //  double-tap left/right = run (bounce off the ropes), A next to a downed opponent = pin (3 count).
  //  Art so far: idle, walk, punch. Placeholders: heavy strike (punch frames), down/pin (rotated idle).
  // =====================================================================
  const WR=(typeof WRESTLE_SRC!=='undefined')?WRESTLE_SRC:null;
  const WR_IMG={};
  function wrArt(){   // images are made the first time a match starts, not at page load
    if(WR_IMG.ready) return WR_IMG;
    for(const who of ['hogan','brett']){ WR_IMG[who]={}; for(const k in WR[who]) WR_IMG[who][k]=WR[who][k].map(f=>({img:mkImg(f.src), w:f.w, h:f.h, ax:f.ax})); }
    WR_IMG.arena=mkImg(WR.arena); WR_IMG.logo={img:mkImg(WR.logo.src), w:WR.logo.w, h:WR.logo.h};
    WR_IMG.ready=true; return WR_IMG;
  }
  let wrestle=false, wr=null;
  const isWrestlePair=()=>!!WR && P.length===2 && [P[0].hero.id,P[1].hero.id].sort().join()==='brett,hogan';
  // ring floor (logical px; the arena is drawn 256x192 below a 48px HUD)
  const WR_TOP=48, WR_Z0=137, WR_Z1=190, WR_WALK=44, WR_DEPTH=28, WR_RUN=100;
  const wrBounds=z=>{ const t=(z-132)/(193.5-132); return [40-27*t+12, 216+27*t-12]; };
  const WR_ROPES=[[480,497],[533,549],[584,600]];   // front ropes, rows in the 1152x864 original
  function startWrestle(){
    wrArt(); startSound(); duel=true; coop=true; wrestle=true;
    basins=[]; obstacles=[]; stakes=[]; particles=[]; popups=[]; banner=null; duelWin=null;
    const mk=(p,k)=>({p, who:p.hero.id, x:k?168:88, z:166, y:0, vy:0, face:k?-1:1, st:'idle', t:0, hp:100,
      run:0, kb:0, combo:0, comboT:0, downT:0, esc:0, prev:{}, tap:{left:-9,right:-9}, didHit:false, flash:0, block:0});
    wr={phase:'intro', t:0, w:[mk(P[0],0), mk(P[1],1)], pin:null, winner:null, winT:0, count:0};
    P.forEach(p=>{ p.lives=1; p.inv=0; p.out=false; });
    score=0; lives=0;
    hideAll(); state='PLAYING';
    Snd.play('road');
  }
  const bell=()=>{ [0,180,360].forEach(d=>setTimeout(()=>{ Snd.tone(1568,0.35,{gain:0.06,type:'triangle'}); Snd.tone(2093,0.25,{gain:0.03}); },d)); };
  const thud=()=>{ Snd.noise(0.18,{gain:0.2,freq:400}); Snd.tone(90,0.2,{type:'triangle',slide:50,gain:0.12}); };
  const smack=()=>{ Snd.noise(0.07,{gain:0.14,freq:2200}); Snd.tone(220,0.06,{type:'square',slide:120,gain:0.04}); };
  function wrInput(o){
    const h=o.p.raw||{}, e={};
    for(const b of ['up','down','left','right','wa','wb']){ e[b]=!!h[b]&&!o.prev[b]; o.prev[b]=!!h[b]; }
    return {h, e};
  }
  const canAct=o=>o.st==='idle'||o.st==='walk'||o.st==='run';
  function wrHit(att, o, dmg, push, knock){
    if(o.st==='down'||o.st==='fall'||o.st==='pinned'||o.st==='getup') return false;
    const fromFront=Math.sign(att.x-o.x)===o.face;
    if(o.block>0 && fromFront && !knock){   // blocked: chip damage, small push back
      o.hp=Math.max(1,o.hp-1); o.kb=att.face*push*0.5; o.flash=0.08;
      burst((o.x+att.x)/2, o.z-38, 6, ['#fff','#cfe6f2'], 40, 0.25);
      Snd.tone(1400,0.04,{gain:0.04}); return true;
    }
    o.hp=Math.max(0,o.hp-dmg); o.kb=att.face*push; o.flash=0.12; o.combo++; o.comboT=1.1;
    burst(o.x-att.face*4, o.z-40, 10, ['#fff','#ffd23a','#ff6a3a'], 70, 0.35);
    smack(); shake(knock?3:1.5, knock?0.25:0.12);
    if(knock || o.combo>=4 || o.hp<=0){ o.st='fall'; o.t=0; o.combo=0; o.face=-att.face; o.kb=att.face*push*1.4; }
    else { o.st='hit'; o.t=0; o.face=-att.face; }
    return true;
  }
  function updateWrestle(dt){
    wr.t+=dt;
    const [A,B]=wr.w;
    if(wr.phase==='intro'){
      for(const o of wr.w) wrInput(o);
      if(wr.t>3 || (wr.t>0.9 && wr.w.some(o=>o.prev.wa||o.prev.wb))){ wr.phase='fight'; wr.t=0; showBanner('FIGHT!','good',1); bell(); }
      return;
    }
    if(wr.phase==='end'){
      wr.winT-=dt; for(const o of wr.w){ o.t+=dt; if(o.st==='fall'&&o.t>0.4){ o.st='down'; o.t=0; o.downT=99; } }
      if(wr.winT<=0){ wrestleFinish(); }
      return;
    }
    for(const o of wr.w){
      const opp=o===A?B:A, {h,e}=wrInput(o);
      o.t+=dt; if(o.flash>0) o.flash-=dt; if(o.comboT>0){ o.comboT-=dt; if(o.comboT<=0) o.combo=0; }
      if(o.kb){ o.x+=o.kb*dt*6; o.kb*=Math.pow(0.02,dt); if(Math.abs(o.kb)<0.5) o.kb=0; }
      const dx=(h.right?1:0)-(h.left?1:0), dz=(h.down?1:0)-(h.up?1:0);
      for(const d of ['left','right']) if(e[d]){   // double tap = run
        if(canAct(o) && o.t>=0 && gameTime-o.tap[d]<0.28){ o.st='run'; o.t=0; o.run=d==='right'?1:-1; o.face=o.run; }
        o.tap[d]=gameTime;
      }
      o.block=0;
      switch(o.st){
        case 'idle': case 'walk': {
          o.face=opp.x>=o.x?1:-1;
          o.block=(dx && dx===-o.face)?1:0;
          o.x+=dx*WR_WALK*dt*(o.block?0.6:1); o.z+=dz*WR_DEPTH*dt;
          const mv=dx||dz; if(mv&&o.st==='idle'){ o.st='walk'; } else if(!mv&&o.st==='walk'){ o.st='idle'; }
          if(e.wb){ o.st='punch'; o.t=0; o.didHit=false; }
          else if(e.wa){
            const nearDown=(opp.st==='down') && Math.abs(opp.x-o.x)<30 && Math.abs(opp.z-o.z)<12;
            if(nearDown) wrPin(o,opp); else { o.st='heavy'; o.t=0; o.didHit=false; }
          }
          break;
        }
        case 'run': {
          o.x+=o.run*WR_RUN*dt; o.z+=dz*WR_DEPTH*0.6*dt;
          const [x0,x1]=wrBounds(o.z);
          if((o.run>0&&o.x>=x1)||(o.run<0&&o.x<=x0)){ o.run*=-1; o.face=o.run; Snd.tone(150,0.18,{type:'triangle',slide:260,gain:0.08}); }   // off the ropes
          if((dx && dx===-o.run && o.t>0.15) || o.t>2.6){ o.st='idle'; o.t=0; }
          else if(e.wb||e.wa){ o.st='runhit'; o.t=0; o.didHit=false; }
          else if(!o.didHit && Math.abs(opp.x-o.x)<14 && Math.abs(opp.z-o.z)<8 && canAct(opp)){ o.st='idle'; o.t=0; o.kb=-o.run*4; }   // bump
          break;
        }
        case 'punch':
          if(!o.didHit && o.t>0.08){ o.didHit=true; if(reach(o,opp,34)) wrHit(o,opp,5,2.5,false); }
          if(o.t>0.3){ o.st='idle'; o.t=0; }
          break;
        case 'heavy':   // (kick art to come)
          if(o.t<0.2) o.x+=o.face*10*dt;
          if(!o.didHit && o.t>0.2){ o.didHit=true; if(reach(o,opp,38)) wrHit(o,opp,9,8,false); }
          if(o.t>0.5){ o.st='idle'; o.t=0; }
          break;
        case 'runhit':
          o.x+=o.run*WR_RUN*0.7*dt*Math.max(0,1-o.t*3);
          if(!o.didHit && o.t>0.05 && o.t<0.25 && reach(o,opp,32)){ o.didHit=true; wrHit(o,opp,11,10,true); }
          if(o.t>0.4){ o.st='idle'; o.t=0; }
          break;
        case 'hit': if(o.t>0.32){ o.st='idle'; o.t=0; } break;
        case 'fall': if(o.t>0.4){ o.st='down'; o.t=0; o.downT=1.5+(100-o.hp)/80; thud(); shake(2,0.2); } break;
        case 'down':
          if(o.hp<=0){ o.downT=99; }
          else if(e.wa||e.wb||dx||dz) o.downT-=0.08;   // mash to get up sooner
          if(o.t>o.downT){ o.st='getup'; o.t=0; }
          break;
        case 'getup': if(o.t>0.35){ o.st='idle'; o.t=0; } break;
        case 'pin': break;
        case 'pinned': if(e.wa||e.wb) o.esc++; break;
      }
      const [x0,x1]=wrBounds(o.z); o.z=clamp(o.z,WR_Z0,WR_Z1); o.x=clamp(o.x,x0,x1);
    }
    // keep them from standing inside each other
    if(canAct(A)&&canAct(B)&&Math.abs(A.z-B.z)<12){ const d=B.x-A.x, m=22; if(Math.abs(d)<m){ const s=(m-Math.abs(d))/2*(d>=0?1:-1); A.x-=s; B.x+=s; } }
    if(wr.pin) updatePin(dt);
  }
  const reach=(o,opp,r)=>{ const d=(opp.x-o.x)*o.face; return d>-2 && d<r && Math.abs(opp.z-o.z)<11; };
  function wrPin(o,opp){
    o.st='pin'; o.t=0; opp.st='pinned'; opp.t=0; opp.esc=0;
    o.x=opp.x+opp.face*4; o.z=opp.z;
    const need=opp.hp<=0?999:Math.max(2,Math.round(3+30*Math.pow(1-opp.hp/100,2)));
    wr.pin={by:o, on:opp, t:0, n:0, need};
  }
  function updatePin(dt){
    const pn=wr.pin; pn.t+=dt;
    const n=Math.min(3,Math.floor(pn.t/0.9)+(pn.t>=0.35?1:0));
    if(n>pn.n){ pn.n=n; if(n<3) sfx.count(); }
    if(pn.on.esc>=pn.need && pn.n<3){   // kick out!
      showBanner('KICK OUT!','info',0.9); thud();
      pn.on.st='getup'; pn.on.t=0; pn.by.st='idle'; pn.by.t=0; pn.by.kb=-pn.by.face*0; pn.by.x+=pn.on.face*10; wr.pin=null; return;
    }
    if(pn.t>=0.35+0.9*2+0.3){   // 1... 2... 3!
      bell(); wr.phase='end'; wr.winner=pn.by; wr.winT=3.2; wr.pin=null;
      pn.by.st='idle'; pn.by.t=0; pn.on.st='down'; pn.on.downT=99;
      duelWin=pn.by.p; showBanner(`${pn.by.p.hero.name}\nWINS!`,'good',3); Snd.play('win');
    }
  }
  function wrestleFinish(){
    const w=wr.winner.p; HERO=w.hero; showEnding(); $('endSub').textContent=`${w.i+1}P ${w.hero.name} WINS!`;
  }
  // ---------- drawing ----------
  function wrFrame(o){
    const art=WR_IMG[o.who], t=o.t;
    switch(o.st){
      case 'walk': return art.walk[Math.floor(gameTime*7)%4];
      case 'run': return art.walk[Math.floor(gameTime*13)%4];
      case 'punch': return art.punch[t<0.07||t>0.22?0:1];
      case 'heavy': return art.punch[t<0.18||t>0.38?0:1];
      case 'runhit': return art.punch[t<0.04?0:1];
      default: return art.idle[Math.floor(gameTime*2.2)%2];
    }
  }
  function drawWrestler(o){
    const f=wrFrame(o); if(!imgReady(f.img)) return;
    const x=Math.round(o.x), z=Math.round(o.z);
    // shadow
    ctx.fillStyle='rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, z, 13, 3, 0, 0, Math.PI*2); ctx.fill();
    ctx.save(); ctx.translate(x, z);
    let lie=0, dy=0;
    if(o.st==='fall') lie=Math.min(1,o.t/0.4);
    else if(o.st==='down'||o.st==='pinned') lie=1;
    else if(o.st==='getup') lie=Math.max(0,1-o.t/0.35);
    if(lie){ ctx.translate(o.face*f.h*0.5*lie, -f.w*0.42*lie); ctx.rotate(-o.face*lie*Math.PI/2); }   // lie flat, centered on the spot he fell
    if(o.st==='pin'){ ctx.scale(1,0.72); }
    if(o.st==='hit') ctx.rotate(-o.face*0.12);
    if(o.face<0) ctx.scale(-1,1);
    if(o.st==='idle'||o.st==='walk'){ if(o.block){ ctx.filter='brightness(0.8)'; } }
    ctx.drawImage(f.img, -f.ax, -f.h+dy, f.w, f.h);
    if(o.flash>0){ ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.6; ctx.drawImage(f.img, -f.ax, -f.h+dy, f.w, f.h); }
    ctx.restore(); ctx.filter='none';
  }
  function drawWrestle(){
    const sx=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0, sy=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0;
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,sx*RENDER_SCALE,sy*RENDER_SCALE);
    const ar=WR_IMG.arena;
    if(imgReady(ar)) ctx.drawImage(ar, 0, WR_TOP, 256, 192);
    const ws=[...wr.w].sort((a,b)=>a.z-b.z);
    for(const o of ws) drawWrestler(o);
    // front ropes over the wrestlers
    if(imgReady(ar)){ const k=1024/1152; for(const [y0,y1] of WR_ROPES) ctx.drawImage(ar, 60*k, y0*k, 1035*k, (y1-y0)*k, 60/4.5, WR_TOP+y0/4.5, 1035/4.5, (y1-y0)/4.5); }
    drawFX();
    if(wr.pin){ const n=wr.pin.n; if(n) text(String(n), 128, 100, {size:24, align:'center', color:'#fff3c4'}); }
    // HUD
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,0,0);
    ctx.fillStyle='#0d0b08'; ctx.fillRect(0,0,256,WR_TOP);
    ctx.fillStyle='#2a2118'; ctx.fillRect(0,WR_TOP-2,256,2);
    wr.w.forEach((o,k)=>{
      const right=k===1, fx=right?222:6;
      const face=o.p.hero._wrFace||(o.p.hero._wrFace=mkImg(o.p.hero.face));
      ctx.fillStyle=TAG_COL[k]; ctx.fillRect(fx-1,7,30,30); ctx.fillStyle='#1d2f8a'; ctx.fillRect(fx,8,28,28);
      if(imgReady(face)) ctx.drawImage(face, fx, 8, 28, 28);
      text(`${k+1}P ${o.p.hero.name}`, right?216:40, 9, {align:right?'right':'left', color:TAG_COL[k]});
      const bx=right?140:40, bw=76, fill=Math.round(bw*o.hp/100);
      ctx.fillStyle='#000'; ctx.fillRect(bx-1,22,bw+2,10); ctx.fillStyle='#5a1208'; ctx.fillRect(bx,23,bw,8);
      ctx.fillStyle=o.hp>30?'#ffd23a':(Math.floor(gameTime*6)%2?'#ff3a1a':'#ffd23a');
      ctx.fillRect(right?bx+bw-fill:bx, 23, fill, 8);
      ctx.fillStyle='rgba(255,255,255,.35)'; ctx.fillRect(right?bx+bw-fill:bx, 23, fill, 2);
    });
    text('VS', 128, 22, {align:'center', color:'#fff3c4'});
    // intro card
    if(wr.phase==='intro'){
      ctx.fillStyle='rgba(9,8,6,.72)'; ctx.fillRect(0,WR_TOP,256,192);
      const lg=WR_IMG.logo, s=Math.min(1,wr.t/0.35);
      if(imgReady(lg.img)){ const w=lg.w*(0.6+0.4*s), h=lg.h*(0.6+0.4*s); ctx.globalAlpha=s; ctx.drawImage(lg.img, 128-w/2, 64, w, h); ctx.globalAlpha=1; }
      if(wr.t>0.6){
        text(`${P[0].hero.name}`, 70, 186, {align:'center', color:TAG_COL[0]});
        text('VS', 128, 186, {align:'center', color:'#fff3c4'});
        text(`${P[1].hero.name}`, 186, 186, {align:'center', color:TAG_COL[1]});
      }
      if(wr.t>1){ text('B PUNCH  A STRIKE  BACK = BLOCK', 128, 206, {align:'center', color:'#e8b923'}); text('A BY A DOWNED WRESTLER = PIN', 128, 218, {align:'center', color:'#e8b923'}); }
    }
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,0,HUD_H*RENDER_SCALE);
    drawBanner();
  }
