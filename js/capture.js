// Blade Frame Extractor - Player controls, keyboard shortcuts, frame capture, duplicate detection and batch extract.

// ================= player =================
function updateUI(){
  const t = video.currentTime||0;
  $('cur').textContent = fmtTime(t); $('frameNo').textContent = 'frame ' + Math.round(t*fps);
  if(video.duration) seek.value = Math.round(t/video.duration*1000);
  $('play').innerHTML = video.paused ? ico('play')+'Play' : ico('pause')+'Pause';
  if(trim) $('tph').style.left = pct(t);
}
['timeupdate','seeked','play','pause'].forEach(e=>video.addEventListener(e, updateUI));
seek.oninput = () => { video.pause(); video.currentTime = seek.value/1000*video.duration; };
$('play').onclick = () => video.paused ? video.play() : video.pause();
const step = d => {
  video.pause();
  let t = Math.min(Math.max(0, video.currentTime + d), video.duration);
  if(!trimOpen && trimmed() && !isKept(t)) t = snapKept(t, Math.sign(d));   // jump over removed parts
  video.currentTime = t;
};
$('prevF').onclick = () => step(-1/fps); $('nextF').onclick = () => step(1/fps);
$('prevS').onclick = () => step(-1);     $('nextS').onclick = () => step(1);
$('fps').onchange = e => { fps = +e.target.value; updateUI(); };
document.addEventListener('keydown', e=>{
  if(e.key==='Escape'){ if(driveModalOpen()) closeDrive(); closeViewer(); return; }
  if(curTab!=='extract' || $('app').classList.contains('hidden') || tagModalOpen() || driveModalOpen() || $('askModal').style.display==='flex' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if(e.key===' '){ e.preventDefault(); $('play').click(); }
  else if(e.key==='ArrowLeft'){ e.preventDefault(); step(e.shiftKey?-1:-1/fps); }
  else if(e.key==='ArrowRight'){ e.preventDefault(); step(e.shiftKey?1:1/fps); }
  else if(e.key==='c'||e.key==='C'){ e.preventDefault(); $('grab').dispatchEvent(new MouseEvent('click', {shiftKey:e.shiftKey})); }
  else if(e.key==='i'||e.key==='I'){ e.preventDefault(); if(!trimOpen) openTrim(); markCutFrom(); }
  else if(e.key==='o'||e.key==='O'){ e.preventDefault(); if(cutStart!=null) markCutTo(); else toast('Press I first, at the start of the part to remove.'); }
});
function segment(id, cb){ $(id).querySelectorAll('button').forEach(b=>b.onclick=()=>{ $(id).querySelectorAll('button').forEach(x=>x.classList.remove('on')); b.classList.add('on'); cb(b.dataset.v); }); }
segment('fmt', v=>{ fmt=v; $('qWrap').classList.toggle('hidden', v==='png'); });
segment('mode', v=>{ $('modeInterval').classList.toggle('hidden', v!=='interval'); $('modeCount').classList.toggle('hidden', v!=='count'); });
$('quality').oninput = e => $('qVal').textContent = e.target.value;

// ================= capture =================
function waitSeek(v, t){
  const target = Math.min(Math.max(t,0), Math.max(0, v.duration - 0.001));
  return new Promise(res=>{
    let finished=false;
    const finish = () => { if(finished) return; finished=true; v.removeEventListener('seeked', onSeeked); clearTimeout(timer); res(); };
    const onSeeked = () => { const ready = () => v.readyState>=2 ? setTimeout(finish,20) : v.addEventListener('canplay', ready, {once:true}); ready(); };
    const timer = setTimeout(finish, 4000);
    v.addEventListener('seeked', onSeeked);
    v.currentTime = target;
  });
}
function toBlob(c, type, q){ return new Promise((res,rej)=>c.toBlob(b=>b?res(b):rej(new Error('encode failed')), type, q)); }
async function grab(v){
  const s = parseFloat($('scale').value);
  const w = Math.max(1, Math.round(v.videoWidth*s)), h = Math.max(1, Math.round(v.videoHeight*s));
  const c = document.createElement('canvas'); c.width=w; c.height=h;
  const ctx = c.getContext('2d');
  if(fmt==='jpeg'){ ctx.fillStyle='#000'; ctx.fillRect(0,0,w,h); }
  ctx.drawImage(v,0,0,w,h);
  const blob = await toBlob(c, 'image/'+fmt, fmt==='png'?undefined:$('quality').value/100);
  const tw = 320, th = Math.max(1, Math.round(h*tw/w));
  const tc = document.createElement('canvas'); tc.width=tw; tc.height=th;
  tc.getContext('2d').drawImage(c,0,0,tw,th);
  const thumb = await toBlob(tc, 'image/jpeg', 0.75);
  return {blob, thumb};
}
// ================= duplicate detection =================
// Each frame gets a tiny greyscale fingerprint (32×18). Two frames are "the same" when the
// average brightness difference between fingerprints is small, allowing a 1-cell shift
// (≈3% of the frame) so camera shake, hovering and compression noise don't count as change.
const SIG_W = 32, SIG_H = 18;
const DUP_LEVELS = { strict:{thr:3.5, label:'almost identical'}, normal:{thr:6, label:'very similar'}, loose:{thr:10, label:'similar'} };
let dupOn = true, dupLevel = 'normal';
try{ const d = JSON.parse(localStorage.getItem('fx_dup')||'null'); if(d){ dupOn = d.on!==false; if(DUP_LEVELS[d.level]) dupLevel = d.level; } }catch(_){}
const dupThr = () => DUP_LEVELS[dupLevel].thr;
const sigC1 = Object.assign(document.createElement('canvas'), {width:128, height:72});
const sigC2 = Object.assign(document.createElement('canvas'), {width:SIG_W, height:SIG_H});
const sigX1 = sigC1.getContext('2d', {willReadFrequently:true});
const sigX2 = sigC2.getContext('2d', {willReadFrequently:true});
function signature(src){
  sigX1.drawImage(src, 0, 0, 128, 72);            // two-step downscale averages out noise
  sigX2.drawImage(sigC1, 0, 0, SIG_W, SIG_H);
  const d = sigX2.getImageData(0, 0, SIG_W, SIG_H).data;
  const g = new Float32Array(SIG_W*SIG_H); let mean = 0;
  for(let i=0;i<g.length;i++){ g[i] = 0.299*d[i*4] + 0.587*d[i*4+1] + 0.114*d[i*4+2]; mean += g[i]; }
  mean /= g.length;
  const out = new Uint8Array(g.length);           // brightness-normalised, so exposure drift isn't "change"
  for(let i=0;i<g.length;i++) out[i] = Math.max(0, Math.min(255, Math.round(g[i] - mean + 128)));
  return out;
}
function sigDist(a, b){
  let best = Infinity;
  for(let dy=-1; dy<=1; dy++) for(let dx=-1; dx<=1; dx++){
    let sum = 0, n = 0;
    for(let y=Math.max(0,dy); y<Math.min(SIG_H,SIG_H+dy); y++)
      for(let x=Math.max(0,dx); x<Math.min(SIG_W,SIG_W+dx); x++){ sum += Math.abs(a[y*SIG_W+x] - b[(y-dy)*SIG_W+(x-dx)]); n++; }
    best = Math.min(best, sum/n);
  }
  return best;
}
async function ensureSig(f){            // frames saved before this feature: build from the thumbnail
  if(f.sig) return f.sig;
  try{
    const bmp = await createImageBitmap(f.thumb || f.blob);
    f.sig = signature(bmp); bmp.close?.();
    await dbPut('frames', f);
  }catch(_){ return null; }
  return f.sig;
}
// Most similar already-saved frame in the current folder, if it counts as a duplicate
async function findDuplicate(sig, folder, thr = dupThr()){
  let hit = null, bestD = Infinity;
  for(const f of framesWhere(folder)){
    const fs = await ensureSig(f); if(!fs) continue;
    const d = sigDist(sig, fs); if(d < thr && d < bestD){ bestD = d; hit = f; }
  }
  return hit;
}

async function addFrame({blob, thumb, sig}, t){
  if(!session){
    session = {ts:Date.now(), turbine:tag.turbine, blade:tag.blade, side:tag.side, video:curVid.name, count:0, kept:keptInfo()};
    await dbPut('log', session); logs.push(session);
  }
  const rec = {turbine:tag.turbine, blade:tag.blade, side:tag.side, session:session.id, vid:curVid.key, time:t, ext:ext(), created:Date.now(), blob, thumb, sig};
  try{ await dbPut('frames', rec); }
  catch(e){ toast('Browser storage is full. Download finished turbines, then delete them to free space.', 6000); throw e; }
  frames.push(rec);
  session.count++; session.updated = Date.now();
  await dbPut('log', session);
  scheduleRender();
}
let renderQueued = false;
function scheduleRender(){ if(renderQueued) return; renderQueued = true; requestAnimationFrame(()=>{ renderQueued=false; renderAll(); }); }

$('grab').onclick = async (ev) => {
  if(!video.videoWidth) return;
  if(!tagReady()){ openTagModal(true, ()=>$('grab').click()); return; }
  video.pause();
  try{
    const force = ev && ev.shiftKey;
    if(trimmed() && !isKept(video.currentTime) && !force){
      toast('This moment is in a part you trimmed away. Shift-click Capture (or Shift+C) to save it anyway.', 5000); return;
    }
    const sig = signature(video);
    if(dupOn && !force){
      const hit = await findDuplicate(sig, tag);
      if(hit){ toast(`Not saved: looks the same as frame ${seqMap().get(hit.id)}. Shift-click Capture (or press Shift+C) to save it anyway.`, 5000); return; }
    }
    const g = await grab(video); g.sig = sig;
    await addFrame(g, video.currentTime);
    toast(`Captured to ${tag.turbine} / Blade ${tag.blade} / ${tag.side}`);
  }
  catch(e){ toast('Couldn\'t capture this frame. Try stepping one frame and capturing again.'); }
};
async function batch(){
  if(busy) return;
  if(!tagReady()){ openTagModal(true, batch); return; }
  // Times are spaced along the KEPT parts only, so trimmed and cut sections never give frames
  const K = keptDur();
  if(K <= 0.01){ toast('Nothing is kept: the trim removes the whole video. Edit the trim first.'); return; }
  let times=[];
  if(!$('modeCount').classList.contains('hidden')){
    const n = Math.max(1, Math.min(1000, Math.round(+$('count').value||1)));
    if(n===1) times=[keptTimeAt(0)]; else for(let i=0;i<n;i++) times.push(keptTimeAt((K-0.001)*i/(n-1)));
  } else {
    const iv = Math.max(0.04, +$('interval').value||1);
    for(let k=0; k<=K+1e-6; k+=iv) times.push(keptTimeAt(Math.min(k, K-0.001)));
  }
  times = times.filter((t,i)=>i===0 || Math.abs(t-times[i-1])>1e-4);
  if(times.length>3000){ toast(`That's ${times.length} frames to check; the limit is 3000. Use a longer interval.`, 4000); return; }
  busy=true; cancelled=false;
  $('batch').disabled=true; $('grab').disabled=true; $('cancel').classList.remove('hidden');
  $('prog').style.display='block'; const bar=$('prog').firstElementChild;
  const v = document.createElement('video');
  v.muted=true; v.playsInline=true; v.preload='auto';
  v.style.cssText='position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(v); v.src=objUrl;
  $('batchNote').textContent='Preparing…';
  await new Promise(r=>{ if(v.readyState>=2) return r(); v.addEventListener('loadeddata', r, {once:true}); setTimeout(r, 5000); });

  // Frames this video already saved to this side, so re-running a batch doesn't repeat them
  const half = 0.5/fps;
  const existing = framesWhere(tag).filter(f=>f.vid===curVid.key);
  let lastSig = null, lastTime = -Infinity;     // the kept frame just before the current time

  let checked=0, saved=0, skipped=0, failed=false;
  for(const t of times){
    if(cancelled) break;
    checked++;
    // a frame saved by an earlier run, at or before this time, becomes the comparison point
    let prevEx = null;
    for(const f of existing) if(f.time <= t + half && f.time > lastTime) prevEx = f;
    if(prevEx){ lastSig = dupOn ? await ensureSig(prevEx) : null; lastTime = prevEx.time; }
    if(existing.some(f=>Math.abs(f.time-t) < half)){ skipped++; }
    else {
      await waitSeek(v,t);
      const sig = signature(v);
      if(dupOn && lastSig && sigDist(sig, lastSig) < dupThr()){ skipped++; }
      else {
        try{ const g = await grab(v); g.sig = sig; await addFrame(g, t); }catch(_){ failed=true; break; }
        lastSig = sig; lastTime = t; saved++;
      }
    }
    bar.style.width=(checked/times.length*100)+'%';
    $('batchNote').textContent = dupOn
      ? `Checked ${checked} of ${times.length}: ${plural(saved,'frame')} saved, ${skipped} duplicates skipped`
      : `Extracting ${checked} of ${times.length}…`;
  }
  v.removeAttribute('src'); v.load(); v.remove();
  busy=false; $('batch').disabled=false; $('grab').disabled=false; $('cancel').classList.add('hidden');
  setTimeout(()=>{ $('prog').style.display='none'; bar.style.width='0'; },600);
  const sk = skipped ? `, ${plural(skipped,'duplicate')} skipped` : '';
  $('batchNote').textContent = failed ? `Stopped after ${plural(saved,'frame')}: saving failed.`
    : cancelled ? `Stopped. ${plural(saved,'frame')} saved${sk}.`
    : `Done. ${plural(saved,'frame')} saved${sk}.`;
}

// Clean up a side that already has duplicates: walk the frames in order, keep a frame only
// when it differs from the last kept one.
async function removeDuplicates(folder){
  const list = framesWhere(folder);
  if(list.length < 2){ toast('Nothing to clean up: this side has fewer than 2 frames.'); return; }
  toast(`Checking ${plural(list.length,'frame')}…`, 0);
  const dups = []; let last = null;
  for(const f of list){
    const sg = await ensureSig(f); if(!sg) continue;
    if(last && sigDist(sg, last) < dupThr()) dups.push(f); else last = sg;
  }
  $('toast').style.display='none';
  const where = `${folder.turbine} / Blade ${folder.blade} / ${folder.side}`;
  if(!dups.length){ toast(`No duplicates found in ${where}.`); return; }
  const ok = await ask(`Delete ${plural(dups.length,'duplicate')}?`,
    `${dups.length} of the ${list.length} frames in ${where} look ${DUP_LEVELS[dupLevel].label} to the frame before them. They'll be deleted and the rest renumbered. To keep more frames, change "Skip a frame when it looks" in Batch extract.`,
    `Delete ${plural(dups.length,'duplicate')}`, true);
  if(!ok) return;
  await deleteFrames(dups);
  toast(`Deleted ${plural(dups.length,'duplicate')}. ${plural(list.length-dups.length,'frame')} kept.`);
}
$('batch').onclick = batch;
$('cancel').onclick = () => cancelled=true;
