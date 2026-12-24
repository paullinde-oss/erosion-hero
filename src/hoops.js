  // =====================================================================
  //  3PT SHOWDOWN: Mike vs Obama three-point contest (Mini Games, or pick the two of them in 2 players).
  //  5 racks round the arc, 5 balls each; the last ball on every rack is the money ball (2 points, the rest 1).
  //  60 seconds a turn, two turns each, most points wins; a tie goes to sudden death, one rack each.
  //  A = jump (he's already holding the next ball), A again at the top of the jump = shoot. The meter beside
  //  him rises and falls with the jump: green at the very top = swish, yellow = good, red = early / late.
  //  Art: src/hoops_sprites.js (tools/pack_hoops.py). The arena is drawn 256x256 from the top of the screen:
  //  rim at (128,49). Names here all start with hp/hoops: this file shares the game's scope (build.py checks).
  // =====================================================================
  const HP=(typeof HOOPS_SRC!=='undefined')?HOOPS_SRC:null;
  const HP_IMG={};
  let hoops=false, hp=null;
  const isHoopsPair=()=>!!HP && P.length===2 && [P[0].hero.id,P[1].hero.id].sort().join()==='mike,obama';
  function hpArt(){
    if(HP_IMG.ready) return HP_IMG;
    const fr=f=>({...f, src:undefined, msrc:undefined, img:mkImg(f.src), mimg:f.msrc?mkImg(f.msrc):null});   // mimg: the same frame holding the money ball
    for(const who of ['mike','obama']){ HP_IMG[who]={}; for(const k in HP[who]){ const v=HP[who][k]; HP_IMG[who][k]=Array.isArray(v)?v.map(fr):fr(v); } }
    for(const k of ['ball','money','net']) HP_IMG[k]=HP[k].map(fr);
    HP_IMG.rack=fr(HP.rack); HP_IMG.arena=mkImg(HP.arena);
    HP_IMG.ready=true; return HP_IMG;
  }
  // shooting spots (feet), the view of him from behind half court, and where that spot's rack stands
  const HP_SPOTS=[   // feet just behind the 3-point line (measured off the court art: shoes ~1.5 px clear of the line)
    {x:28.5,y:97,  view:'side',            rx:20,  ry:127},
    {x:38,  y:138, view:'threequarter',    rx:22,  ry:166},
    {x:128, y:158, view:'behind',          rx:92,  ry:170},
    {x:218, y:138, view:'threequarter_l',  rx:234, ry:166},
    {x:227.5,y:97, view:'side_l',          rx:236, ry:127}];
  const HP_RIM={x:128, y:48.5, r:5.5}, HP_FLOOR=84;   // rim centre; the hoop sprite is drawn from HP_RIM.y-2 (the arena art has no hoop)
  const HP_RACK=1.45, HP_RACK_BALL=7;   // rack drawn bigger than the art's 26 px so its balls match the one in his hands
  const HP_TURN=60, HP_SD_TURN=20;            // seconds: a turn, a sudden-death rack
  const HP_DIP=0.09, HP_AIR=0.62, HP_APEX=0.31, HP_LAND=0.13, HP_GRAB=0.17, HP_WALK=0.72;
  const HP_PERFECT=0.022, HP_GOOD=0.05, HP_OK=0.085;   // seconds off the top of the jump
  // every jump is a little quicker or slower (so it can't be shot on rhythm alone: watch the meter);
  // the money ball's window is tighter still
  const hpJump=money=>{ const air=0.5+Math.random()*0.16; return {air, apex:air/2, win:money?0.8:1}; };
  const hpScale=y=>1.0+clamp((y-112)/54,0,1)*0.14;   // nearer the camera = a bit bigger
  const hpSnd={
    swish:()=>{ Snd.noise(0.18,{gain:0.12,filter:'bandpass',freq:3200}); setTimeout(()=>Snd.noise(0.5,{gain:0.07,freq:1400}),120); },
    rim:()=>{ Snd.tone(520,0.12,{type:'square',gain:0.05,slide:380}); Snd.tone(1040,0.08,{type:'triangle',gain:0.04}); },
    board:()=>{ Snd.noise(0.08,{gain:0.16,freq:500}); Snd.tone(140,0.1,{type:'triangle',gain:0.1}); },
    bounce:()=>Snd.tone(110,0.07,{type:'triangle',gain:0.08,slide:80}),
    jump:()=>Snd.tone(300,0.06,{type:'square',gain:0.03,slide:420}),
    buzzer:()=>{ Snd.tone(196,0.7,{type:'square',gain:0.06}); Snd.tone(207,0.7,{type:'square',gain:0.04}); },
    money:()=>[0,90,180].forEach((d,i)=>setTimeout(()=>Snd.tone([784,988,1319][i],0.12,{type:'square',gain:0.05}),d)),
  };
  function startHoops(){
    hpArt(); startSound(); duel=true; coop=true; hoops=true;
    basins=[]; obstacles=[]; stakes=[]; particles=[]; popups=[]; banner=null; duelWin=null;
    hp={phase:'intro', page:0, t:0, ready:[false,false], prev:[{},{}],
      order:[0,1,0,1], turnIdx:0, sd:0,                       // whose turn, in order; sudden-death racks played
      pts:[[],[]],                                          // points per turn, per player
      res:null, racks:null, sh:null, balls:[], netT:-1, timer:HP_TURN, endT:0, react:[null,null], winner:null, winT:0};
    P.forEach(p=>{ p.lives=1; p.inv=0; p.out=false; p.ai=null; });
    score=0; lives=0;
    hideAll(); state='PLAYING';
    Snd.play('hoops');
  }
  const hpBan=(t,k,d)=>{ showBanner(t,k,d); banner.y=0.3; };
  function hpIn(i){
    const h=(P[i]&&P[i].raw)||{}, prev=hp.prev[i], e={};
    const cur={a:!!(h.action||h.wa), b:!!(h.back||h.wb)};
    for(const k in cur){ e[k]=cur[k]&&!prev[k]; prev[k]=cur[k]; }
    return e;
  }
  const hpWho=i=>P[i].hero.id==='obama'?'obama':'mike';
  const hpSd=()=>hp.turnIdx>=4;
  // ---------- turns ----------
  function hpStartTurn(){
    const i=hpSd()?(hp.turnIdx%2):hp.order[hp.turnIdx], sd=hpSd();
    hp.cur=i; hp.timer=sd?HP_SD_TURN:HP_TURN;
    hp.racks=sd?[0,0,5,0,0]:[5,5,5,5,5];
    hp.res=[]; hp.balls=[]; hp.react=[null,null]; hp.say=null; hp.talkN=0;
    const s0=sd?2:0, sp=HP_SPOTS[s0];
    hp.sh={spot:s0, st:'ready', t:0, x:sp.x, y:sp.y, holding:false, idx:0, rel:false, relT:0, lastSpot:sd?2:4, air:0.58, apex:0.29, win:1};
    hp.phase='turnIntro'; hp.t=0;
    const round=sd?'SUDDEN DEATH':`ROUND ${hp.turnIdx<2?1:2}`;
    hpBan(`${round}\n${pTagI(i)} ${P[i].hero.name}`,'info',1.6);
  }
  function hpEndTurn(){
    const i=hp.cur, pts=hp.res.reduce((s,r)=>s+(r.made?(r.money?2:1):0),0);
    hp.pts[i].push(pts);
    hp.phase='turnEnd'; hp.t=0;
    hp.react[i]={k:pts>=15?1:pts>=8?0:3, t:2.4};
    hpSnd.buzzer();
    hpBan(`${P[i].hero.name}\n${pts} POINT${pts===1?'':'S'}`, pts>=12?'good':'info', 1.8);
  }
  const hpTotal=i=>hp.pts[i].reduce((a,b)=>a+b,0);
  function hpNextTurn(){
    hp.turnIdx++;
    if(hp.turnIdx>=4 && hp.turnIdx%2===0){   // both have had the same number of turns: is there a winner?
      const a=hpTotal(0), b=hpTotal(1);
      if(a!==b){ hpWin(a>b?0:1); return; }
      if(hp.turnIdx===4) hpBan('TIE GAME!\nSUDDEN DEATH','good',1.8);
    }
    hpStartTurn();
  }
  function hpWin(i){
    hp.phase='end'; hp.winner=i; hp.winT=3.6; hp.t=0;
    hp.react[i]={k:1, t:99}; hp.react[1-i]={k:2, t:99};
    duelWin=P[i]; hpBan(`${P[i].hero.name}\nWINS!`,'good',3.2); Snd.play('win');
  }
  function hoopsFinish(){ const w=P[hp.winner]; HERO=w.hero; showEnding(); miniEndTitle(w); }
  // ---------- the shooter ----------
  function hpFrameKey(sh){
    const st=sh.st, t=sh.t;
    if(st==='walk') return null;
    if(st==='grab'||st==='dip') return 2;
    if(st==='air') return sh.rel ? (t-sh.relT<0.12?5:6) : (t<sh.air*0.26?3:4);
    if(st==='land') return 7;
    return 1;   // ready / idle / done: standing, ball in his hands
  }
  function hpRelease(auto){
    const sh=hp.sh, sp=HP_SPOTS[sh.spot], f=HP_IMG[hpWho(hp.cur)][sp.view][4], s=hpScale(sh.y);
    const off=sh.t-sh.apex, a=Math.abs(off)/sh.win;
    const q=auto?'bad':a<=HP_PERFECT?'perfect':a<=HP_GOOD?'good':a<=HP_OK?'ok':'bad';
    const r=Math.random();
    let out;
    if(q==='perfect'){ out='swish'; sh.rackPerf=(sh.rackPerf||0)+1; }
    else if(q==='good') out=r<0.15?'swish':r<0.45?'rimin':'rimout';
    else if(q==='ok') out=r<0.2?'rimin':'rimout';
    else out=r<0.03?'rimin':(off<0?'short':'long');
    sh.rel=true; sh.relT=sh.t; sh.holding=false;
    const sx=sh.x+(f.bx||0)*s, sy=sh.y+(f.by||-40)*s;
    const side=(Math.random()<0.5?-1:1);
    const tx=out==='swish'?HP_RIM.x:out==='short'?HP_RIM.x+side*Math.random()*4:out==='long'?HP_RIM.x+side*Math.random()*3:HP_RIM.x+side*HP_RIM.r*0.85;
    const ty=out==='short'?HP_RIM.y+9:out==='long'?HP_RIM.y-9:HP_RIM.y;
    const dist=Math.hypot(tx-sx, ty-sy);
    const res={made:out==='swish'||out==='rimin', money:sh.idx===4, done:false}; hp.res.push(res);
    hp.balls.push({r:res, out, money:sh.idx===4, x:sx, y:sy, x0:sx, y0:sy, x1:tx, y1:ty, side, u:0, dur:0.72+dist/420, arc:30+dist*0.18, ph:'fly', t:0,
      size0:(f.br||3.6)*2*s, vx:0, vy:0, bounces:0, spin:Math.random()*4, alpha:1,
      talk:q!=='perfect'?null:sh.idx===4&&sh.rackPerf===5?'rack':Math.random()<0.2?'shot':null});   // trash talk once it drops
    const lab={perfect:['PERFECT!','#7dff7a'], good:['GOOD','#ffd23a'], ok:[off<0?'EARLY':'LATE','#ff9a3a'], bad:[auto?'TOO LATE!':off<0?'TOO EARLY':'TOO LATE','#ff4a3a']}[q];
    popup(clamp(sh.x,40,216), sh.y-50*s, lab[0], lab[1]);
    Snd.tone(q==='perfect'?880:q==='bad'?220:520,0.06,{type:'square',gain:0.04});
  }
  function hpUpdateShooter(dt, e){
    const sh=hp.sh; sh.t+=dt;
    const timeUp=hp.timer<=0;
    switch(sh.st){
      case 'ready': if(hp.phase==='shoot') { sh.st='grab'; sh.t=0; } break;
      case 'grab':
        if(timeUp){ sh.st='done'; break; }
        if(sh.t>=HP_GRAB){ sh.idx=5-hp.racks[sh.spot]; if(sh.idx===0) sh.rackPerf=0; hp.racks[sh.spot]--; sh.holding=true; sh.st='idle'; sh.t=0; }
        break;
      case 'idle':
        if(timeUp){ sh.st='done'; break; }
        if(e.a){ sh.st='dip'; sh.t=0; }
        break;
      case 'dip': if(sh.t>=HP_DIP){ sh.st='air'; sh.t=0; sh.rel=false; Object.assign(sh, hpJump(sh.idx===4)); hpSnd.jump(); } break;
      case 'air':
        if(!sh.rel && e.a) hpRelease(false);
        if(!sh.rel && sh.t>=sh.air-0.04) hpRelease(true);
        if(sh.t>=sh.air){ sh.st='land'; sh.t=0; }
        break;
      case 'land':
        if(sh.t>=HP_LAND){
          sh.t=0;
          if(timeUp) sh.st='done';
          else if(hp.racks[sh.spot]>0) sh.st='grab';
          else if(sh.spot<sh.lastSpot){ sh.st='walk'; sh.from=sh.spot; sh.spot++; }
          else sh.st='done';
        }
        break;
      case 'walk': {
        const a=HP_SPOTS[sh.from], b=HP_SPOTS[sh.spot], u=Math.min(1,sh.t/HP_WALK);
        sh.x=a.x+(b.x-a.x)*u; sh.y=a.y+(b.y-a.y)*u;
        if(timeUp){ sh.st='done'; break; }
        if(u>=1){ sh.st='grab'; sh.t=0; }
        break;
      }
    }
  }
  // ---------- the ball ----------
  // ---------- trash talk: a perfect rack always, now and then on a perfect shot; 2 a turn at most ----------
  const HP_TALK={
    mike:{rack:["FIVE FOR FIVE.\nTAKE NOTES, MR. PRESIDENT.","RACK'S EMPTY.\nSO IS YOUR SCOREBOARD.","CLEAN SWEEP.\nLIKE A FRESH SILT FENCE."],
      shot:["NOTHING BUT NET,\nMR. PRESIDENT.","YOU MIGHT WANT\nTO VETO THAT ONE.","SIX RINGS.\nYOU GOT A DESK.","KEEP CAMPAIGNING.\nI'LL KEEP SCORING.","PUT THAT ONE IN\nYOUR LIBRARY.","SILT FENCE COULDN'T\nSTOP THAT ONE.","IS THIS A PRESS\nCONFERENCE OR A GAME?"]},
    obama:{rack:["FIVE FOR FIVE.\nTHAT'S A MANDATE.","LET ME BE CLEAR:\nTHAT RACK IS DONE.","A LANDSLIDE, MIKE.\nLOOK IT UP."],
      shot:["LET ME BE CLEAR:\nTHAT WAS A SWISH.","YES WE CAN.\nAND YES I DID.","THAT SHOT HAD\nBIPARTISAN SUPPORT.","THE STATE OF MY\nJUMPER IS STRONG.","CALL IT AN\nEXECUTIVE ORDER.","CHANGE YOU CAN\nWATCH GO IN.","I'VE BEEN PRACTICING\nSINCE THE PRIMARIES."]},
  };
  function hpTalk(kind){
    // a perfect rack always gets its line (cutting in on a bubble); a random one only if none has been said yet this turn
    if(hp.talkN>=2 || (kind==='shot' && (hp.talkN>=1 || (hp.say && hp.say.t>0)))) return;
    const pool=HP_TALK[hpWho(hp.cur)][kind], used=hp.used||(hp.used=new Set());
    const left=pool.filter(l=>!used.has(l)), line=(left.length?left:pool)[Math.floor(Math.random()*(left.length||pool.length))];
    used.add(line); hp.say={text:line, t:2.4}; hp.talkN++;
    hp.react[1-hp.cur]={k:2, t:1.4};   // the other one: hands on head
    [0,70,140].forEach((d,i)=>setTimeout(()=>Snd.tone([520,660,590][i],0.05,{type:'square',gain:0.03}),d));
  }
  function hpScore(b){
    b.r.done=true; hp.netT=0;
    const pts=b.money?2:1;
    popup(HP_RIM.x, HP_RIM.y-12, '+'+pts, b.money?'#7fd0ff':'#ffd23a');
    hpSnd.swish(); if(b.money) hpSnd.money();
    burst(HP_RIM.x, HP_RIM.y+6, b.money?14:7, b.money?['#fff','#e03a3a','#3a6ae0']:['#fff','#ffd23a'], 40, 0.5);
    const w=1-hp.cur; if(b.money && !hp.react[w]) hp.react[w]={k:2, t:0.9};
    if(b.talk) hpTalk(b.talk);
  }
  function hpUpdateBalls(dt){
    for(const b of hp.balls){
      b.t+=dt; b.spin+=dt*14;
      if(b.ph==='fly'){
        b.u=Math.min(1,b.t/b.dur);
        b.x=b.x0+(b.x1-b.x0)*b.u; b.y=b.y0+(b.y1-b.y0)*b.u-b.arc*4*b.u*(1-b.u);
        if(b.u>=1){
          b.t=0;
          if(b.out==='swish'){ b.ph='drop'; hpScore(b); }
          else if(b.out==='rimin'){ b.ph='roll'; hpSnd.rim(); }
          else if(b.out==='rimout'){ b.ph='loose'; b.vx=b.side*(28+Math.random()*20); b.vy=-38-Math.random()*20; hpSnd.rim(); }
          else if(b.out==='long'){ b.ph='loose'; b.vx=(Math.random()-0.5)*30; b.vy=8; hpSnd.board(); }
          else { b.ph='loose'; b.vx=(Math.random()-0.5)*10; b.vy=30; }
        }
      } else if(b.ph==='roll'){   // on the rim: a little hop, then in
        const u=Math.min(1,b.t/0.32);
        b.x=HP_RIM.x+(b.x1-HP_RIM.x)*(1-u); b.y=HP_RIM.y-6*Math.sin(Math.PI*u);
        if(u>=1){ b.ph='drop'; b.t=0; hpScore(b); }
      } else if(b.ph==='drop'){   // through the net, then down to the floor
        b.y+=dt*(30+b.t*120);
        if(b.y>HP_RIM.y+12){ b.ph='loose'; b.vx=(Math.random()-0.5)*16; b.vy=40; b.t=0; }
      } else if(b.ph==='loose'){
        b.vy+=260*dt; b.x+=b.vx*dt; b.y+=b.vy*dt;
        if(b.y>=HP_FLOOR && b.vy>0){ b.y=HP_FLOOR; b.vy*=-0.45; b.vx*=0.7; b.bounces++; if(b.bounces<3) hpSnd.bounce(); }
        if(b.bounces>=3 || b.t>2.2){ b.alpha-=dt*3; }
        if(!b.r.made && !b.r.done){ b.r.done=true; const w=1-hp.cur; if(!hp.react[w] && Math.random()<0.5) hp.react[w]={k:0, t:0.6}; }   // the other one cheers a miss
      }
    }
    hp.balls=hp.balls.filter(b=>b.alpha>0);
  }
  // ---------- CPU ----------
  function hpCpu(dt){
    for(const k in cpuHeld) cpuHeld[k]=false;
    const i=P.findIndex(p=>p.cpu); if(i<0) return;
    if(hp.phase==='intro'){ if(hp.page>=2 && !hp.ready[i] && hp.t>0.6){ hp.ready[i]=true; Snd.tone(880,0.1,{type:'square',slide:1200,gain:0.06}); } return; }
    if(hp.phase!=='shoot' || hp.cur!==i) return;
    const L=cpuLv(), sh=hp.sh, c=P[i].ai||(P[i].ai={wait:0, aim:null});
    if(sh.st==='idle'){
      if(c.wait<=0) c.wait=[0.45,0.28,0.16][L]+Math.random()*0.25;
      c.wait-=dt; if(c.wait<=0){ cpuHeld.action=true; c.aim=null; }
    } else if(sh.st==='air' && !sh.rel){
      if(c.aim==null){ const sd=[0.075,0.05,0.033][L]; let g=0; for(let k=0;k<3;k++) g+=Math.random()*2-1; c.aim=sh.apex+g*sd*0.58*1.7; }
      if(sh.t>=c.aim) cpuHeld.action=true;
    }
  }
  // ---------- update ----------
  function updateHoops(dt){
    hp.t+=dt; if(hp.say) hp.say.t-=dt; if(hp.netT>=0) hp.netT+=dt;
    if(P.some(p=>p.cpu)) hpCpu(dt);
    const ins=[hpIn(0), hpIn(1)];
    for(const r of hp.react) if(r) r.t-=dt;
    hp.react=hp.react.map(r=>r&&r.t>0?r:null);
    if(hp.phase==='intro'){   // splash -> how to play -> both press A to ready up
      if(hp.page<2){ if(hp.t>(hp.page?0.35:0.9) && ins.some(e=>e.a)){ hp.page++; hp.t=0; Snd.tone(660,0.06,{type:'square',gain:0.05}); } }
      else {
        ins.forEach((e,i)=>{ if(e.a && !hp.ready[i] && hp.t>0.2 && !P[i].cpu){ hp.ready[i]=true; Snd.tone(i?880:740,0.1,{type:'square',slide:1200,gain:0.06}); } });
        if(hp.ready.every(Boolean)){ hp.goT=(hp.goT||0)+dt; if(hp.goT>0.6) hpStartTurn(); }
      }
      return;
    }
    if(hp.phase==='turnIntro'){
      if(hp.t>1.7){ hp.phase='shoot'; hp.t=0; showBanner('GO!','good',0.7); sfx.count(); }
      return;
    }
    if(hp.phase==='shoot'){
      hp.timer=Math.max(0, hp.timer-dt);
      const e=P[hp.cur].cpu ? {a:!!cpuHeld.action && !hp.cpuPrev} : ins[hp.cur];
      hp.cpuPrev=!!cpuHeld.action;
      hpUpdateShooter(dt, e);
      hpUpdateBalls(dt);
      if(hp.sh.st==='done' && hp.balls.every(b=>b.ph==='loose')){ hp.endT=(hp.endT||0)+dt; if(hp.endT>0.5){ hp.endT=0; hpEndTurn(); } }
      return;
    }
    hpUpdateBalls(dt);
    if(hp.phase==='turnEnd'){ if(hp.t>2.1) hpNextTurn(); return; }
    if(hp.phase==='end'){ hp.winT-=dt; if(hp.winT<=0) hoopsFinish(); }
  }
  // ---------- drawing ----------
  function hpSpr(f, x, y, s=1, a=1){
    if(!f || !imgReady(f.img)) return;
    if(a<1) ctx.globalAlpha=a;
    ctx.drawImage(f.img, x+f.ox*s, y+f.oy*s, f.w*s, f.h*s);
    if(a<1) ctx.globalAlpha=1;
  }
  function hpBallImg(money, k){ const a=money?HP_IMG.money:HP_IMG.ball; return a[Math.floor(k)%a.length]; }
  function hpDrawBall(x, y, d, money, k, a=1){
    const im=hpBallImg(money,k); if(!im || !imgReady(im.img)) return;
    if(a<1) ctx.globalAlpha=Math.max(0,a);
    ctx.drawImage(im.img, x-d/2, y-d/2, d, d);
    if(a<1) ctx.globalAlpha=1;
  }
  function hpDrawRack(i){
    const sp=HP_SPOTS[i], r=HP_IMG.rack, s=hpScale(sp.ry)*HP_RACK, w=r.w*s, h=r.h*s;
    ctx.fillStyle='rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(sp.rx, sp.ry, w*0.5, 2, 0, 0, Math.PI*2); ctx.fill();
    if(imgReady(r.img)) ctx.drawImage(r.img, sp.rx-w/2, sp.ry-h, w, h);
    const n=hp.racks?hp.racks[i]:5, d=HP_RACK_BALL*hpScale(sp.ry);
    for(let k=5-n;k<5;k++) hpDrawBall(sp.rx-w/2+w*(0.14+k*0.18), sp.ry-h+d*0.05, d, k===4, k);
  }
  function hpDrawShooter(){
    const sh=hp.sh, i=hp.cur, who=hpWho(i), A=HP_IMG[who], s=hpScale(sh.y);
    ctx.fillStyle='rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(sh.x, sh.y, 7*s, 2, 0, 0, Math.PI*2); ctx.fill();
    if(hp.react[i] && (sh.st==='done'||hp.phase!=='shoot')){ hpSpr(A.react[hp.react[i].k], sh.x, sh.y, s*40/46); return; }
    if(sh.st==='walk'){ hpSpr(A.walk[Math.floor(sh.t*10)%3], sh.x, sh.y, s); return; }
    const view=HP_SPOTS[sh.spot].view, k=hpFrameKey(sh), f=A[view][k];
    // holding the money ball: the version of the frame with the ball painted red, white and blue
    const hold=sh.holding || sh.st==='dip' || (sh.st==='air'&&!sh.rel), nextMoney=sh.st==='grab' && hp.racks && hp.racks[sh.spot]===1;
    const money=(hold && sh.idx===4) || nextMoney;
    hpSpr(money && f && f.mimg ? {...f, img:f.mimg} : f, sh.x, sh.y, s);
    if(sh.st==='grab' && hp.racks){   // the ball comes up off the rack into his hands
      const sp=HP_SPOTS[sh.spot], u=Math.min(1,sh.t/HP_GRAB), r=HP_IMG.rack, rs=hpScale(sp.ry)*HP_RACK, d0=HP_RACK_BALL*hpScale(sp.ry);
      const n=hp.racks[sh.spot], k=5-n, bx0=sp.rx-r.w*rs/2+r.w*rs*(0.14+k*0.18), by0=sp.ry-r.h*rs;
      const f2=A[view][2], tx=sh.x+(f2.bx||0)*s, ty=sh.y+(f2.by||-20)*s;
      if(u<0.95) hpDrawBall(bx0+(tx-bx0)*u, by0+(ty-by0)*u-6*Math.sin(Math.PI*u), d0+(f2.br*2.15*s-d0)*u, k===4, k);
    }
  }
  function hpDrawMeter(){
    const sh=hp.sh; if(!(sh.st==='air'||sh.st==='dip') || P[hp.cur].cpu && sh.rel) return;
    const right=sh.spot<3, s=hpScale(sh.y), x=Math.round(sh.x+(right?13:-18)*s), y0=Math.round(sh.y-46*s), H=36;
    ctx.fillStyle='#0d0b08'; ctx.fillRect(x-1,y0-1,6,H+2);
    ctx.fillStyle='#8a1a10'; ctx.fillRect(x,y0,4,H);
    const yAt=dt=>Math.round(H*dt*sh.win/sh.apex);   // the marker runs straight up to the top and back down   // bar height for a moment dt off the top
    ctx.fillStyle='#e8a823'; ctx.fillRect(x, y0, 4, Math.max(2,yAt(HP_OK)));
    ctx.fillStyle='#ffd23a'; ctx.fillRect(x, y0, 4, Math.max(2,yAt(HP_GOOD)));
    ctx.fillStyle='#3adf4a'; ctx.fillRect(x, y0, 4, Math.max(2,yAt(HP_PERFECT)));
    const t=sh.st==='dip'?0:(sh.rel?sh.relT:sh.t), m=clamp(1-Math.abs(t-sh.apex)/sh.apex,0,1);
    const my=y0+Math.round(H*(1-m));
    ctx.fillStyle='#fff'; ctx.fillRect(x-2, my-1, 8, 2);
    ctx.fillStyle='#0d0b08'; ctx.fillRect(x-3, my-1, 1, 2); ctx.fillRect(x+6, my-1, 1, 2);
  }
  function hpDrawWaiting(){
    for(let i=0;i<2;i++){
      if(hp.phase!=='intro' && hp.phase!=='end' && i===hp.cur) continue;
      if(hp.phase==='end' && i===hp.winner) continue;
      const A=HP_IMG[hpWho(i)], x=i?232:24, y=236, r=hp.react[i];
      ctx.fillStyle='rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, y, 9, 2.4, 0, 0, Math.PI*2); ctx.fill();
      hpSpr(r?A.react[r.k]:A.idle_big, x, y, 1);
    }
  }
  function hpDrawHoop(){   // the rim and net (the arena art has none): still, or swishing just after a basket
    const N=HP_IMG.net, n=hp.netT, k=n<0||n>0.45?0:Math.min(N.length-1, 1+Math.floor(n*12)), f=N[k];
    if(!f || !imgReady(f.img)) return;
    const w=13.6, s=w/N[0].w; ctx.drawImage(f.img, HP_RIM.x-f.w*s/2, HP_RIM.y-2, f.w*s, f.h*s);
  }
  function hpDrawResults(){
    // 5 racks x 5 balls under the court: gold = in, grey = missed, outline = still to shoot
    if(!hp.res || hp.phase==='intro') return;
    const sd=hpSd(), n=sd?5:25, x0=sd?116:73, y=230;
    let k=0;
    for(let j=0;j<n;j++){
      const g=Math.floor(j/5), x=x0+j*4+g*4, r=hp.res[j], money=j%5===4;
      ctx.fillStyle='#0d0b08'; ctx.fillRect(x-1,y-1,5,5);
      ctx.fillStyle=!r||!r.done?'#3a2f22':r.made?(money?'#7fd0ff':'#ffd23a'):'#6a6a6a';
      ctx.fillRect(x,y,3,3);
      if(money && (!r||!r.done)){ ctx.fillStyle='#c03030'; ctx.fillRect(x+1,y+1,1,1); }
    }
  }
  function drawHoops(){
    const sx=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0, sy=shakeT>0?Math.round((Math.random()*2-1)*shakeMag):0;
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,sx*RENDER_SCALE,sy*RENDER_SCALE);
    if(imgReady(HP_IMG.arena)) ctx.drawImage(HP_IMG.arena, 0, 0, 256, 256);
    else { ctx.fillStyle='#c8964e'; ctx.fillRect(0,0,256,240); }
    const play=hp.phase!=='intro';
    // a ball dropping through goes behind the rim and net; balls on the way up, or bouncing off, in front
    const ballD=b=>b.size0+(HP_RIM.r*1.05-b.size0)*Math.min(1,b.ph==='fly'?b.u:1);
    for(const b of hp.balls) if(b.ph==='drop') hpDrawBall(b.x, b.y, ballD(b), b.money, b.spin, b.alpha);
    hpDrawHoop();
    for(const b of hp.balls) if(b.ph!=='drop') hpDrawBall(b.x, b.y, b.ph==='loose'?HP_RIM.r*1.05:ballD(b), b.money, b.spin, b.alpha);
    const items=[];
    if(play && hp.racks) HP_SPOTS.forEach((sp,i)=>{ if(!hpSd()||i===2) items.push({z:sp.ry, d:()=>hpDrawRack(i)}); });
    if(play && hp.sh && hp.phase!=='end') items.push({z:hp.sh.y+0.5, d:hpDrawShooter});
    if(hp.phase==='end'){ const w=hp.winner, A=HP_IMG[hpWho(w)]; items.push({z:200, d:()=>hpSpr(A.react[1], 128, 200, 1.05)}); }
    items.sort((a,b)=>a.z-b.z).forEach(e=>e.d());
    if(play) hpDrawWaiting();
    if(play && hp.phase==='shoot') hpDrawMeter();
    drawFX();
    if(hp.say && hp.say.t>0 && hp.sh && hp.phase!=='intro'){ const s=hpScale(hp.sh.y); drawSpeech(hp.say.text, hp.sh.x, hp.sh.y-48*s, hp.sh.y+4, '#fff3c4'); }
    hpDrawResults();
    // HUD: both scores, the clock, the round
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,0,0);
    ctx.fillStyle='rgba(13,11,8,.88)'; ctx.fillRect(0,0,256,27);
    ctx.fillStyle='#2a2118'; ctx.fillRect(0,27,256,1);
    for(let i=0;i<2;i++){
      const right=i===1, fx=right?232:4, on=play && hp.cur===i && hp.phase!=='end';
      const face=P[i].hero._wrFace||(P[i].hero._wrFace=mkImg(P[i].hero.face));
      ctx.fillStyle=TAG_COL[i]; ctx.fillRect(fx-1,2,22,23); ctx.fillStyle='#1d2f8a'; ctx.fillRect(fx,3,20,21);
      if(imgReady(face)) ctx.drawImage(face, fx, 3, 20, 21);
      const tx=right?227:29, al=right?'right':'left';
      text(P[i].hero.name, tx, 3, {align:al, color:on&&Math.floor(gameTime*3)%2?'#fff':TAG_COL[i]});
      const now=hpTotal(i)+(on&&hp.res&&hp.phase==='shoot'?hp.res.reduce((s,r)=>s+(r.made&&r.done?(r.money?2:1):0),0):0);
      text(String(now), tx, 13, {size:8, align:al, color:'#fff3c4'});
      text(pTagI(i), right?tx-(String(now).length*8+6):tx+String(now).length*8+6, 13, {align:al, color:'#8a7a5a', outline:false});
    }
    const tm=Math.ceil(hp.timer||0), sec=hp.phase==='intro'?HP_TURN:tm;
    text(`${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`, 128, 2, {size:16, align:'center', color:tm<=10&&hp.phase==='shoot'&&Math.floor(gameTime*4)%2?'#ff4a3a':'#ffd23a'});
    const rl=hpSd()?'SUDDEN DEATH':`ROUND ${hp.turnIdx<2?1:2}`;
    if(play) text(rl, 128, 19, {size:8, align:'center', color:'#c9bd99', outline:false});
    if(hp.phase==='intro') hpDrawIntro();
    ctx.setTransform(RENDER_SCALE,0,0,RENDER_SCALE,0,HUD_H*RENDER_SCALE);
    drawBanner();
  }
  function hpDrawIntro(){
    ctx.fillStyle='rgba(9,8,6,.82)'; ctx.fillRect(0,28,256,212);
    const pg=hp.page, blink=Math.floor(gameTime*2.5)%2===0, gold='#e8b923', cream='#fff3c4';
    const names=y=>{ text(P[0].hero.name, 70, y, {align:'center', color:TAG_COL[0]}); text('VS', 128, y, {align:'center', color:cream}); text(P[1].hero.name, 186, y, {align:'center', color:TAG_COL[1]}); };
    if(pg===0){
      const s=Math.min(1,hp.t/0.35);
      ctx.globalAlpha=s;
      text('3PT', 128, 46, {size:24, align:'center', color:gold});
      text('SHOWDOWN', 128, 76, {size:16, align:'center', color:cream});
      ctx.globalAlpha=1;
      for(let k=0;k<5;k++) hpDrawBall(96+k*16, 112, 10, k===4, gameTime*8+k);
      if(hp.t>0.4){ hpSpr(HP_IMG[hpWho(0)].react[0], 70, 196, 1); hpSpr(HP_IMG[hpWho(1)].react[0], 186, 196, 1); names(202); }
      if(hp.t>0.9 && blink) text('PRESS A', 128, 222, {align:'center', color:cream});
    } else if(pg===1){
      const L=['A = JUMP','A AT THE TOP = SHOOT','GREEN ON THE METER = SWISH','5 RACKS, 5 BALLS EACH','LAST BALL = MONEY BALL, 2 PTS','60 SECONDS A ROUND','2 ROUNDS EACH, MOST POINTS WINS','TIE = SUDDEN DEATH, 1 RACK'];
      text('HOW TO PLAY', 128, 34, {size:16, align:'center', color:cream});
      L.forEach((l,n)=>text(l, 128, 62+n*18, {align:'center', color:n%2?'#fff':gold}));
      hpDrawBall(36, 156, 10, true, gameTime*8); hpDrawBall(220, 156, 10, true, gameTime*8+2);
      if(hp.t>0.35 && blink) text('PRESS A', 128, 214, {align:'center', color:cream});
    } else {
      text('GET READY!', 128, 50, {size:16, align:'center', color:cream});
      hpSpr(HP_IMG[hpWho(0)].idle_big, 70, 176, 1); hpSpr(HP_IMG[hpWho(1)].idle_big, 186, 176, 1);
      names(184);
      for(let i=0;i<2;i++){ const x=i?186:70, r=hp.ready[i];
        if(r) text('READY!', x, 200, {align:'center', color:'#7dff7a'}); else if(blink) text('PRESS A', x, 200, {align:'center', color:gold}); }
      if(hp.ready.every(Boolean)) text("LET'S GO!", 128, 220, {align:'center', color:'#ffd23a'});
    }
  }
