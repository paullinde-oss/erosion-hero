  // =====================================================================
  //  BMP WRESTLE FEST: a secret 90s-arcade wrestling match. Pick Hogan and Brett (2 players: main game or Stakes Only).
  //  B = punch, A = kick (up close: grapple), A+B = jump (B/A in the air = jump kick),
  //  double-tap left/right = run
  //  (B clothesline, A dropkick, bounce off the ropes).
  //  Grapple: mash A/B. Let go = body slam, hold toward = suplex, hold up/down = signature move.
  //  Big moves need more mashing; out-mash the attacker to break it or counter.
  //  A in a front corner = climb the turnbuckle; A/B up top = dive (elbow drop on a downed opponent).
  //  Push straight at the ropes at the edge of the ring = roll out (front, back or sides); toward the ring = roll in.
  //  A next to a downed opponent (both in the ring) = pin. Healthy wrestlers often kick out; the ref counts 1-2-3.
  //  Names here all start with wr: this file shares the game's scope (build.py checks for clashes).
  // =====================================================================
  const WR=(typeof WRESTLE_SRC!=='undefined')?WRESTLE_SRC:null;
  const WR_IMG={};
  function wrArt(){   // images are made the first time a match starts, not at page load
    if(WR_IMG.ready) return WR_IMG;
    for(const who of ['hogan','brett','ref']){ WR_IMG[who]={}; for(const k in WR[who]) WR_IMG[who][k]=WR[who][k].map(f=>({...f, src:undefined, img:mkImg(f.src)})); }
    WR_IMG.grapple={}; for(const k in (WR.grapple||{})) WR_IMG.grapple[k]=WR.grapple[k].map(f=>({...f, src:undefined, img:mkImg(f.src)}));
    WR_IMG.arena=mkImg(WR.arena);
    WR_IMG.ring={img:mkImg(WR.ring.src), x:WR.ring.x, y:WR.ring.y, w:WR.ring.w, h:WR.ring.h};
    WR_IMG.ropes={}; for(const k in WR.ropes){ const r=WR.ropes[k]; WR_IMG.ropes[k]={img:mkImg(r.src), x:r.x, y:r.y, w:r.w, h:r.h}; }
    WR_IMG.logo={img:mkImg(WR.logo.src), w:WR.logo.w, h:WR.logo.h};
    WR_IMG.ready=true; return WR_IMG;
  }
  let wrestle=false, wr=null;
  const isWrestlePair=()=>!!WR && P.length===2 && [P[0].hero.id,P[1].hero.id].sort().join()==='brett,hogan';
  // Geometry (logical px). The 1152x864 arena floor is drawn at 256x192 below a 48px HUD (1 logical px = 4.5 art px)
  // and the ring (its own layer) on top of it; wrestlers are 44px tall. Ring mat: back edge y=400 x 300..852,
  // front edge y=640 x 200..952; apron bottom y=730. Floor around the ring all the way round (behind it too).
  const WR_TOP=48, WR_Z0=141, WR_Z1=187, WR_WALK=34, WR_DEPTH=24, WR_RUN=76, WR_DZ=7;
  const wrBounds=z=>{ const t=(z-136.9)/53.3; return [72-15.6*t+9, 184+15.6*t-9]; };   // inside the ropes (turnbuckle to turnbuckle), a body-half clear of them
  // the ring's footprint on the floor: from where its back meets the floor (WR_BK, hidden behind the mat) to the
  // bottom of the front apron (WR_SK). Outside wrestlers with z < WR_BK are behind the ring (it's drawn over them).
  const WR_BK=154, WR_SK=211, WR_OZ0=130, WR_OZ1=238;
  const wrFoot=z=>{ const t=clamp((z-WR_BK)/(WR_SK-WR_BK),0,1); return [64.4-21.4*t, 191.6+21.4*t]; };
  const wrInFoot=(x,z,g=3)=>{ if(z<WR_BK||z>WR_SK) return false; const [a,b]=wrFoot(z); return x>a-g && x<b+g; };
  const wrOutOK=(x,z)=>z>=WR_OZ0 && z<=WR_OZ1 && x>=4 && x<=252 && !wrInFoot(x,z);
  // turnbuckles (feet on the top one): x, which side, back or front, the z he's drawn at and his height up there
  const WR_PERCH=[[72,118.7,-1,1],[184,118.7,1,1],[56.4,160.4,-1,0],[199.6,160.4,1,0]].map(([x,sy,side,back])=>{
    const zs=back?139:189, zc=back?WR_Z0:WR_Z1; return {x, side, back:!!back, zs, y:zs-sy, zc, xc:wrBounds(zc)[side<0?0:1]}; });
  const WR_SIG={hogan:{name:'BIG LEG DROP!', kind:'legdrop'}, brett:{name:'PINK LEG LOCK!', kind:'leglock'}};
  function startWrestle(){
    wrArt(); startSound(); duel=true; coop=true; wrestle=true;
    basins=[]; obstacles=[]; stakes=[]; particles=[]; popups=[]; banner=null; duelWin=null;
    const mk=(p,k)=>({p, who:p.hero.id, x:k?160:96, z:165, y:0, face:k?-1:1, st:'idle', t:0, hp:100, out:false,
      run:0, kb:0, combo:0, comboT:0, downT:0, esc:0, prev:{}, tap:{left:-9,right:-9}, didHit:false, flash:0, edge:0, edgeK:'', fr:null, jk:false, dz:0, dx:0});
    wr={phase:'intro', t:0, w:[mk(P[0],0), mk(P[1],1)], pin:null, move:null, lock:null, winner:null, winT:0, outT:0, outNag:0, drops:[],
      ref:{x:128, z:142, face:1, t:0, fr:'idle', tx:128, tz:142, wait:1, at:false}};
    P.forEach(p=>{ p.lives=1; p.inv=0; p.out=false; });
    score=0; lives=0;
    hideAll(); state='PLAYING';
    Snd.play('wrestle');
  }
  const wrBan=(t,k,d)=>{ showBanner(t,k,d); banner.y=0.29; };   // callouts sit over the crowd, clear of the action (the floor is in play all round)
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
  // keep a wrestler on the floor he's on: inside the ropes, or on the floor around the ring
  // How far to slide a lying figure (or a pin / leg-lock pair) drawn at x so all of it is inside the ropes:
  // f = its art frame (ox, w relative to x), mirrored when face < 0, scaled by sc.
  function wrFitShift(f, x, z, face, sc=1){
    if(!f) return 0;
    const t=(z-136.9)/53.3, l=72-15.6*t+2, r=184+15.6*t-2;
    const x0=x+(face<0?-(f.ox+f.w):f.ox)*sc, x1=x+(face<0?-f.ox:f.ox+f.w)*sc;
    return x0<l ? Math.min(l-x0, r-x1) : x1>r ? Math.max(r-x1, l-x0) : 0;
  }
  const WR_LYING={down:'down', pinned:'pinned'};
  function wrClamp(o, px, pz){
    if(!o.out){ o.z=clamp(o.z,WR_Z0,WR_Z1); const [a,b]=wrBounds(o.z); o.x=clamp(o.x,a,b);
      const k=WR_LYING[o.st]; if(k && !wr.pin && WR[o.who][k]) o.x+=wrFitShift(WR[o.who][k][0], o.x, o.z, o.face);   // flat on the mat: all of him inside
      return; }
    o.z=clamp(o.z,WR_OZ0,WR_OZ1); o.x=clamp(o.x,4,252);
    if(wrOutOK(o.x,o.z)) return;
    if(px!=null && wrOutOK(px,o.z)){ o.x=px; return; }   // slide along the ring
    if(pz!=null && wrOutOK(o.x,pz)){ o.z=pz; return; }
    if(px!=null && wrOutOK(px,pz)){ o.x=px; o.z=pz; return; }
    const [a,b]=wrFoot(o.z), opts=[[a-3.5,o.z],[b+3.5,o.z],[o.x,WR_SK+3.5],[o.x,WR_BK-0.5]].filter(([x,z])=>wrOutOK(x,z));   // nearest floor
    opts.sort((p,q)=>Math.hypot(p[0]-o.x,p[1]-o.z)-Math.hypot(q[0]-o.x,q[1]-o.z)); if(opts[0]) [o.x,o.z]=opts[0];
  }
  const wrReach=(o,opp,r)=>{ const d=(opp.x-o.x)*o.face; return o.out===opp.out && d>-1 && d<r && Math.abs(opp.z-o.z)<WR_DZ; };
  const wrSetSt=(o,st)=>{ o.st=st; o.t=0; o.didHit=false; };
  function wrKnockDown(o, face, push){
    o.fy0=o.y; wrSetSt(o,'fall'); o.combo=0; o.face=face; o.kb=push;
  }
  function wrHit(att, o, dmg, push, knock){
    if(['down','fall','pinned','getup','move','roll','leap','pin','victory','lockup'].includes(o.st)) return false;
    o.hp=Math.max(0,o.hp-dmg); o.kb=att.face*push; o.flash=0.12; o.combo++; o.comboT=1.1;
    burst(o.x-att.face*3, o.z-o.y-28, 8, ['#fff','#ffd23a','#ff6a3a'], 50, 0.3);
    wrBleed(o, att.face, dmg>=10?7:4);
    wrSmack(); shake(knock?2.5:1.2, knock?0.22:0.1);
    const air=o.y>2||o.st==='perch'||o.st==='climb';
    if(knock || air || o.combo>=4 || o.hp<=0) wrKnockDown(o, -att.face, att.face*push*1.4);
    else { wrSetSt(o,'hit'); o.face=-att.face; }
    return true;
  }
  // CPU wrestler (Mini Games): presses buttons like a player would, through cpuHeld. Easy is slow to react,
  // mashes slowly and goes for early pins; hard walks you down, mixes punches, kicks and grapples, goes for the
  // signature move once you're hurt, and mashes fast.
  function wrCpu(dt){
    const o=wr.w.find(w=>w.p.cpu); if(!o) return;
    const opp=wr.w.find(w=>w!==o), L=cpuLv(), c=o.ai||(o.ai={think:1, mash:0, plan:null, tx:null, tz:null, hold:0});
    for(const k in cpuHeld) cpuHeld[k]=false;
    if(wr.phase==='intro'){ if((wr.page||0)>=3 && wr.ready && !wr.ready[o.p.i] && wr.t>0.5){ wr.ready[o.p.i]=true; Snd.tone(880,0.1,{type:'square',slide:1200,gain:0.06}); } return; }
    if(wr.phase!=='fight') return;
    c.think-=dt;
    const mash=(rate)=>{ c.mash+=dt*rate*2; const k=Math.floor(c.mash); if(k%2===0) cpuHeld[(k>>1)%2?'wa':'wb']=true; };
    const go=(tx,tz,stop=2)=>{ const dx=tx-o.x, dz=tz-o.z; if(Math.abs(dx)>stop) cpuHeld[dx<0?'left':'right']=true; if(Math.abs(dz)>1.2) cpuHeld[dz<0?'up':'down']=true; };
    const tap=(b)=>{ if(c.tapped){ c.tapped=false; return false; } cpuHeld[b]=true; c.tapped=true; return true; };
    switch(o.st){
      case 'lockup': {
        const L2=wr.lock; if(!L2) return;
        if(L2.by===o){
          if(!c.plan){ const r=Math.random(); c.plan=(opp.hp<=35 && L>0) || (L===2 && r<0.3) ? 'sig' : (r<[0.15,0.35,0.45][L] ? 'toward' : 'slam'); }
          if(c.plan==='sig') cpuHeld.up=true; else if(c.plan==='toward') cpuHeld[o.face>0?'right':'left']=true;
        } else c.plan=null;
        mash([4,7,10][L]); return;
      }
      case 'move': if(wr.move && wr.move.on===o) mash([4,7,10][L]); return;
      case 'pinned': mash([4.5,7,9.5][L]); return;
      case 'down': if(Math.random()<[0.15,0.4,0.7][L]) mash(8); return;
      case 'perch': if(o.t>[0.9,0.5,0.25][L]) tap('wa'); return;
      case 'idle': case 'walk': case 'run': break;
      default: c.plan=null; return;
    }
    c.plan=null;
    if(o.st==='run'){ if(c.runHit && Math.abs(opp.x-o.x)<30 && Math.abs(opp.z-o.z)<WR_DZ){ tap(c.runHit); c.runHit=null; } return; }
    // on different sides of the ropes: an outside CPU heads for the front apron and rolls back in; an inside one
    // waits for the count-out (easy goes out after you)
    if(o.out!==opp.out){
      if(o.out){
        const z=WR_SK+3.5, x=clamp(opp.out?128:opp.x,100,156);
        if(Math.abs(o.z-z)>2 || Math.abs(o.x-x)>6) go(x,z,4); else cpuHeld.up=true;
      } else if(L===0 && wr.outT>3){ if(o.z<WR_Z1-0.5) go(o.x,WR_Z1+2,99); else cpuHeld.down=true; }
      else go(128,165,6);
      return;
    }
    const dist=Math.abs(opp.x-o.x), dzz=Math.abs(opp.z-o.z), side=o.x<opp.x?-1:1;
    // a downed opponent: pin him (easy pins right away; hard waits until he's worn down, else stomps... with a kick)
    if(opp.st==='down' || opp.st==='getup'){
      if(o.out){ go(opp.x+side*14, opp.z); return; }
      go(opp.x+side*10, opp.z, 3);
      if(opp.st==='down' && dist<18 && dzz<7 && c.think<=0){
        c.think=[0.8,0.5,0.3][L];
        if(opp.hp<[100,60,45][L] || Math.random()<[0.6,0.3,0.15][L]) tap('wa');
      }
      return;
    }
    if(!wrStanding(opp) && opp.st!=='jump'){ go(opp.x+side*24, opp.z, 4); return; }   // let him land / get up
    // walk him down: line up on his row, stop just short of him
    const want=c.want ?? (c.want=14);
    go(opp.x+side*want, opp.z, 3);
    if(c.think>0) return;
    if(dzz<WR_DZ-1){
      if(dist<17){
        const r=Math.random();
        c.think=[0.75,0.45,0.25][L]+Math.random()*[0.5,0.3,0.15][L];
        if(r<[0.3,0.35,0.4][L]) tap('wa');          // grapple
        else if(r<0.85) tap('wb');                    // punch
        else { c.want=21; }                           // back off for a kick
      } else if(dist<23 && c.want>18){ tap('wa'); c.want=14; c.think=[0.7,0.4,0.25][L]; }   // kick from range
      else if(dist>60 && L>0 && Math.random()<[0,0.25,0.45][L]){   // run at him: double tap, then clothesline or dropkick
        const d=opp.x>o.x?'right':'left'; c.runHit=Math.random()<0.5?'wb':'wa';
        o.tap[d]=gameTime; cpuHeld[d]=true; o.prev[d]=false; c.think=1;
      } else c.think=0.15;
    } else c.think=0.1;
  }
  function updateWrestle(dt){
    wr.t+=dt;
    if(P.some(p=>p.cpu)) wrCpu(dt);
    const [A,B]=wr.w;
    if(wr.phase==='intro'){
      // splash -> controls -> moves (A to go on) -> both players press A to ready up -> FIGHT!
      const pg=wr.page||0, ins=wr.w.map(o=>wrInput(o).e);
      if(pg<3){
        if(wr.t>(pg?0.35:0.9) && ins.some(e=>e.wa)){ wr.page=pg+1; wr.t=0; wr.ready=[false,false]; Snd.tone(660,0.06,{type:'square',gain:0.05}); }
      } else {
        ins.forEach((e,i)=>{ if(e.wa && !wr.ready[i] && wr.t>0.2){ wr.ready[i]=true; Snd.tone(i?880:740,0.1,{type:'square',slide:1200,gain:0.06}); } });
        if(wr.ready.every(Boolean)){ wr.goT=(wr.goT||0)+dt; if(wr.goT>0.6){ wr.phase='fight'; wr.t=0; showBanner('FIGHT!','good',1); wrBell(); } }
      }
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
      const opp=o===A?B:A, {h,e}=wrInput(o), px=o.x, pz=o.z;
      o.t+=dt; if(o.flash>0) o.flash-=dt; if(o.comboT>0){ o.comboT-=dt; if(o.comboT<=0) o.combo=0; }
      if(o.st==='move'){ if(o===wr.move?.on && (e.wa||e.wb)) wr.move.mash++; continue; }
      if(o.kb){ o.x+=o.kb*dt*4; o.kb*=Math.pow(0.02,dt); if(Math.abs(o.kb)<0.4) o.kb=0; }
      const dx=(h.right?1:0)-(h.left?1:0), dz=(h.down?1:0)-(h.up?1:0);
      for(const d of ['left','right']) if(e[d]){   // double tap = run
        if(wrCanAct(o) && gameTime-o.tap[d]<0.28){ wrSetSt(o,'run'); o.run=d==='right'?1:-1; o.face=o.run; }
        o.tap[d]=gameTime;
      }
      o.dx=0; o.dz=0;
      const dist=Math.abs(opp.x-o.x), dzz=Math.abs(opp.z-o.z), same=o.out===opp.out;
      switch(o.st){
        case 'idle': case 'walk': {
          o.face=opp.x>=o.x?1:-1;
          o.x+=dx*WR_WALK*dt; o.z+=dz*WR_DEPTH*dt; o.dx=dx; o.dz=dz;
          const mv=dx||dz; if(mv&&o.st==='idle') o.st='walk'; else if(!mv&&o.st==='walk') o.st='idle';
          if(wrEdge(o,h,dx,dz,dt)) break;
          const corner=wrCorner(o);
          if((e.wa&&h.wb)||(e.wb&&h.wa)){ wrStartJump(o); }
          else if(e.wb){ wrSetSt(o,'punch'); }
          else if(e.wa){
            if(same && !o.out && opp.st==='down' && dist<20 && dzz<8) wrPin(o,opp);
            else if(same && wrStanding(opp) && dist<16 && dzz<WR_DZ) wrStartLockup(o,opp);
            else if(corner && !(same && dist<24 && dzz<10)) wrStartClimb(o,corner);
            else wrSetSt(o,'kick');
          }
          break;
        }
        case 'run': {
          o.x+=o.run*WR_RUN*dt; o.z+=dz*WR_DEPTH*0.6*dt;
          if(o.out){ const ox=o.x; wrClamp(o,px,pz); if(o.x!==ox) wrSetSt(o,'idle'); }
          else { const [x0,x1]=wrBounds(o.z);
            if((o.run>0&&o.x>=x1)||(o.run<0&&o.x<=x0)){ o.run*=-1; o.face=o.run; Snd.tone(150,0.18,{type:'triangle',slide:260,gain:0.08}); } }   // off the ropes
          if(o.st!=='run') break;
          if((dx && dx===-o.run && o.t>0.15) || o.t>2.6) wrSetSt(o,'idle');
          else if(e.wb) wrSetSt(o,'runhit');
          else if(e.wa) wrSetSt(o,'dropkick');
          else if(same && dist<8 && dzz<5 && wrCanAct(opp)){ wrSetSt(o,'idle'); o.kb=-o.run*3; }   // bump
          break;
        }
        case 'punch':
          if(e.wa && o.t<0.09){ wrStartJump(o); break; }
          if(!o.didHit && o.t>0.08){ o.didHit=true; if(wrReach(o,opp,20)) wrHit(o,opp,4,1.6,false); }
          if(o.t>0.28) wrSetSt(o,'idle');
          break;
        case 'kick':
          if(e.wb && o.t<0.09){ wrStartJump(o); break; }
          if(o.t<0.18) o.x+=o.face*5*dt;
          if(!o.didHit && o.t>0.17){ o.didHit=true; if(wrReach(o,opp,23)) wrHit(o,opp,7,4,false); }
          if(o.t>0.46) wrSetSt(o,'idle');
          break;
        case 'runhit':   // running clothesline
          o.x+=o.run*WR_RUN*0.7*dt*Math.max(0,1-o.t*3);
          if(!o.didHit && o.t>0.05 && o.t<0.25 && wrReach(o,opp,19)){ o.didHit=true; wrHit(o,opp,11,6,true); }
          if(o.t>0.4) wrSetSt(o,'idle');
          break;
        case 'dropkick': {
          const u=Math.min(1,o.t/0.5); o.y=9*Math.sin(Math.PI*u);
          o.x+=o.run*WR_RUN*0.8*dt*(1-u);
          if(!o.didHit && u>0.15 && u<0.8 && wrReach(o,opp,21)){ o.didHit=true; wrHit(o,opp,12,6,true); }
          if(u>=1){ o.y=0; wrSetSt(o,'getup'); o.downT=0.25; }
          break;
        }
        case 'jump': {
          const u=Math.min(1,o.t/0.6); o.y=15*Math.sin(Math.PI*u);
          o.x+=dx*WR_WALK*1.2*dt;
          if(!o.jk && (e.wa||e.wb) && u<0.75){ o.jk=true; o.didHit=false; }
          if(o.jk && !o.didHit && o.y>2 && wrReach(o,opp,21)){ o.didHit=true; wrHit(o,opp,10,5,true); }
          if(u>=1){ o.y=0; o.jk=false; wrSetSt(o,'idle'); }
          break;
        }
        case 'climb': {
          const u=Math.min(1,o.t/0.45), c=o.corner;
          o.x=lerp(o.cx0,c.x,u); o.z=lerp(o.cz0,c.zs,u); o.y=c.y*u;
          if(u>=1){ wrSetSt(o,'perch'); o.face=-c.side; }
          break;
        }
        case 'perch':
          o.x=o.corner.x; o.z=o.corner.zs; o.y=o.corner.y; o.face=-o.corner.side;
          if(e.wa||e.wb) wrStartLeap(o,opp);
          else if(e.down||e.up||e[o.corner.side<0?'left':'right']||o.t>5){ o.y=0; wrSetSt(o,'idle'); o.x=o.corner.xc-o.corner.side*3; o.z=o.corner.zc; }
          break;
        case 'leap': wrUpdateLeap(o,opp); break;
        case 'roll': {
          const u=Math.min(1,o.t/0.55); o.x=lerp(o.rx0,o.rx1,u); o.z=lerp(o.rz0,o.rz1,u); o.y=(WR_IMG[o.who].rollside?2:6)*Math.sin(Math.PI*u);
          if(u>=1){ o.y=0; o.out=o.rOut; wrSetSt(o,'idle'); }
          break;
        }
        case 'hit': if(o.t>0.32) wrSetSt(o,'idle'); break;
        case 'fall': {
          const u=Math.min(1,o.t/0.45); o.y=(o.fy0||0)*(1-u)+6*Math.sin(Math.PI*u);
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
        case 'pin': if(o.t>0.5 && (e.left||e.right||e.up||e.down) && wr.pin){ wrBreakPin(); } break;   // let go
        case 'pinned': if(e.wa||e.wb){ o.esc++; o.flash=0.06; Snd.tone(300+12*o.esc,0.04,{type:'square',gain:0.035}); } break;   // tap A (or B) to kick out
      }
      if(o.st!=='climb' && o.st!=='perch' && o.st!=='leap' && o.st!=='roll') wrClamp(o,px,pz);
    }
    if(wr.lock) wrUpdateLockup(dt);
    // keep them from standing inside each other
    if(wrCanAct(A)&&wrCanAct(B)&&A.out===B.out&&Math.abs(A.z-B.z)<WR_DZ){ const d=B.x-A.x, m=12; if(Math.abs(d)<m){ const s=(m-Math.abs(d))/2*(d>=0?1:-1); A.x-=s; B.x+=s; wrClamp(A); wrClamp(B); } }
    if(wr.pin) wrUpdatePin(dt);
    wrUpdateOutside(dt);
    wrUpdateRef(dt);
  }
  // ---------- leaving and entering the ring ----------
  function wrEdge(o,h,dx,dz,dt){   // hold toward the ropes at the edge (or toward the ring from outside) to roll
    let k='', tx=o.x, tz=o.z, out=!o.out;
    if(!o.out){
      const [a,b]=wrBounds(o.z), c=wrCorner(o);
      if(c && Math.sign(dz)===(c.back?-1:1) && Math.sign(dx)===c.side){ k='climb'; }   // hold diagonally into a corner = climb
      else if(dz>0 && !dx && o.z>=WR_Z1-0.5){ k='front'; tz=WR_SK+4; }
      else if(dz<0 && !dx && o.z<=WR_Z0+0.5){ k='back'; tz=WR_OZ0+3; }
      else if(dx<0 && !dz && o.x<=a+0.5){ const s=wrFoot(o.z)[0]-9; if(s>=8){ k='left'; tx=s; } }
      else if(dx>0 && !dz && o.x>=b-0.5){ const s=wrFoot(o.z)[1]+9; if(s<=248){ k='right'; tx=s; } }
    } else {
      const [fa,fb]=wrFoot(o.z), [ba,bb]=wrFoot(WR_BK);
      if(dz<0 && o.z>WR_SK-2 && o.z<=WR_SK+5 && o.x>fa && o.x<fb){ k='front'; tz=WR_Z1-1; }
      else if(dz>0 && o.z<WR_BK+2 && o.z>=WR_BK-5 && o.x>ba+4 && o.x<bb-4){ k='back'; tz=WR_Z0+1; }
      else if(dx>0 && o.z>=WR_BK && o.z<=WR_SK && o.x<128 && o.x>=fa-4.5){ k='left'; tz=clamp(o.z,WR_Z0,WR_Z1); tx=wrBounds(tz)[0]+2; }
      else if(dx<0 && o.z>=WR_BK && o.z<=WR_SK && o.x>128 && o.x<=fb+4.5){ k='right'; tz=clamp(o.z,WR_Z0,WR_Z1); tx=wrBounds(tz)[1]-2; }
      if(k){ tz=clamp(tz,WR_Z0,WR_Z1); const [a,b]=wrBounds(tz); tx=clamp(tx,a,b); }
    }
    if(!k || k!==o.edgeK){ o.edgeK=k; o.edge=0; return false; }
    o.edge+=dt; if(o.edge<0.3) return false;
    o.edge=0; o.edgeK='';
    if(k==='climb') wrStartClimb(o,wrCorner(o)); else wrStartRoll(o,tx,tz,out);
    return true;
  }
  function wrStartRoll(o,tx,tz,out){ wrSetSt(o,'roll'); o.rx0=o.x; o.rz0=o.z; o.rx1=tx; o.rz1=tz; o.rOut=out; o.face=tx>o.x+1?1:tx<o.x-1?-1:o.face; }
  // ---------- jump / corners ----------
  function wrStartJump(o){ wrSetSt(o,'jump'); o.jk=false; Snd.tone(330,0.12,{type:'square',slide:660,gain:0.04}); }
  const wrCorner=o=>!o.out && WR_PERCH.find(c=>Math.abs(o.z-c.zc)<10 && Math.abs(o.x-c.xc)<13);
  function wrStartClimb(o,c){ wrSetSt(o,'climb'); o.corner=c; o.cx0=o.x; o.cz0=o.z; o.face=c.side; }
  function wrStartLeap(o,opp){
    const elbow=!opp.out && opp.st==='down';
    wrSetSt(o,'leap'); o.lk=elbow?'elbowdrop':'dive';
    let tx=opp.out?128:opp.x, tz=opp.out?165:opp.z;
    const d=tx-o.x; if(Math.abs(d)>90) tx=o.x+Math.sign(d)*90;
    if(Math.sign(tx-o.x)===o.corner.side) tx=o.x-o.corner.side*20;   // always into the ring
    tz=clamp(tz,WR_Z0,WR_Z1); const [a,b]=wrBounds(tz); o.lx0=o.x; o.lz0=o.z; o.ly0=o.y; o.tx=clamp(tx,a,b); o.tz=tz;
    o.face=o.tx>=o.x?1:-1; Snd.tone(392,0.3,{type:'square',slide:900,gain:0.05});
  }
  function wrUpdateLeap(o,opp){
    const u=Math.min(1,o.t/0.62);
    o.x=lerp(o.lx0,o.tx,u); o.z=lerp(o.lz0,o.tz,u); o.y=o.ly0*(1-u)+16*Math.sin(Math.PI*u);
    if(u<1) return;
    o.y=0;
    const hit=!opp.out && Math.abs(opp.x-o.x)<14 && Math.abs(opp.z-o.z)<8;
    if(hit && o.lk==='elbowdrop' && opp.st==='down'){
      opp.hp=Math.max(0,opp.hp-16); opp.downT=Math.max(opp.downT,opp.t+1.2); opp.flash=0.15;
      burst(opp.x, opp.z-7, 14, ['#fff','#ffd23a','#ff6a3a'], 60, 0.4); wrThud(true); shake(4,0.35);
      wrSetSt(o,'getup'); o.downT=0.45;
    } else if(hit && o.lk==='dive' && !['down','fall','move','pinned','roll'].includes(opp.st)){
      opp.hp=Math.max(0,opp.hp-14); wrKnockDown(opp, -o.face, o.face*5); opp.flash=0.15;
      burst(opp.x, opp.z-25, 14, ['#fff','#ffd23a','#ff6a3a'], 60, 0.4); wrSmack(); wrThud(true); shake(4,0.35);
      wrSetSt(o,'down'); o.downT=0.6;
    } else {   // missed!
      o.hp=Math.max(0,o.hp-8); wrThud(true); shake(3,0.3); wrBan('MISSED!','bad',0.9);
      wrSetSt(o,'down'); o.downT=1.4;
    }
    wrClamp(o);
  }
  // ---------- grapples ----------
  const WR_LOCK=13;   // half the gap between two wrestlers locked up (hands on shoulders)
  function wrStartLockup(o,opp){
    wrSetSt(o,'lockup'); wrSetSt(opp,'lockup'); o.y=opp.y=0;
    const f=opp.x>=o.x?1:-1;
    let m=(o.x+opp.x)/2; const z=(o.z+opp.z)/2;
    if(!o.out){ const [a,b]=wrBounds(z); m=clamp(m,a+WR_LOCK,b-WR_LOCK); }
    o.face=f; opp.face=-f; o.x=m-f*WR_LOCK; opp.x=m+f*WR_LOCK; o.z=opp.z=z;
    wr.lock={by:o, on:opp, t:0, a:0, d:0};
    Snd.tone(180,0.1,{type:'square',gain:0.05});
  }
  function wrUpdateLockup(dt){
    const L=wr.lock, {by,on}=L; L.t+=dt;
    if(by.prev.wa&&!L.pa || by.prev.wb&&!L.pb) L.a++;
    if(on.prev.wa&&!L.qa || on.prev.wb&&!L.qb) L.d++;
    L.pa=by.prev.wa; L.pb=by.prev.wb; L.qa=on.prev.wa; L.qb=on.prev.wb;
    // tug of war: the pair leans toward whoever is losing the mash
    const lean=clamp((L.a-L.d)*0.6,-4,4)*by.face, mid=L.mid??(L.mid=(by.x+on.x)/2), wob=Math.sin(L.t*22)*0.6;
    by.x=mid-by.face*WR_LOCK+lean+wob; on.x=mid+by.face*WR_LOCK+lean+wob;
    if(L.t<1.0) return;
    wr.lock=null;
    const h=by.p.raw||{}, toward=by.face>0?h.right:h.left, sig=h.up||h.down;
    const kind=sig?'special':toward?'suplex':'slam';
    const margin=L.a-L.d+1+Math.round((100-on.hp)/25);
    const need=kind==='slam'?0:kind==='suplex'?2:(on.hp<=35?1:4);
    if(margin>=need) return wrStartMove(kind==='special'?WR_SIG[by.who].kind:kind, by, on);
    if(L.d-L.a>=3){ wrBan('COUNTER!','info',0.9); return wrStartMove('slam', on, by); }
    wrBan('BLOCKED!','info',0.8);
    wrSetSt(by,'idle'); wrSetSt(on,'idle'); by.kb=-by.face*5; on.kb=-on.face*5;
    Snd.tone(1200,0.05,{gain:0.05});
  }
  function wrStartMove(kind, by, on){
    wrSetSt(by,'move'); wrSetSt(on,'move'); by.y=on.y=0; on.face=-by.face;
    if(!by.out){ const [a,b]=wrBounds(by.z), room=kind==='suplex'?-18:18; by.x=clamp(by.x, a+Math.max(0,-room*by.face), b-Math.max(0,room*by.face)); }
    on.z=by.z;
    if(kind==='leglock' && !by.out && WR.grapple && WR.grapple['leglock-'+by.who]){   // the hold's pair sprite sits between them
      by.x+=wrFitShift(WR.grapple['leglock-'+by.who][0], by.x+by.face*15, by.z, -by.face, 1.1); }
    wr.move={kind, by, on, t:0, x0:by.x, hits:0, mash:0, lift:38};
    if(kind==='legdrop'||kind==='leglock') wrBan(`${by.p.hero.name}'S\n${WR_SIG[by.who].name}`,'good',1.4);
    else wrBan(kind==='suplex'?'SUPLEX!':'BODY SLAM!','info',0.9);
  }
  function wrImpact(m, dmg, big){
    const on=m.on; on.hp=Math.max(0,on.hp-dmg); on.flash=0.15; m.hits++;
    burst(on.x, on.z-5, big?14:10, ['#fff','#ffd23a','#cfc4b0'], 55, 0.4); wrThud(true); shake(big?5:3.5, 0.35);
  }
  function wrUpdateMove(dt){
    const m=wr.move, {by,on}=m; m.t+=dt; const t=m.t, f=by.face, L=m.lift;
    on.z=by.z+0.2;
    const lift=(t0,t1)=>{   // lockup -> hoist him upside down -> press him overhead
      if(t<t0){ by.fr='lockup'; on.fr='lockup'; on.face=-f; on.x=by.x+f*WR_LOCK*2; on.y=0; }
      else if(t<t1){ const u=(t-t0)/(t1-t0); by.fr='slam-lift'; on.fr='thrown-up'; on.face=-f; on.x=by.x+f*lerp(10,1,u); on.y=lerp(4,L-26,u); }
      else { by.fr='slam-lift'; on.fr='held'; on.face=f; on.x=by.x; on.y=L+Math.sin(t*18)*0.5; }
    };
    const toss=(t0,t1,dist,dmg)=>{   // throw him down in front
      const u=Math.min(1,(t-t0)/(t1-t0)); on.fr=u<1?'thrown-air':'thrown-land'; by.fr=u<0.5?'slam-lift':'idle'; on.face=-f;
      on.x=by.x+f*dist*u; on.y=L*(1-u*u);
      if(u>=1 && m.hits===0) wrImpact(m,dmg);
    };
    switch(m.kind){
      case 'slam':
        if(t<0.65) lift(0.15,0.4); else toss(0.65,0.82,16,12);
        if(t>1.1) wrEndMove();
        break;
      case 'suplex':
        if(t<0.2){ by.fr='lockup'; on.fr='lockup'; on.face=-f; on.x=by.x+f*WR_LOCK*2; }
        else if(t<0.72){ const u=(t-0.2)/0.52; by.fr=u<0.25?'slam-lift':'suplex'; on.fr='thrown-up'; on.x=by.x+f*lerp(10,-16,u); on.y=Math.max(0,34*Math.sin(Math.PI*u)); on.face=u<0.5?-f:f; }
        else { if(!m.hits) wrImpact(m,16,true); on.fr='thrown-land'; on.x=by.x-f*16; on.y=0; on.face=-f; by.fr=t<0.95?'suplex':'getup'; }
        if(t>1.2) wrEndMove();
        break;
      case 'legdrop': {   // slam, then a flying leg drop across the chest
        const onx=m.x0+f*16;
        if(t<0.65) lift(0.15,0.4);
        else if(t<0.95) toss(0.65,0.8,16,8);
        else if(t<1.1){ by.fr='taunt'; on.fr='down'; }
        else if(t<1.5){ const u=(t-1.1)/0.4; by.fr='special-1'; by.x=lerp(m.x0, onx-f*2, u); by.y=14*Math.sin(Math.PI*u)+2*u; on.fr='down'; }
        else { if(m.hits<2) wrImpact(m,16,true); by.fr='special-2'; by.y=0; on.fr='pinned'; }
        if(t>1.85) wrEndMove();
        break;
      }
      case 'leglock': {   // trip, step over the legs, sit back
        if(t<0.15){ by.fr='lockup'; on.fr='lockup'; on.face=-f; on.x=by.x+f*WR_LOCK*2; }
        else if(t<0.42){ const u=(t-0.15)/0.27; by.fr='idle'; on.fr='thrown-air'; on.x=by.x+f*lerp(16,22,u); on.y=7*Math.sin(Math.PI*u); }
        else if(t<0.85){ if(!m.hits) wrImpact(m,6); on.y=0; on.fr='down'; by.fr='special-1'; by.x=lerp(m.x0, m.x0+f*8, (t-0.42)/0.43); }
        else { by.fr='special-2'; on.fr='pinned';
          const k=Math.floor((t-0.85)/0.28); if(k>=0 && m.hits-1<=k && m.hits<8){ m.hits++; on.hp=Math.max(0,on.hp-4); on.flash=0.12; shake(2.5,0.15);
            burst(on.x+f*6, on.z-6, 7, ['#fff','#bfe6ff','#ff4fa8'], 45, 0.35); Snd.tone(140+m.hits*25,0.09,{type:'square',gain:0.06}); if(m.hits===4) wrBan('ARRRGH!','bad',0.6); }
        }
        if(t>3.0 || (t>1.4 && m.mash>=16)){ if(t<=3.0) wrBan('ESCAPED!','info',0.7); wrEndMove(); }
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
    o.face=-opp.face; o.z=opp.z+0.5; o.x=opp.x+opp.face*2;
    if(!opp.out){   // the pin (one wide pair sprite, or the two solo ones) slides clear of the ropes
      const dz=Math.min(0,172-opp.z); opp.z+=dz; o.z+=dz;   // back off the front ropes so they don't slice through it
      const G=WR.grapple&&WR.grapple['pin-'+o.who], f=G?G[0]:WR[opp.who].pinned&&WR[opp.who].pinned[0];
      const d=f ? wrFitShift({ox:f.ox-12, w:f.w+12}, opp.x, opp.z, opp.face, G?1.25:1) : 0;   // +room for the ref at his head
      opp.x+=d; o.x+=d;
    }
    // any downed wrestler can be pinned: the healthier he is, the fewer presses he needs and the likelier
    // he snaps out of it on his own at two
    const need=opp.hp<=0?45:Math.max(3,Math.round(3+30*Math.pow(1-opp.hp/100,2)));   // taps of A to kick out (45 = nearly hopeless)
    wr.pin={by:o, on:opp, t:0, n:0, need, wait:0, auto:opp.hp>0 && Math.random()<opp.hp/115};
    wr.ref.at=false;
  }
  function wrBreakPin(){
    const pn=wr.pin; wr.pin=null;
    wrSetSt(pn.by,'idle'); pn.by.x+=pn.on.face*7; wrClamp(pn.by);
    if(pn.on.st==='pinned'){ wrSetSt(pn.on,'down'); pn.on.downT=0.5; }
  }
  function wrUpdatePin(dt){
    const pn=wr.pin;
    if(pn.on.esc>=pn.need && pn.n<3 || pn.auto && pn.n>=2 && pn.t>=0.35+0.9+0.45){   // kick out!
      wrBan('KICK OUT!','info',0.9); wrThud();
      wrSetSt(pn.on,'getup'); pn.on.downT=0.35; wrBreakPin(); pn.by.kb=-pn.by.face*4; return;
    }
    pn.wait+=dt;
    if(!wr.ref.at && pn.wait<1.2) return;   // the count starts when the referee gets there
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
    wrSetSt(w,'victory'); w.y=0;
    duelWin=w.p; wrBan(msg,'good',3.2); Snd.play('win');
  }
  function wrUpdateOutside(dt){
    const outs=wr.w.filter(o=>o.out||o.st==='roll'&&!o.rOut);
    if(!outs.length || wr.pin || wr.move){ if(!outs.length){ wr.outT=0; wr.outNag=0; } return; }
    const before=Math.floor(wr.outT); wr.outT+=dt;
    if(wr.outT>=wr.outNag){ wrBan('GET BACK IN\nTHE RING!','info',1.4); wr.outNag+=4; }
    if(Math.floor(wr.outT)>before) Snd.tone(523,0.08,{gain:0.05});
    if(wr.outT>=10){
      if(outs.length===1){ const w=wr.w.find(o=>o!==outs[0]); wrWinMatch(w, `COUNT OUT!\n${w.p.hero.name} WINS!`); }
      else { wrBan('BOTH OF YOU,\nGET IN THERE!','info',1.4); wr.outT=0; wr.outNag=4;
        outs.forEach(o=>{ if(o.out&&o.st!=='roll'){ o.kb=0; o.y=0; const tz=clamp(o.z,WR_Z0,WR_Z1), [a,b]=wrBounds(tz); wrStartRoll(o, clamp(o.x,a+2,b-2), tz, false); } }); }
    }
  }
  // The referee wanders the ring away from the fight, faces it, and only hurries for pins.
  function wrRefPick(r){
    const [A,B]=wr.w, mx=(A.x+B.x)/2, mz=(A.z+B.z)/2;
    let best=null, bs=-1;
    for(let i=0;i<14;i++){
      const z=lerp(WR_Z0,WR_Z1-8,Math.random()), [a,b]=wrBounds(z), x=lerp(a+4,b-4,Math.random());
      const d=Math.min(...wr.w.map(o=>Math.hypot(o.x-x,(o.z-z)*1.6)));
      const s=Math.min(d,70)+Math.min(Math.hypot(x-mx,z-mz),80)*0.3-Math.hypot(x-r.x,z-r.z)*0.15;
      if(s>bs){ bs=s; best=[x,z]; }
    }
    r.tx=best[0]; r.tz=best[1]; r.wait=1.2+Math.random()*1.6;
  }
  function wrUpdateRef(dt){
    const r=wr.ref, [A,B]=wr.w; r.t+=dt;
    const mid=(A.x+B.x)/2, outW=wr.w.find(o=>o.out);
    let fr='idle', look=mid, fast=false, goal=null;
    if(wr.phase==='end'){
      const w=wr.winner, s=r.x<w.x?-1:1; goal=[w.x+s*13, w.out?(w.z<WR_BK?WR_Z0:WR_Z1-1):w.z-1]; look=w.x;
    } else if(wr.pin){
      const on=wr.pin.on, head=on.x-on.face*(WR_IMG.grapple?.["pin-"+wr.pin.by.who]?28:22); goal=[head-on.face*10, on.z-2]; fast=true; look=head;
    } else if(outW){
      goal=[outW.x, outW.z<WR_BK?WR_Z0:WR_Z1-1]; look=outW.x;
    }
    if(goal){
      goal[1]=clamp(goal[1],WR_Z0,WR_Z1); const [a,b]=wrBounds(goal[1]); goal[0]=clamp(goal[0],a,b);
      r.tx=goal[0]; r.tz=goal[1]; r.wait=0.5;
    } else {
      // too close to the action (or his spot got crowded): move on; otherwise idle a moment, then roam
      const near=wr.w.some(o=>!o.out&&Math.hypot(o.x-r.x,(o.z-r.z)*1.6)<24), spotNear=wr.w.some(o=>Math.hypot(o.x-r.tx,(o.z-r.tz)*1.6)<24);
      const there=Math.hypot(r.tx-r.x,r.tz-r.z)<1;
      if(there) r.wait-=dt;
      if(near||spotNear||(there&&r.wait<=0)) wrRefPick(r);
    }
    const ddx=r.tx-r.x, ddz=r.tz-r.z, d=Math.hypot(ddx,ddz), sp=(fast?95:30)*dt;
    if(d>0.6){ const k=Math.min(1,sp/d); r.x+=ddx*k; r.z+=ddz*k; fr='walk'; r.dz=Math.abs(ddz)>Math.abs(ddx)*1.5?Math.sign(ddz):0;
      if(Math.abs(ddx)>3) r.face=ddx>0?1:-1; }   // turn only for a real sideways walk, so he never flickers
    else {
      r.dz=0; if(Math.abs(look-r.x)>6) r.face=look>=r.x?1:-1;
      if(wr.phase==='end') fr='raise';
      else if(wr.pin){ r.at=true; const t=wr.pin.t, k=t<0.35?0:Math.floor((t-0.35)/0.9)+1, next=0.35+0.9*k, last=next-0.9;
        fr=(k>0&&t-last<0.15)?'count-3':(next-t<0.3?'count-2':'count-1'); }
      else if(outW) fr='point';
    }
    r.fr=fr;
  }
  function wrestleFinish(){
    const w=wr.winner.p; HERO=w.hero; showEnding(); miniEndTitle(w);
  }
  // ---------- drawing ----------
  function wrWalkKey(art,o){   // up/down walking views, when that art exists
    if(o.dz && !o.dx){ const k=o.dz<0?'walk-up':'walk-down'; if(art[k]) return k; }
    return 'walk';
  }
  function wrFrame(o){
    const t=o.t, K=(k,i=0)=>[k,i];
    switch(o.st){
      case 'move': return K(o.fr||'idle');
      case 'walk': return K(wrWalkKey(WR_IMG[o.who],o), Math.floor(gameTime*7)%4);
      case 'run': return K('run', Math.floor(gameTime*12)%4);
      case 'punch': return K('punch', t<0.06||t>0.2?0:1);
      case 'kick': return K('kick', t<0.14||t>0.36?0:1);
      case 'runhit': return K('punch', t<0.04?0:1);
      case 'dropkick': return K('kick', 1);
      case 'jump': return o.jk?K('kick',1):K('climb');
      case 'climb': return K('climb');
      case 'perch': return K('perch');
      case 'leap': return K(o.lk);
      case 'roll': {   // 3-frame roll art: side (mirrored by face), toward the camera, or away from it
        const dx=o.rx1-o.rx0, dz=o.rz1-o.rz0, k=Math.abs(dz)>Math.abs(dx)?(dz>0?'rollfront':'rollback'):'rollside';
        return WR_IMG[o.who][k] ? K(k, Math.min(2, Math.floor(wrRollU(o)*3))) : K('roll');
      }
      case 'hit': return K('hit');
      case 'fall': return K('fall');
      case 'down': return K('down');
      case 'getup': return K('getup');
      case 'lockup': return K('lockup');
      case 'pin': return K('pin');
      case 'pinned': return K('pinned');
      case 'taunt': return K('taunt');
      case 'victory': return K('victory');
      default: return K('idle', Math.floor(gameTime*2.2)%2);
    }
  }
  function wrSprite(art, key, i, x, z, y, face, flash, blood, seed, sc=1){
    const fs=art[key]||art.idle, f=fs[Math.min(i,fs.length-1)]||fs[0]; if(!imgReady(f.img)) return;
    const src=blood>0&&f.hx!=null?wrBloodied(f,blood,seed||0):f.img;
    ctx.save(); ctx.translate(Math.round(x*2)/2, Math.round((z-y)*2)/2); if(face<0) ctx.scale(-1,1); if(sc!==1) ctx.scale(sc,sc);
    ctx.drawImage(src, 0, 0, src.width, src.height, f.ox, f.oy, f.w, f.h);
    if(flash>0){ ctx.globalCompositeOperation='lighter'; ctx.globalAlpha=0.55; ctx.drawImage(src, 0, 0, src.width, src.height, f.ox, f.oy, f.w, f.h); }
    ctx.restore();
  }
  // ---------- blood ----------
  // Face blood builds as health drops: red spots painted over the head (only on the sprite's own pixels),
  // in the same places every frame. Hits spray a few drops that land on the mat.
  const WR_SPOTS=(()=>{ let r=7; const rnd=()=>((r=(r*16807)%2147483647)/2147483647); const out=[];
    for(let i=0;i<28;i++){ const a=rnd()*Math.PI*2, d=Math.sqrt(rnd())*0.85; out.push([Math.cos(a)*d, Math.sin(a)*d*0.8-0.1, 0.45+rnd()*0.55, rnd()]); }
    return out; })();
  const WR_BC=document.createElement('canvas'), wrBx=WR_BC.getContext('2d');
  function wrBloodied(f, amt, seed){
    const img=f.img, W=img.naturalWidth||img.width, H=img.naturalHeight||img.height, k=W/f.w;
    WR_BC.width=W; WR_BC.height=H;   // resizing also clears it
    wrBx.globalCompositeOperation='source-over'; wrBx.drawImage(img,0,0);
    wrBx.globalCompositeOperation='source-atop';
    const up=f.hy<-25||f.big;   // upright: the head point is the top of the head, so move down onto the face
    const cx=(f.hx-f.ox+(up&&!f.big?1:0))*k, cy=(f.hy-f.oy+(f.big?4.5:up?3:0))*k, R=(f.big?4.2:3.2)*k, n=Math.round(amt*14);
    for(let j=0;j<n;j++){
      const [u,v,r,c]=WR_SPOTS[(j+seed*9)%WR_SPOTS.length], px=cx+u*R, py=cy+v*R, rr=r*k*(0.7+amt*0.5);
      wrBx.fillStyle=c<0.4?'#7a0a10':c<0.8?'#a8121c':'#c8222a';
      wrBx.beginPath(); wrBx.arc(px,py,rr,0,Math.PI*2); wrBx.fill();
      if(up && c>0.55 && amt>0.35){ const L=(1+amt*3)*k*c; wrBx.fillRect(px-rr*0.45, py, rr*0.9, L); }   // runs down the face
    }
    return WR_BC;
  }
  function wrBleed(o, dir, n){
    const hx=o.x+(o.face>0?1:-1)*0.5, hy=o.z-o.y-37;
    burst(hx, hy, n, ['#a8121c','#c8222a','#7a0a10'], 38, 0.45);
    for(let i=0;i<Math.ceil(n/3);i++){
      if(wr.drops.length>48) wr.drops.shift();
      wr.drops.push({x:o.x+dir*(4+Math.random()*10), z:o.z+(Math.random()*4-2), r:0.6+Math.random()*1.1, c:Math.random()<0.5?'#7a0a10':'#94101a'});
    }
  }
  const wrBloodAmt=o=>clamp((85-o.hp)/70,0,1);
  function wrShadow(x,z,w){ ctx.fillStyle='rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, z, w, 2, 0, 0, Math.PI*2); ctx.fill(); }
  function wrDrawWrestler(o){
    const [k,i]=wrFrame(o), flat=['down','pinned','fall','held','thrown-air','thrown-land','roll','dive','elbowdrop','special-1'].includes(k);
    if(o.st!=='perch'&&o.st!=='climb') wrShadow(o.x, o.z, flat?12:8);
    wrSprite(WR_IMG[o.who], k, i, o.x, o.z, o.y, o.face, o.flash, k==='walk-up'||k==='rollback'?0:wrBloodAmt(o), o.who==='brett'?1:0);   // no face to bleed on from behind
  }
  // Combined sprites for two wrestlers tangled together; frames 1-2 alternate every 175 ms.
  //  lockup: Hogan is on the left in the art, so mirror it when Brett is on the left.
  //  pin: art named for the pinner, pinned wrestler's head on the left (as in his solo 'pinned' frame).
  function wrPair(){
    const G=WR_IMG.grapple||{}, [A,B]=wr.w;
    if(wr.pin && wr.pin.by.st==='pin' && wr.pin.on.st==='pinned'){
      const {by,on}=wr.pin, key='pin-'+by.who;
      if(G[key]&&G[key].length) return {key, x:on.x, z:on.z+0.5, face:on.face, w:30, sc:1.25, flash:Math.max(A.flash,B.flash)};
    }
    const mv=wr.move;
    if(mv && mv.kind==='leglock' && mv.t>=0.85){
      const key='leglock-'+mv.by.who;   // victim's head on the left in the art, the hold on the right
      if(G[key]&&G[key].length) return {key, x:(mv.by.x+mv.on.x)/2, z:mv.by.z+0.5, face:-mv.by.face, w:28, sc:1.1, flash:mv.on.flash>0?mv.on.flash:0};
    }
    if(G['grapple-lockup']&&G['grapple-lockup'].length && wrFrame(A)[0]==='lockup' && wrFrame(B)[0]==='lockup'){
      const hog=wr.w.find(o=>o.who==='hogan'), bre=wr.w.find(o=>o.who==='brett');
      if(hog&&bre) return {key:'grapple-lockup', x:(A.x+B.x)/2, z:Math.max(A.z,B.z), face:hog.x<=bre.x?1:-1, w:20, flash:Math.max(A.flash,B.flash)};
    }
    return null;
  }
  function wrDrawPair(pr){
    wrShadow(pr.x, pr.z, pr.w);
    const fs=WR_IMG.grapple[pr.key], i=Math.floor(gameTime/0.175)%fs.length;
    wrSprite(WR_IMG.grapple, pr.key, i, pr.x, pr.z, 0, pr.face, pr.flash, 0, 0, pr.sc||1);   // the pin / leg-lock art is drawn a bit smaller than the solo sprites
  }
  function wrDrawRef(){
    const r=wr.ref, art=WR_IMG.ref;
    let key=r.fr, i=0;
    if(key==='walk'){ i=Math.floor(gameTime*6)%4; if(r.dz){ const k=r.dz<0?'walk-up':'walk-down'; if(art[k]) key=k; } }
    else if(key.startsWith('count')){ i=+key.slice(-1)-1; key='count'; }
    wrShadow(r.x, r.z, 7); wrSprite(art, key, i, r.x, r.z, 0, r.face, 0);
  }
  // 1 = drawn in front of the front ropes (outside at the front, up on a corner, rolling under the front rope)
  const wrRollU=o=>Math.min(1,o.t/0.55);
  // behind the ring (drawn before it): outside with z < WR_BK, or the far half of a roll out the back / in from behind
  const wrBehind=o=>o.z<WR_BK && (o.st==='roll' ? (o.rOut ? wrRollU(o)>0.5 : wrRollU(o)<0.5) && Math.min(o.rz0,o.rz1)<WR_Z0-1 : o.out);
  const wrFront=o=>!wrBehind(o) && ((o.out&&o.z>=190)||(o.st==='roll'&&Math.max(o.rz0,o.rz1)>=200)||((o.st==='climb'||o.st==='perch')&&!o.corner.back)||(o.st==='leap'&&o.t<0.2)||(o.st==='fall'&&o.fy0>8&&o.t<0.2));
  function wrDrawRope(k){ const r=WR_IMG.ropes[k]; if(r && imgReady(r.img)) ctx.drawImage(r.img, r.x, WR_TOP+r.y, r.w, r.h); }
  // a side rope runs from the back turnbuckle to the front one, so it's drawn in 1px columns, each at the depth of
  // that bit of rope, sorted in with the wrestlers (in front of anyone further back, behind anyone nearer)
  function wrRopeCols(k){
    const r=WR_IMG.ropes[k]; if(!r || !imgReady(r.img)) return [];
    const [xb,xf]=k==='left'?[72,56.4]:[184,199.6], n=Math.ceil(r.w), sc=r.img.width/r.w, out=[];
    for(let i=0;i<n;i++){
      const x=r.x+i, u=clamp((x+0.5-xb)/(xf-xb),0,1);
      out.push({z:lerp(136.9,190.2,u), d:()=>ctx.drawImage(r.img, i*sc, 0, sc, r.img.height, x, WR_TOP+r.y, 1, r.h)});
    }
    return out;
  }
  function drawWrestle(){
    const sx=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0, sy=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0;
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,sx*RENDER_SCALE,sy*RENDER_SCALE);
    const ar=WR_IMG.arena;
    if(imgReady(ar)) ctx.drawImage(ar, 0, WR_TOP, 256, 192);
    // locked up: one combined sprite of the pair replaces both wrestlers
    const pair=wrPair(), solo=pair?[]:wr.w, pairFront=pair&&wr.w.some(wrFront), pairBack=pair&&!pairFront&&wr.w.some(wrBehind);
    // floor -> anyone behind the ring -> the ring (it hides their legs) -> the ring's own contents
    solo.filter(wrBehind).sort((a,b)=>a.z-b.z).forEach(wrDrawWrestler); if(pairBack) wrDrawPair(pair);
    const rg=WR_IMG.ring; if(imgReady(rg.img)) ctx.drawImage(rg.img, rg.x, WR_TOP+rg.y, rg.w, rg.h);
    wrDrawRope('back');
    for(const d of wr.drops){ ctx.fillStyle=d.c; ctx.beginPath(); ctx.ellipse(d.x, d.z, d.r*1.4, d.r*0.6, 0, 0, Math.PI*2); ctx.fill(); }   // blood on the mat / floor
    const ins=[...solo.filter(o=>!wrFront(o)&&!wrBehind(o)).map(o=>({z:o.z+(o.st==='pin'?0.5:0), d:()=>wrDrawWrestler(o)})), {z:wr.ref.z, d:wrDrawRef}, ...wrRopeCols('left'), ...wrRopeCols('right')];
    if(pair&&!pairFront&&!pairBack) ins.push({z:pair.z, d:()=>wrDrawPair(pair)});
    ins.sort((a,b)=>a.z-b.z).forEach(e=>e.d());
    wrDrawRope('front');
    if(pairFront) wrDrawPair(pair);
    solo.filter(wrFront).sort((a,b)=>a.z-b.z).forEach(wrDrawWrestler);
    drawFX();
    if(wr.pin){ const n=wr.pin.n; if(n) text(String(n), 128, 104, {size:24, align:'center', color:'#fff3c4'}); }
    if(wr.outT>0 && wr.phase==='fight') text(String(Math.min(10,Math.floor(wr.outT)+1)), 128, 104, {size:24, align:'center', color:'#ffd23a'});
    // HUD
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,0,0);
    ctx.fillStyle='#0d0b08'; ctx.fillRect(0,0,256,WR_TOP);
    ctx.fillStyle='#2a2118'; ctx.fillRect(0,WR_TOP-2,256,2);
    wr.w.forEach((o,k)=>{
      const right=k===1, fx=right?222:6;
      const face=o.p.hero._wrFace||(o.p.hero._wrFace=mkImg(o.p.hero.face));
      ctx.fillStyle=TAG_COL[k]; ctx.fillRect(fx-1,7,30,30); ctx.fillStyle='#1d2f8a'; ctx.fillRect(fx,8,28,28);
      if(imgReady(face)) ctx.drawImage(face, fx, 8, 28, 28);
      text(`${pTagI(k)} ${o.p.hero.name}`, right?216:40, 9, {align:right?'right':'left', color:TAG_COL[k]});
      const bx=right?140:40, bw=76, fill=Math.round(bw*o.hp/100);
      ctx.fillStyle='#000'; ctx.fillRect(bx-1,22,bw+2,10); ctx.fillStyle='#5a1208'; ctx.fillRect(bx,23,bw,8);
      ctx.fillStyle=o.hp>30?'#ffd23a':(Math.floor(gameTime*6)%2?'#ff3a1a':'#ffd23a');
      ctx.fillRect(right?bx+bw-fill:bx, 23, fill, 8);
      ctx.fillStyle='rgba(255,255,255,.35)'; ctx.fillRect(right?bx+bw-fill:bx, 23, fill, 2);
    });
    text('VS', 128, 22, {align:'center', color:'#fff3c4'});
    if(wr.pin && wr.pin.on.st==='pinned' && wr.phase==='fight'){   // kick-out meter for the pinned wrestler
      const pn=wr.pin, i=wr.w.indexOf(pn.on), k=clamp(pn.on.esc/pn.need,0,1);
      ctx.fillStyle='#000'; ctx.fillRect(87,37,82,8); ctx.fillStyle='#3a2f22'; ctx.fillRect(88,38,80,6);
      ctx.fillStyle=TAG_COL[i]; const wpx=Math.round(80*k); if(i===0) ctx.fillRect(88,38,wpx,6); else ctx.fillRect(168-wpx,38,wpx,6);
      if(Math.floor(gameTime*8)%2 && !P[i].cpu) text(`${i+1}P TAP A!`, 128, 28, {align:'center', color:'#fff'});
    }
    if(wr.lock){   // mash meter
      const L=wr.lock, k=clamp(0.5+(L.a-L.d)*0.06,0.05,0.95);
      ctx.fillStyle='#000'; ctx.fillRect(87,37,82,8); ctx.fillStyle=TAG_COL[wr.w.indexOf(L.on)]; ctx.fillRect(88,38,80,6);
      ctx.fillStyle=TAG_COL[wr.w.indexOf(L.by)]; const wpx=Math.round(80*k); if(L.by===wr.w[0]) ctx.fillRect(88,38,wpx,6); else ctx.fillRect(168-wpx,38,wpx,6);
      if(Math.floor(gameTime*8)%2) text('MASH!', 128, 28, {align:'center', color:'#fff'});
    }
    // intro: splash, two pages of controls, then ready up
    if(wr.phase==='intro'){
      ctx.fillStyle='rgba(9,8,6,.8)'; ctx.fillRect(0,WR_TOP,256,192);
      const pg=wr.page||0, blink=Math.floor(gameTime*2.5)%2===0, gold='#e8b923', cream='#fff3c4';
      const names=()=>{ text(P[0].hero.name, 70, 156, {align:'center', color:TAG_COL[0]}); text('VS', 128, 156, {align:'center', color:cream}); text(P[1].hero.name, 186, 156, {align:'center', color:TAG_COL[1]}); };
      if(pg===0){
        const lg=WR_IMG.logo, s=Math.min(1,wr.t/0.35);
        if(imgReady(lg.img)){ const w=lg.w*0.8*(0.6+0.4*s), h=lg.h*0.8*(0.6+0.4*s); ctx.globalAlpha=s; ctx.drawImage(lg.img, 128-w/2, 54, w, h); ctx.globalAlpha=1; }
        if(wr.t>0.6) names();
        if(wr.t>0.9 && blink) text('PRESS A', 128, 200, {align:'center', color:cream});
      } else if(pg<3){
        const page=pg===1
          ? ['CONTROLS', ['B = PUNCH','A = KICK','A + B = JUMP KICK','TAP TAP LEFT/RIGHT = RUN','RUNNING + B = CLOTHESLINE','RUNNING + A = DROPKICK','PUSH INTO ROPES = ROLL OUT/IN']]
          : ['MOVES', ['A UP CLOSE = GRAPPLE','MASH A/B TO WIN THE LOCKUP','NO DIRECTION = BODY SLAM','HOLD TOWARD = SUPLEX','HOLD UP/DOWN = SIGNATURE','A IN A CORNER = CLIMB','A BY A DOWNED FOE = PIN','PINNED? TAP A TO KICK OUT!']];
        text(page[0], 128, 60, {size:16, align:'center', color:cream});
        page[1].forEach((l,n)=>text(l, 128, 88+n*16, {align:'center', color:n%2?'#fff':gold}));
        text(`${pg}/2`, 248, 222, {align:'right', color:'#8a7a5a'});
        if(wr.t>0.35 && blink) text('PRESS A', 128, 214, {align:'center', color:cream});
      } else {
        text('GET READY!', 128, 70, {size:16, align:'center', color:cream});
        names();
        wr.w.forEach((o,i)=>{ const x=i?186:70, r=wr.ready&&wr.ready[i];
          if(r) text('READY!', x, 176, {align:'center', color:'#7dff7a'}); else if(blink) text('PRESS A', x, 176, {align:'center', color:gold}); });
        if(wr.ready&&wr.ready.every(Boolean)) text("IT'S GO TIME!", 128, 204, {align:'center', color:'#ffd23a'});
      }
    }
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,0,HUD_H*RENDER_SCALE);
    drawBanner();
  }
