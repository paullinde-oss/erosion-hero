  // =====================================================================
  //  PHONE CONTROLLER (operator menu > PHONE CONTROLLER): the screen shows a QR code; a phone that scans it
  //  opens pad.html (a light controller page) and connects straight to this game over WebRTC. Firestore
  //  (rooms/{code}/joins) is only the meeting point: the phone leaves its offer there, this side answers.
  //  Up to 2 phones; each shows up as a controller source 'phone0' / 'phone1' (like a USB pad).
  //  Names here start with ph: this file shares the game's scope.
  // =====================================================================
  const PH_URL='https://erosion-hero.bmpsupplies.com/pad.html';
  const PH_ICE=[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}];
  let phRoom=null, phPollT=null;
  const phPeers=[];   // {doc, pc, dc, slot, open, st, last}
  const phAlive=()=>phPeers.filter(p=>p.open);
  function phCode(){ const A='ABCDEFGHJKLMNPQRSTUVWXYZ'; let s=''; for(let i=0;i<4;i++) s+=A[Math.floor(Math.random()*A.length)]; return s; }
  function phIceDone(pc){
    return new Promise(res=>{
      if(pc.iceGatheringState==='complete') return res();
      const t=setTimeout(res, 3000);
      pc.addEventListener('icegatheringstatechange', ()=>{ if(pc.iceGatheringState==='complete'){ clearTimeout(t); res(); } });
    });
  }
  function openPhone(){
    if(!phRoom) phRoom=phCode();
    const url=`${PH_URL}?r=${phRoom}`;
    try{ const q=qrcode(0,'M'); q.addData(url); q.make(); $('phQr').src=q.createDataURL(8,2); }catch(e){}
    $('phCode').textContent=phRoom;
    state='PHONE'; show('phoneScreen'); menuFocus=0; refreshFocus();
    phRender();
    if(!phPollT) phPollT=setInterval(phPoll, 1500);
    phPoll();
  }
  function closePhone(){ clearInterval(phPollT); phPollT=null; hideAll(); openAdmin({state:'TITLE'}); }
  function phRender(){
    if(state!=='PHONE') return;
    const line=s=>{ const p=phPeers.find(q=>q.open && q.slot===s); return p?'CONNECTED':'WAITING'; };
    $('phSlot0').textContent=line(0); $('phSlot1').textContent=line(1);
    $('phSlot0').classList.toggle('on', line(0)==='CONNECTED'); $('phSlot1').classList.toggle('on', line(1)==='CONNECTED');
    if(!Firestore) $('phMsg').textContent='NEEDS THE ONLINE SETUP';
  }
  async function phPoll(){
    if(!Firestore || !phRoom) return;
    try{
      const r=await fetch(`${Firestore.base}/rooms/${phRoom}/joins?key=${Firestore.key}&pageSize=20`);
      if(!r.ok){ $('phMsg').textContent=r.status===403?'FIREBASE RULES NEED THE ROOMS SECTION':'OFFLINE?'; return; }
      $('phMsg').textContent='';
      const j=await r.json();
      for(const d of (j.documents||[])){
        const f=d.fields||{};
        if(phPeers.some(p=>p.doc===d.name) || !f.offer || f.answer) continue;
        if(f.t && Date.now()-Date.parse(f.t.stringValue)>120000){ fetch(`https://firestore.googleapis.com/v1/${d.name}?key=${Firestore.key}`,{method:'DELETE'}).catch(()=>{}); continue; }   // stale
        phAccept(d.name, f.offer.stringValue);
      }
    }catch(e){ $('phMsg').textContent='OFFLINE?'; }
  }
  async function phAccept(doc, offer){
    const slot=[0,1].find(s=>!phPeers.some(p=>p.slot===s && (p.open || p.pending)));
    if(slot==null) return;
    const pc=new RTCPeerConnection({iceServers:PH_ICE}), peer={doc, pc, slot, open:false, pending:true, st:{}, last:0};
    phPeers.push(peer);
    pc.ondatachannel=e=>{
      const dc=peer.dc=e.channel;
      dc.onopen=()=>{ peer.open=true; peer.pending=false; peer.last=performance.now(); try{ dc.send(JSON.stringify({slot})); }catch(err){} sfx.cover(); phRender(); };
      dc.onmessage=m=>{ try{ const s=JSON.parse(m.data); if(s && typeof s==='object'){ peer.st=s; peer.last=performance.now(); } }catch(err){} };
      dc.onclose=()=>phDrop(peer);
    };
    pc.onconnectionstatechange=()=>{ if(pc.connectionState==='failed' || pc.connectionState==='closed') phDrop(peer); };
    try{
      await pc.setRemoteDescription({type:'offer', sdp:offer});
      await pc.setLocalDescription(await pc.createAnswer());
      await phIceDone(pc);
      const r=await fetch(`https://firestore.googleapis.com/v1/${doc}?key=${Firestore.key}&updateMask.fieldPaths=answer`, {method:'PATCH',
        headers:{'Content-Type':'application/json'}, body:JSON.stringify({fields:{answer:{stringValue:pc.localDescription.sdp}}})});
      if(!r.ok) throw new Error('answer '+r.status);
      setTimeout(()=>{ if(!peer.open) phDrop(peer); }, 20000);
    }catch(e){ phDrop(peer); }
  }
  function phDrop(peer){
    const i=phPeers.indexOf(peer); if(i<0) return;
    phPeers.splice(i,1);
    try{ peer.pc.close(); }catch(e){}
    if(peer.open) sfx.warn();
    phRender();
  }
  // called from pollGamepads: each connected phone becomes a controller source, and counts for the menus
  function phFeed(padHeld){
    const now=performance.now();
    for(const p of phPeers.slice()){
      if(!p.open) continue;
      if(now-p.last>4000){ phDrop(p); continue; }   // the phone sends at least every 100 ms
      if(!p.slotT || now-p.slotT>1500){ p.slotT=now; try{ p.dc.send(JSON.stringify({slot:p.slot})); }catch(e){} }   // tell the phone if it's 1P or 2P (repeated: the channel may drop one)
      const s=p.st, st={up:!!s.u, down:!!s.d, left:!!s.l, right:!!s.r, action:!!s.a, back:!!s.b, start:!!s.s, pause:!!s.p, wa:!!s.a, wb:!!s.b};
      srcHeld['phone'+p.slot]=st;
      let any=false;
      for(const b of ['up','down','left','right','action','back','start','pause']) if(st[b]){ padHeld[b]=true; any=true; }
      if(any && !p.wasAny){ lastSrc='phone'+p.slot; markInput(); }
      if(any) markInput();
      p.wasAny=any;
    }
  }
  const phSources=()=>phAlive().sort((a,b)=>a.slot-b.slot).map(p=>'phone'+p.slot);
