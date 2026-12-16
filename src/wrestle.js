  // =====================================================================
  //  BMP WRESTLE FEST: a secret 90s-arcade wrestling match. Pick Hogan and Brett in Stakes Only.
  //  B = punch, A = kick (up close: grapple), A+B = jump (B/A in the air = jump kick), hold away = block,
  //  double-tap left/right = run (B clothesline, A dropkick, bounce off the ropes).
  //  Grapple: mash A/B. Let go = body slam, hold toward = suplex, hold up/down = signature move.
  //  Big moves need more mashing; out-mash the attacker to block or counter.
  //  A in a front corner = climb the turnbuckle; A/B up top = dive (elbow drop on a downed opponent).
  //  Hold down at the front ropes = roll out of the ring; hold up outside = roll back in.
  //  A next to a downed opponent (both in the ring) = pin. The referee counts 1-2-3.
  // =====================================================================
  const WR=(typeof WRESTLE_SRC!=='undefined')?WRESTLE_SRC:null;
  const WR_IMG={};
  function wrArt(){   // images are made the first time a match starts, not at page load
    if(WR_IMG.ready) return WR_IMG;
    for(const who of ['hogan','brett','ref']){ WR_IMG[who]={}; for(const k in WR[who]) WR_IMG[who][k]=WR[who][k].map(f=>({img:mkImg(f.src), w:f.w, h:f.h, ox:f.ox, oy:f.oy})); }
    WR_IMG.arena=mkImg(WR.arena);
    WR_IMG.ropes={}; for(const k in WR.ropes){ const r=WR.ropes[k]; WR_IMG.ropes[k]={img:mkImg(r.src), x:r.x, y:r.y, w:r.w, h:r.h}; }
    WR_IMG.logo={img:mkImg(WR.logo.src), w:WR.logo.w, h:WR.logo.h};
    WR_IMG.ready=true; return WR_IMG;
  }
  let wrestle=false, wr=null;
  const isWrestlePair=()=>!!WR && P.length===2 && [P[0].hero.id,P[1].hero.id].sort().join()==='brett,hogan';
  // Geometry (logical px). The 1152x864 arena is drawn at 256x192 below a 48px HUD (1 logical px = 4.5 art px).
  // Ring mat: back edge y=362, front edge y=655; left edge x 170 -> 48, right edge x 985 -> 1105 (art px).
  const WR_TOP=48, WR_Z0=146, WR_Z1=190, WR_OUT0=226, WR_OUT1=236, WR_WALK=46, WR_DEPTH=30, WR_RUN=104;
  const wrBounds=z=>{ const t=(z-128.4)/65.2; return [37.8-27.1*t+12, 218.9+26.7*t-12]; };
  const WR_PERCH=[{x:29.5, side:-1}, {x:226.5, side:1}];   // front corners, feet on the middle turnbuckle
  const WR_PERCH_Z=189, WR_PERCH_Y=WR_PERCH_Z-(WR_TOP+530/4.5);
  const SIG={hogan:{name:'BIG LEG DROP!', kind:'legdrop'}, brett:{name:'PINK LEG LOCK!', kind:'leglock'}};
  function startWrestle(){
    wrArt(); startSound(); duel=true; coop=true; wrestle=true;
    basins=[]; obstacles=[]; stakes=[]; particles=[]; popups=[]; banner=null; duelWin=null;
    const mk=(p,k)=>({p, who:p.hero.id, x:k?168:88, z:168, y:0, face:k?-1:1, st:'idle', t:0, hp:100, out:false,
      run:0, kb:0, combo:0, comboT:0, downT:0, esc:0, prev:{}, tap:{left:-9,right:-9}, didHit:false, flash:0, block:0, edge:0, fr:null, jk:false});
    wr={phase:'intro', t:0, w:[mk(P[0],0), mk(P[1],1)], pin:null, move:null, winner:null, winT:0, outT:0, outNag:0,
      ref:{x:128, z:152, face:1, t:0, fr:'idle', side:1, at:false}};
    P.forEach(p=>{ p.lives=1; p.inv=0; p.out=false; });
    score=0; lives=0;
    hideAll(); state='PLAYING';
    Snd.play('road');
  }
  const wrBan=(t,k,d)=>{ showBanner(t,k,d); banner.y=0.86; };   // callouts sit on the apron, clear of the action
  const wrBell=()=>{ [0,180,360].forEach(d=>setTimeout(()=>{ Snd.tone(1568,0.35,{gain:0.06,type:'triangle'}); Snd.tone(2093,0.25,{gain:0.03}); },d)); };
  const wrThud=(big)=>{ Snd.noise(big?0.3:0.18,{gain:big?0.3:0.2,freq:big?260:400}); Snd.tone(90,0.2,{type:'triangle',slide:50,gain:0.12}); };
  const wrSmack=()=>{ Snd.noise(0.07,{gain:0.14,freq:2200}); Snd.tone(220,0.06,{type:'square',slide:120,gain:0.04}); };
  function wrInput(o){
    const h=o.p.raw||{}, e={};
    for(const b of ['up','down','left','right','wa','wb']){ e[b]=!!h[b]&&!o.prev[b]; o.prev[b]=!!h[b]; }
    return {h, e};
  }
  const wrCanAct=o=>o.st==='idle'||o.st==='walk'||o.st==='run';
  const wrStanding=o=>['idle','walk','run','punch','kick','hit','taunt'].includes(o.st);
  function wrClamp(o){
    if(o.out){ o.z=clamp(o.z,WR_OUT0,WR_OUT1); o.x=clamp(o.x,10,246); }
    else { o.z=clamp(o.z,WR_Z0,WR_Z1); const [a,b]=wrBounds(o.z); o.x=clamp(o.x,a,b); }
  }
  const wrReach=(o,opp,r)=>{ const d=(opp.x-o.x)*o.face; return o.out===opp.out && d>-2 && d<r && Math.abs(opp.z-o.z)<11; };
  const wrSetSt=(o,st)=>{ o.st=st; o.t=0; o.didHit=false; };
  function wrKnockDown(o, face, push){
    o.fy0=o.y; wrSetSt(o,'fall'); o.combo=0; o.face=face; o.kb=push;
  }
  function wrHit(att, o, dmg, push, knock){
    if(['down','fall','pinned','getup','move','roll','leap','pin','victory'].includes(o.st)) return false;
    const fromFront=Math.sign(att.x-o.x)===o.face;
    if(o.block>0 && fromFront && !knock){   // blocked: chip damage, small push back
      o.hp=Math.max(1,o.hp-1); o.kb=att.face*push*0.5; o.flash=0.08;
      burst((o.x+att.x)/2, o.z-52, 6, ['#fff','#cfe6f2'], 40, 0.25);
      Snd.tone(1400,0.04,{gain:0.04}); return true;
    }
    o.hp=Math.max(0,o.hp-dmg); o.kb=att.face*push; o.flash=0.12; o.combo++; o.comboT=1.1;
    burst(o.x-att.face*6, o.z-o.y-56, 10, ['#fff','#ffd23a','#ff6a3a'], 70, 0.35);
    wrSmack(); shake(knock?3:1.5, knock?0.25:0.12);
    const air=o.y>3||o.st==='perch'||o.st==='climb';
    if(knock || air || o.combo>=4 || o.hp<=0) wrKnockDown(o, -att.face, att.face*push*1.4);
    else { wrSetSt(o,'hit'); o.face=-att.face; }
    return true;
  }
  function updateWrestle(dt){
    wr.t+=dt;
    const [A,B]=wr.w;
    if(wr.phase==='intro'){
      for(const o of wr.w) wrInput(o);
      if(wr.t>3.2 || (wr.t>0.9 && wr.w.some(o=>o.prev.wa||o.prev.wb))){ wr.phase='fight'; wr.t=0; showBanner('FIGHT!','good',1); wrBell(); }
      return;
    }
    if(wr.phase==='end'){
      wr.winT-=dt;
      for(const o of wr.w){ o.t+=dt; if(o.st==='fall'){ o.y=Math.max(0,(o.fy0||0)*(1-o.t/0.45)); if(o.t>0.45){ wrSetSt(o,'down'); o.y=0; o.downT=99; } } }
      wrUpdateRef(dt);
      if(wr.winT<=0){ wrestleFinish(); }
      return;
    }
    if(wr.move) wrUpdateMove(dt);
    for(const o of wr.w){
      const opp=o===A?B:A, {h,e}=wrInput(o);
      o.t+=dt; if(o.flash>0) o.flash-=dt; if(o.comboT>0){ o.comboT-=dt; if(o.comboT<=0) o.combo=0; }
      if(o.st==='move'){ if(o===wr.move?.on && (e.wa||e.wb)) wr.move.mash++; continue; }
      if(o.kb){ o.x+=o.kb*dt*6; o.kb*=Math.pow(0.02,dt); if(Math.abs(o.kb)<0.5) o.kb=0; }
      const dx=(h.right?1:0)-(h.left?1:0), dz=(h.down?1:0)-(h.up?1:0);
      for(const d of ['left','right']) if(e[d]){   // double tap = run
        if(wrCanAct(o) && gameTime-o.tap[d]<0.28){ wrSetSt(o,'run'); o.run=d==='right'?1:-1; o.face=o.run; }
        o.tap[d]=gameTime;
      }
      o.block=0;
      const dist=Math.abs(opp.x-o.x), dzz=Math.abs(opp.z-o.z), same=o.out===opp.out;
      switch(o.st){
        case 'idle': case 'walk': {
          o.face=opp.x>=o.x?1:-1;
          o.block=(dx && dx===-o.face)?1:0;
          o.x+=dx*WR_WALK*dt*(o.block?0.6:1); o.z+=dz*WR_DEPTH*dt;
          const mv=dx||dz; if(mv&&o.st==='idle') o.st='walk'; else if(!mv&&o.st==='walk') o.st='idle';
          // roll out under the bottom rope / back in
          if(!o.out && o.z>=WR_Z1-0.5 && h.down || o.out && o.z<=WR_OUT0+0.5 && h.up) o.edge+=dt; else o.edge=0;
          if(o.edge>0.3){ o.edge=0; wrStartRoll(o); break; }
          const corner=!o.out && o.z>WR_Z1-9 && WR_PERCH.find(c=>Math.abs(o.x-c.x)<15);
          if((e.wa&&h.wb)||(e.wb&&h.wa)){ wrStartJump(o); }
          else if(e.wb){ wrSetSt(o,'punch'); }
          else if(e.wa){
            if(same && !o.out && !opp.out && opp.st==='down' && dist<34 && dzz<12) wrPin(o,opp);
            else if(same && wrStanding(opp) && dist<27 && dzz<10) wrStartLockup(o,opp);
            else if(corner && !(same && dist<44 && dzz<14)) wrStartClimb(o,corner);
            else wrSetSt(o,'kick');
          }
          break;
        }
        case 'run': {
          o.x+=o.run*WR_RUN*dt; o.z+=dz*WR_DEPTH*0.6*dt;
          const [x0,x1]=o.out?[10,246]:wrBounds(o.z);
          if((o.run>0&&o.x>=x1)||(o.run<0&&o.x<=x0)){
            if(o.out){ wrSetSt(o,'idle'); }
            else { o.run*=-1; o.face=o.run; Snd.tone(150,0.18,{type:'triangle',slide:260,gain:0.08}); }   // off the ropes
          }
          if(o.st!=='run') break;
          if((dx && dx===-o.run && o.t>0.15) || o.t>2.6) wrSetSt(o,'idle');
          else if(e.wb) wrSetSt(o,'runhit');
          else if(e.wa) wrSetSt(o,'dropkick');
          else if(same && dist<14 && dzz<8 && wrCanAct(opp)){ wrSetSt(o,'idle'); o.kb=-o.run*4; }   // bump
          break;
        }
        case 'punch':
          if(e.wa && o.t<0.09){ wrStartJump(o); break; }
          if(!o.didHit && o.t>0.08){ o.didHit=true; if(wrReach(o,opp,38)) wrHit(o,opp,4,2.5,false); }
          if(o.t>0.28) wrSetSt(o,'idle');
          break;
        case 'kick':
          if(e.wb && o.t<0.09){ wrStartJump(o); break; }
          if(o.t<0.18) o.x+=o.face*8*dt;
          if(!o.didHit && o.t>0.17){ o.didHit=true; if(wrReach(o,opp,44)) wrHit(o,opp,7,7,false); }
          if(o.t>0.46) wrSetSt(o,'idle');
          break;
        case 'runhit':   // running clothesline
          o.x+=o.run*WR_RUN*0.7*dt*Math.max(0,1-o.t*3);
          if(!o.didHit && o.t>0.05 && o.t<0.25 && wrReach(o,opp,36)){ o.didHit=true; wrHit(o,opp,11,10,true); }
          if(o.t>0.4) wrSetSt(o,'idle');
          break;
        case 'dropkick': {
          const u=Math.min(1,o.t/0.5); o.y=16*Math.sin(Math.PI*u);
          o.x+=o.run*WR_RUN*0.8*dt*(1-u);
          if(!o.didHit && u>0.15 && u<0.8 && wrReach(o,opp,40)){ o.didHit=true; wrHit(o,opp,12,10,true); }
          if(u>=1){ o.y=0; wrSetSt(o,'getup'); o.downT=0.25; }
          break;
        }
        case 'jump': {
          const u=Math.min(1,o.t/0.6); o.y=26*Math.sin(Math.PI*u);
          o.x+=dx*WR_WALK*1.2*dt;
          if(!o.jk && (e.wa||e.wb) && u<0.75){ o.jk=true; o.didHit=false; }
          if(o.jk && !o.didHit && o.y>4 && wrReach(o,opp,40)){ o.didHit=true; wrHit(o,opp,10,8,true); }
          if(u>=1){ o.y=0; o.jk=false; wrSetSt(o,'idle'); }
          break;
        }
        case 'climb': {
          const u=Math.min(1,o.t/0.45), c=o.corner;
          o.x=lerp(o.cx0,c.x,u); o.z=lerp(o.cz0,WR_PERCH_Z,u); o.y=WR_PERCH_Y*u;
          if(u>=1){ wrSetSt(o,'perch'); o.face=-c.side; }
          break;
        }
        case 'perch':
          o.x=o.corner.x; o.z=WR_PERCH_Z; o.y=WR_PERCH_Y; o.face=-o.corner.side;
          if(e.wa||e.wb) wrStartLeap(o,opp);
          else if(h.down||(dx===o.corner.side)||o.t>4){ o.y=0; wrSetSt(o,'idle'); o.x-=o.corner.side*6; }
          break;
        case 'leap': wrUpdateLeap(o,opp); break;
        case 'roll': {
          const u=Math.min(1,o.t/0.55); o.z=lerp(o.rz0,o.rz1,u); o.y=10*Math.sin(Math.PI*u);
          if(u>=1){ o.y=0; o.out=o.rz1>WR_Z1; wrSetSt(o,'idle'); }
          break;
        }
        case 'hit': if(o.t>0.32) wrSetSt(o,'idle'); break;
        case 'fall': {
          const u=Math.min(1,o.t/0.45); o.y=(o.fy0||0)*(1-u)+10*Math.sin(Math.PI*u);
          if(u>=1){ o.y=0; wrSetSt(o,'down'); o.downT=1.4+(100-o.hp)/80; wrThud(); shake(2,0.2); }
          break;
        }
        case 'down':
          if(o.hp<=0){ o.downT=99; }
          else if(e.wa||e.wb||e.left||e.right||e.up||e.down) o.downT-=0.08;   // mash to get up sooner
          if(o.t>o.downT) wrSetSt(o,'getup');
          break;
        case 'getup': if(o.t>(o.downT<0.5?o.downT:0.4)){ o.downT=0; wrSetSt(o,'idle'); } break;
        case 'taunt': if(o.t>0.8) wrSetSt(o,'idle'); break;
        case 'lockup': break;   // driven by wr.lock below
        case 'pin': break;
        case 'pinned': if(e.wa||e.wb) o.esc++; break;
      }
      if(o.st!=='climb' && o.st!=='perch' && o.st!=='leap' && o.st!=='roll') wrClamp(o);
    }
    if(wr.lock) wrUpdateLockup(dt);
    // keep them from standing inside each other
    if(wrCanAct(A)&&wrCanAct(B)&&A.out===B.out&&Math.abs(A.z-B.z)<10){ const d=B.x-A.x, m=24; if(Math.abs(d)<m){ const s=(m-Math.abs(d))/2*(d>=0?1:-1); A.x-=s; B.x+=s; wrClamp(A); wrClamp(B); } }
    if(wr.pin) wrUpdatePin(dt);
    wrUpdateOutside(dt);
    wrUpdateRef(dt);
  }
  // ---------- jump / corners / rolling ----------
  function wrStartJump(o){ wrSetSt(o,'jump'); o.jk=false; Snd.tone(330,0.12,{type:'square',slide:660,gain:0.04}); }
  function wrStartClimb(o,c){ wrSetSt(o,'climb'); o.corner=c; o.cx0=o.x; o.cz0=o.z; o.face=c.side; }
  function wrStartRoll(o){
    wrSetSt(o,'roll'); o.rz0=o.z; o.rz1=o.out?WR_Z1-2:WR_OUT0+4;
    if(o.out){ const [a,b]=wrBounds(WR_Z1); o.x=clamp(o.x,a,b); }
  }
  function wrStartLeap(o,opp){
    const elbow=!opp.out && opp.st==='down';
    wrSetSt(o,'leap'); o.lk=elbow?'elbowdrop':'dive';
    let tx=opp.out?128:opp.x, tz=opp.out?168:opp.z;
    const d=tx-o.x; if(Math.abs(d)>110) tx=o.x+Math.sign(d)*110;
    if(Math.sign(tx-o.x)===o.corner.side) tx=o.x-o.corner.side*30;   // always into the ring
    const [a,b]=wrBounds(tz); o.lx0=o.x; o.lz0=o.z; o.ly0=o.y; o.tx=clamp(tx,a,b); o.tz=clamp(tz,WR_Z0,WR_Z1);
    o.face=o.tx>=o.x?1:-1; Snd.tone(392,0.3,{type:'square',slide:900,gain:0.05});
  }
  function wrUpdateLeap(o,opp){
    const u=Math.min(1,o.t/0.62);
    o.x=lerp(o.lx0,o.tx,u); o.z=lerp(o.lz0,o.tz,u); o.y=o.ly0*(1-u)+30*Math.sin(Math.PI*u);
    if(u<1) return;
    o.y=0;
    const hit=!opp.out && Math.abs(opp.x-o.x)<26 && Math.abs(opp.z-o.z)<13;
    if(hit && o.lk==='elbowdrop' && opp.st==='down'){
      opp.hp=Math.max(0,opp.hp-16); opp.downT=Math.max(opp.downT,opp.t+1.2); opp.flash=0.15;
      burst(opp.x, opp.z-14, 16, ['#fff','#ffd23a','#ff6a3a'], 90, 0.4); wrThud(true); shake(4,0.35);
      wrSetSt(o,'getup'); o.downT=0.45;
    } else if(hit && o.lk==='dive' && !['down','fall','move','pinned','roll'].includes(opp.st)){
      opp.hp=Math.max(0,opp.hp-14); wrKnockDown(opp, -o.face, o.face*8); opp.flash=0.15;
      burst(opp.x, opp.z-50, 16, ['#fff','#ffd23a','#ff6a3a'], 90, 0.4); wrSmack(); wrThud(true); shake(4,0.35);
      wrSetSt(o,'down'); o.downT=0.6;
    } else {   // missed!
      o.hp=Math.max(0,o.hp-8); wrThud(true); shake(3,0.3); wrBan('MISSED!','bad',0.9);
      wrSetSt(o,'down'); o.downT=1.4;
    }
    wrClamp(o);
  }
  // ---------- grapples ----------
  function wrStartLockup(o,opp){
    wrSetSt(o,'lockup'); wrSetSt(opp,'lockup'); o.y=opp.y=0;
    const m=(o.x+opp.x)/2, f=opp.x>=o.x?1:-1;
    o.face=f; opp.face=-f; o.x=m-f*17; opp.x=m+f*17; opp.z=o.z;
    wr.lock={by:o, on:opp, t:0, a:0, d:0};
    Snd.tone(180,0.1,{type:'square',gain:0.05});
  }
  function wrUpdateLockup(dt){
    const L=wr.lock, {by,on}=L; L.t+=dt;
    if(by.prev.wa&&!L.pa || by.prev.wb&&!L.pb) L.a++;
    if(on.prev.wa&&!L.qa || on.prev.wb&&!L.qb) L.d++;
    L.pa=by.prev.wa; L.pb=by.prev.wb; L.qa=on.prev.wa; L.qb=on.prev.wb;
    if(Math.floor(L.t*8)!==Math.floor((L.t-dt)*8)){ const s=Math.sin(L.t*30)*1.2; by.x+=s; on.x+=s; }   // struggle
    if(L.t<1.0) return;
    wr.lock=null;
    const h=by.p.raw||{}, toward=by.face>0?h.right:h.left, sig=h.up||h.down;
    const kind=sig?'special':toward?'suplex':'slam';
    const margin=L.a-L.d+1+Math.round((100-on.hp)/25);
    const need=kind==='slam'?0:kind==='suplex'?2:(on.hp<=35?1:4);
    if(margin>=need) return wrStartMove(kind==='special'?SIG[by.who].kind:kind, by, on);
    if(L.d-L.a>=3){ wrBan('COUNTER!','info',0.9); return wrStartMove('slam', on, by); }
    wrBan('BLOCKED!','info',0.8);
    wrSetSt(by,'idle'); wrSetSt(on,'idle'); by.kb=-by.face*7; on.kb=-on.face*7;
    Snd.tone(1200,0.05,{gain:0.05});
  }
  function wrStartMove(kind, by, on){
    wrSetSt(by,'move'); wrSetSt(on,'move'); by.y=on.y=0; on.face=-by.face;
    wr.move={kind, by, on, t:0, x0:by.x, hits:0, mash:0, lift:clamp(by.z-WR_TOP-66,16,46)};
    if(kind==='legdrop'||kind==='leglock') wrBan(`${by.p.hero.name}'S\n${SIG[by.who].name}`,'good',1.4);
    else wrBan(kind==='suplex'?'SUPLEX!':'BODY SLAM!','info',0.9);
  }
  function wrImpact(m, dmg, big){
    const on=m.on; on.hp=Math.max(0,on.hp-dmg); on.flash=0.15; m.hits++;
    burst(on.x, on.z-10, big?18:12, ['#fff','#ffd23a','#cfc4b0'], 80, 0.4); wrThud(true); shake(big?5:3.5, 0.35);
  }
  function wrUpdateMove(dt){
    const m=wr.move, {by,on}=m; m.t+=dt; const t=m.t, f=by.face, L=m.lift;
    const lift=(t0,t1)=>{   // lockup -> lift upside down -> held overhead
      if(t<t0){ by.fr='lockup'; on.fr='lockup'; on.x=by.x+f*34; on.y=0; }
      else if(t<t1){ const u=(t-t0)/(t1-t0); by.fr='slam-lift'; on.fr='thrown-up'; on.x=by.x+f*lerp(20,2,u); on.y=L*0.8*u; }
      else { by.fr='slam-lift'; on.fr='held'; on.x=by.x; on.y=L; }
    };
    const toss=(t0,t1,dist,dmg)=>{   // throw down in front
      const u=Math.min(1,(t-t0)/(t1-t0)); on.fr=u<1?'thrown-air':'thrown-land'; by.fr='idle';
      on.x=by.x+f*dist*u; on.y=L*(1-u*u);
      if(u>=1 && m.hits===0) wrImpact(m,dmg);
    };
    switch(m.kind){
      case 'slam':
        if(t<0.6) lift(0.15,0.4); else toss(0.6,0.78,30,12);
        if(t>1.05) wrEndMove();
        break;
      case 'suplex':
        if(t<0.2){ by.fr='lockup'; on.fr='lockup'; on.x=by.x+f*34; }
        else if(t<0.72){ const u=(t-0.2)/0.52; by.fr='suplex'; on.fr='thrown-up'; on.x=by.x+f*lerp(22,-30,u); on.y=Math.max(0,62*Math.sin(Math.PI*u)); on.face=u<0.5?-f:f; }
        else { if(!m.hits) wrImpact(m,16,true); on.fr='thrown-land'; on.x=by.x-f*30; on.y=0; on.face=f; by.fr=t<0.95?'suplex':'getup'; }
        if(t>1.2) wrEndMove();
        break;
      case 'legdrop': {   // slam, then a flying leg drop across the chest
        const onx=m.x0+f*28;
        if(t<0.6) lift(0.15,0.4);
        else if(t<0.9) toss(0.6,0.74,28,8);
        else if(t<1.05){ by.fr='taunt'; on.fr='down'; }
        else if(t<1.45){ const u=(t-1.05)/0.4; by.fr='special-1'; by.x=lerp(m.x0, onx-f*4, u); by.y=26*Math.sin(Math.PI*u)+4*u; on.fr='down'; }
        else { if(m.hits<2) wrImpact(m,16,true); by.fr='special-2'; by.y=0; on.fr='pinned'; }
        if(t>1.8) wrEndMove();
        break;
      }
      case 'leglock': {   // trip, step over the legs, sit back
        if(t<0.15){ by.fr='lockup'; on.fr='lockup'; on.x=by.x+f*34; }
        else if(t<0.42){ const u=(t-0.15)/0.27; by.fr='idle'; on.fr='thrown-air'; on.x=by.x+f*lerp(30,40,u); on.y=12*Math.sin(Math.PI*u); }
        else if(t<0.85){ if(!m.hits) wrImpact(m,6); on.y=0; on.fr='down'; by.fr='special-1'; by.x=lerp(m.x0, m.x0+f*14, (t-0.42)/0.43); }
        else { by.fr='special-2'; on.fr='pinned';
          const k=Math.floor((t-0.85)/0.3); if(k>=0 && m.hits-1<=k && m.hits<6){ m.hits++; on.hp=Math.max(0,on.hp-3); on.flash=0.1; shake(1.5,0.12); Snd.tone(160,0.08,{type:'square',gain:0.05}); }
        }
        if(t>2.4 || (t>1.2 && m.mash>=14)) wrEndMove();
        break;
      }
    }
  }
  function wrEndMove(){
    const m=wr.move, {by,on}=m; wr.move=null;
    by.y=on.y=0; on.fr=by.fr=null;
    wrSetSt(on,'down'); on.downT=1.2+(100-on.hp)/80;
    wrSetSt(by, m.kind==='legdrop'||m.kind==='leglock'?'taunt':'idle');
    wrClamp(by); wrClamp(on);
  }
  // ---------- pins, count-outs, the referee ----------
  function wrPin(o,opp){
    wrSetSt(o,'pin'); wrSetSt(opp,'pinned'); opp.esc=0;
    o.face=-opp.face; o.x=opp.x+opp.face*4; o.z=opp.z+0.5; wrClamp(o); o.x=opp.x+opp.face*4;
    const need=opp.hp<=0?999:Math.max(2,Math.round(3+30*Math.pow(1-opp.hp/100,2)));
    wr.pin={by:o, on:opp, t:0, n:0, need};
    wr.ref.at=false;
  }
  function wrUpdatePin(dt){
    const pn=wr.pin;
    if(pn.on.esc>=pn.need && pn.n<3){   // kick out!
      wrBan('KICK OUT!','info',0.9); wrThud();
      wrSetSt(pn.on,'getup'); wrSetSt(pn.by,'idle'); pn.by.x+=pn.on.face*12; wrClamp(pn.by); wr.pin=null; return;
    }
    if(!wr.ref.at) return;   // the count starts when the referee gets there
    pn.t+=dt;
    const n=Math.min(3,Math.floor(pn.t/0.9)+(pn.t>=0.35?1:0));
    if(n>pn.n){ pn.n=n; if(n<3) sfx.count(); Snd.noise(0.05,{gain:0.12,freq:900}); }
    if(pn.t>=0.35+0.9*2+0.3){   // 1... 2... 3!
      wrWinMatch(pn.by, `${pn.by.p.hero.name}\nWINS!`); wr.pin=null;
      pn.on.st='down'; pn.on.downT=99;
    }
  }
  function wrWinMatch(w, msg){
    wrBell(); wr.phase='end'; wr.winner=w; wr.winT=4; wr.lock=null; wr.move=null;
    wrSetSt(w,'victory'); w.y=0; w.block=0;
    duelWin=w.p; wrBan(msg,'good',3.2); Snd.play('win');
  }
  function wrUpdateOutside(dt){
    const outs=wr.w.filter(o=>o.out||o.st==='roll'&&o.rz0>WR_Z1);
    if(!outs.length || wr.pin || wr.move){ if(!outs.length){ wr.outT=0; wr.outNag=0; } return; }
    const before=Math.floor(wr.outT); wr.outT+=dt;
    if(wr.outT>=wr.outNag){ wrBan('GET BACK IN\nTHE RING!','info',1.4); wr.outNag+=4; }
    if(Math.floor(wr.outT)>before) Snd.tone(523,0.08,{gain:0.05});
    if(wr.outT>=10){
      if(outs.length===1){ const w=wr.w.find(o=>o!==outs[0]); wrWinMatch(w, `COUNT OUT!\n${w.p.hero.name} WINS!`); }
      else { wrBan('BOTH OF YOU,\nGET IN THERE!','info',1.4); wr.outT=0; wr.outNag=4; outs.forEach(o=>{ if(o.out&&o.st!=='roll'){ o.kb=0; o.y=0; wrStartRoll(o); } }); }
    }
  }
  function wrUpdateRef(dt){
    const r=wr.ref, [A,B]=wr.w; r.t+=dt;
    let tx, tz, fast=false, fr='idle', look=null;
    const outW=wr.w.find(o=>o.out);
    if(wr.phase==='end'){
      const w=wr.winner, s=r.x<w.x?-1:1; tx=w.x+s*22; tz=w.z-1; look=w.x;
      if(w.out){ tz=WR_Z1-1; }
      if(Math.hypot(tx-r.x,tz-r.z)<3) fr='raise';
    } else if(wr.pin){
      const on=wr.pin.on, head=on.x-on.face*44;
      tx=head-on.face*16; tz=on.z-3; fast=true; look=head;
      r.at=r.at||Math.hypot(tx-r.x,tz-r.z)<3;
      if(r.at){ const t=wr.pin.t, k=t<0.35?0:Math.floor((t-0.35)/0.9)+1, next=0.35+0.9*k, last=next-0.9;
        fr=(k>0&&t-last<0.15)?'count-3':(next-t<0.3?'count-2':'count-1'); }
    } else if(outW){
      tx=outW.x; tz=WR_Z1-1; look=outW.x; if(Math.hypot(tx-r.x,tz-r.z)<4) fr='point';
    } else {   // shadow the action from a step behind
      const mid=(A.x+B.x)/2; let [a,b]=wrBounds(WR_Z0);
      if(Math.abs(r.x-mid)>6) r.side=r.x<mid?-1:1;
      tx=mid+r.side*50; if(tx<a||tx>b){ r.side*=-1; tx=mid+r.side*50; }
      tz=Math.min(A.z,B.z)-12; look=mid;
    }
    tz=clamp(tz,WR_Z0,WR_Z1); { const [a,b]=wrBounds(tz); tx=clamp(tx,a,b); }
    const ddx=tx-r.x, ddz=tz-r.z, d=Math.hypot(ddx,ddz), sp=(fast?150:50)*dt;
    if(d>1.5){ const k=Math.min(1,sp/d); r.x+=ddx*k; r.z+=ddz*k; if(fr==='idle'){ fr='walk'; } if(Math.abs(ddx)>0.5) r.face=ddx>0?1:-1; }
    else if(look!=null) r.face=look>=r.x?1:-1;
    if(fr==='count-1'||fr==='count-2'||fr==='count-3'||fr==='point'||fr==='raise') if(look!=null) r.face=look>=r.x?1:-1;
    r.fr=fr;
  }
  function wrestleFinish(){
    const w=wr.winner.p; HERO=w.hero; showEnding(); $('endSub').textContent=`${w.i+1}P ${w.hero.name} WINS!`;
  }
  // ---------- drawing ----------
  function wrFrame(o){
    const t=o.t, K=(k,i=0)=>[k,i];
    switch(o.st){
      case 'move': return K(o.fr||'idle', 0, true);
      case 'walk': return K('walk', Math.floor(gameTime*7)%4);
      case 'run': return K('run', Math.floor(gameTime*12)%4);
      case 'punch': return K('punch', t<0.06||t>0.2?0:1);
      case 'kick': return K('kick', t<0.14||t>0.36?0:1);
      case 'runhit': return K('punch', t<0.04?0:1);
      case 'dropkick': return K('kick', 1);
      case 'jump': return o.jk?K('kick',1):K('climb');
      case 'climb': return K('climb');
      case 'perch': return K('perch');
      case 'leap': return K(o.lk);
      case 'roll': return K('roll');
      case 'hit': return K('hit');
      case 'fall': return K('fall');
      case 'down': return K('down');
      case 'getup': return K('getup');
      case 'lockup': return K('lockup');
      case 'pin': return K('pin');
      case 'pinned': return K('pinned');
      case 'taunt': return K('taunt');
      case 'victory': return K('victory');
      default: return o.block?K('block'):K('idle', Math.floor(gameTime*2.2)%2);
    }
  }
  function wrSprite(art, key, i, x, z, y, face, flash){
    const fs=art[key]||art.idle, f=fs[Math.min(i,fs.length-1)]||fs[0]; if(!imgReady(f.img)) return;
    ctx.save(); ctx.translate(Math.round(x), Math.round(z-y)); if(face<0) ctx.scale(-1,1);
    ctx.drawImage(f.img, f.ox, f.oy, f.w, f.h);
    if(flash>0){ ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.55; ctx.drawImage(f.img, f.ox, f.oy, f.w, f.h); }
    ctx.restore();
  }
  function wrShadow(x,z,w){ ctx.fillStyle='rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(Math.round(x), Math.round(z), w, 3.5, 0, 0, Math.PI*2); ctx.fill(); }
  function wrDrawWrestler(o){
    const [k,i]=wrFrame(o), flat=['down','pinned','fall','held','thrown-air','thrown-land','roll','dive','elbowdrop','special-1'].includes(k);
    if(o.st!=='perch'&&o.st!=='climb') wrShadow(o.x, o.z, flat?24:15);
    wrSprite(WR_IMG[o.who], k, i, o.x, o.z, o.y, o.face, o.flash);
  }
  function wrDrawRef(){
    const r=wr.ref, i=r.fr==='walk'?Math.floor(gameTime*7)%4:r.fr==='count-1'?0:r.fr==='count-2'?1:r.fr==='count-3'?2:0;
    const key=r.fr.startsWith('count')?'count':r.fr;
    wrShadow(r.x, r.z, 13); wrSprite(WR_IMG.ref, key, i, r.x, r.z, 0, r.face, 0);
  }
  const wrLayer=o=>(o.out||o.st==='roll'||o.st==='climb'||o.st==='perch'||(o.st==='leap'&&o.t<0.2)||(o.st==='fall'&&o.fy0>8&&o.t<0.2))?1:0;
  function wrDrawRope(k){ const r=WR_IMG.ropes[k]; if(imgReady(r.img)) ctx.drawImage(r.img, r.x, WR_TOP+r.y, r.w, r.h); }
  function drawWrestle(){
    const sx=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0, sy=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0;
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,sx*RENDER_SCALE,sy*RENDER_SCALE);
    const ar=WR_IMG.arena;
    if(imgReady(ar)) ctx.drawImage(ar, 0, WR_TOP, 256, 192);
    wrDrawRope('back');
    // in the ring: wrestlers and referee by depth; then side and front ropes; then anyone outside / up top
    const ins=[...wr.w.filter(o=>!wrLayer(o)).map(o=>({z:o.z+(o.st==='pin'?0.5:0), d:()=>wrDrawWrestler(o)})), {z:wr.ref.z, d:drawRef}].sort((a,b)=>a.z-b.z);
    ins.forEach(e=>e.d());
    wrDrawRope('left'); wrDrawRope('right'); wrDrawRope('front');
    wr.w.filter(o=>wrLayer(o)).sort((a,b)=>a.z-b.z).forEach(drawWrestler);
    drawFX();
    if(wr.pin){ const n=wr.pin.n; if(n) text(String(n), 128, 92, {size:24, align:'center', color:'#fff3c4'}); }
    if(wr.outT>0 && wr.phase==='fight') text(String(Math.min(10,Math.floor(wr.outT)+1)), 128, 92, {size:24, align:'center', color:'#ffd23a'});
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
    if(wr.lock){   // mash meter
      const L=wr.lock, k=clamp(0.5+(L.a-L.d)*0.06,0.05,0.95);
      ctx.fillStyle='#000'; ctx.fillRect(87,37,82,8); ctx.fillStyle=TAG_COL[wr.w.indexOf(L.on)]; ctx.fillRect(88,38,80,6);
      ctx.fillStyle=TAG_COL[wr.w.indexOf(L.by)]; const wpx=Math.round(80*k); if(L.by===wr.w[0]) ctx.fillRect(88,38,wpx,6); else ctx.fillRect(168-wpx,38,wpx,6);
      if(Math.floor(gameTime*8)%2) text('MASH!', 128, 28, {align:'center', color:'#fff'});
    }
    // intro card
    if(wr.phase==='intro'){
      ctx.fillStyle='rgba(9,8,6,.74)'; ctx.fillRect(0,WR_TOP,256,192);
      const lg=WR_IMG.logo, s=Math.min(1,wr.t/0.35);
      if(imgReady(lg.img)){ const w=lg.w*0.8*(0.6+0.4*s), h=lg.h*0.8*(0.6+0.4*s); ctx.globalAlpha=s; ctx.drawImage(lg.img, 128-w/2, 54, w, h); ctx.globalAlpha=1; }
      if(wr.t>0.6){
        text(`${P[0].hero.name}`, 70, 156, {align:'center', color:TAG_COL[0]});
        text('VS', 128, 156, {align:'center', color:'#fff3c4'});
        text(`${P[1].hero.name}`, 186, 156, {align:'center', color:TAG_COL[1]});
      }
      if(wr.t>1){ [['B PUNCH   A KICK   A+B JUMP',172], ['A UP CLOSE = GRAPPLE, MASH!',184], ['HOLD UP/DOWN = SIGNATURE MOVE',196], ['BACK = BLOCK   TAP TAP = RUN',208], ['A IN A CORNER = CLIMB',220], ['A BY A DOWNED WRESTLER = PIN',232]]
        .forEach(([s,y])=>text(s, 128, y, {align:'center', color:'#e8b923'})); }
    }
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,0,HUD_H*RENDER_SCALE);
    drawBanner();
  }
