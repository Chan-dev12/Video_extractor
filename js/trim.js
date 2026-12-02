// Blade Frame Extractor - Trimming: start / end, cuts in the middle, preview, and the filmstrip behind the trim bar.

// ================= trim & cut =================
// A trim never changes the video file: it only marks which parts frames may come from.
let trim = null, trimOpen = false, cutStart = null, previewing = false, stripToken = 0;
const D_ = () => video.duration || 0;
const pct = t => (D_() ? Math.max(0, Math.min(100, t / D_() * 100)) : 0) + '%';
function fmtT(t){ t = Math.max(0, t||0); const m = Math.floor(t/60), s = t - m*60; return `${m}:${s.toFixed(1).padStart(4,'0')}`; }
function fmtDur(t){ const s = Math.round(t||0), m = Math.floor(s/60); return `${m}:${String(s%60).padStart(2,'0')}`; }
function parseT(str){
  str = String(str).trim(); if(!str) return NaN;
  if(str.includes(':')){ const [m, sec] = str.split(':'); return (+m)*60 + (+sec); }
  return +str;
}
function keptRanges(tr = trim){
  const D = D_(); if(!tr) return D ? [[0, D]] : [];
  let r = [[tr.start, tr.end]];
  for(const [a,b] of tr.cuts){
    const out = [];
    for(const [x,y] of r){
      if(b <= x || a >= y){ out.push([x,y]); continue; }
      if(a > x) out.push([x,a]);
      if(b < y) out.push([b,y]);
    }
    r = out;
  }
  return r.filter(([x,y]) => y - x > 0.01);
}
const keptDur = () => keptRanges().reduce((s,[a,b]) => s + b - a, 0);
const isKept = t => keptRanges().some(([a,b]) => t >= a - 1e-3 && t <= b + 1e-3);
function trimmed(){ const D = D_(); return !!(trim && (trim.start > 0.01 || trim.end < D - 0.01 || trim.cuts.length)); }
function snapKept(t, dir){            // nearest kept moment in the given direction
  const r = keptRanges(); if(!r.length) return t;
  if(r.some(([a,b]) => t >= a && t <= b)) return t;
  if(dir >= 0){ const nx = r.find(([a]) => a > t); return nx ? nx[0] : r[r.length-1][1] - 0.001; }
  const pv = [...r].reverse().find(([,b]) => b < t); return pv ? pv[1] - 0.001 : r[0][0];
}
function keptTimeAt(k){                // k seconds into the kept footage -> real video time
  const r = keptRanges();
  for(const [a,b] of r){ if(k <= b - a) return a + k; k -= b - a; }
  return r.length ? r[r.length-1][1] - 0.001 : 0;
}
const rangesText = rs => (rs||[]).map(([a,b]) => `${fmtT(a)}-${fmtT(b)}`).join('; ');
function keptInfo(){ return {total:D_(), kept:keptDur(), cuts:trim ? trim.cuts.length : 0, ranges:keptRanges().map(([a,b])=>[+a.toFixed(3), +b.toFixed(3)])}; }
function keptLabel(k){
  if(!k) return '<span style="color:var(--faint)">–</span>';
  if(Math.abs(k.kept - k.total) < 0.05 && !k.cuts) return 'Whole video';
  return `${fmtDur(k.kept)} of ${fmtDur(k.total)}${k.cuts ? `, ${plural(k.cuts,'cut')}` : ''}`;
}
function trimKey(){ return 'fx_trim:' + curVid.key; }
function loadTrim(){
  const D = D_(); trim = {start:0, end:D, cuts:[]};
  try{
    const t = JSON.parse(localStorage.getItem(trimKey()) || 'null');
    if(t && Math.abs((t.dur||0) - D) < 0.05){ trim = {start:t.start, end:t.end, cuts:t.cuts||[]}; if(trimmed()) toast('Restored the trim you set for this video before.', 3500); }
  }catch(_){}
  renderTrim();
}
function saveTrim(){
  try{ if(trimmed()) localStorage.setItem(trimKey(), JSON.stringify({...trim, dur:D_()})); else localStorage.removeItem(trimKey()); }catch(_){}
  session = null;        // a changed trim starts a new log entry, so the log says exactly what was used
  renderTrim();
}
function setStart(t){ const D = D_(); trim.start = Math.max(0, Math.min(t, trim.end - 0.2)); trim.cuts = normCuts(trim.cuts); saveTrim(); }
function setEnd(t){ const D = D_(); trim.end = Math.min(D, Math.max(t, trim.start + 0.2)); trim.cuts = normCuts(trim.cuts); saveTrim(); }
function normCuts(cuts){
  const c = cuts.map(([a,b]) => [Math.max(trim.start, Math.min(a,b)), Math.min(trim.end, Math.max(a,b))])
                .filter(([a,b]) => b - a >= 0.05).sort((x,y) => x[0] - y[0]);
  const out = [];
  for(const r of c){ const l = out[out.length-1]; if(l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else out.push([...r]); }
  return out;
}
function markCutFrom(){
  video.pause(); cutStart = video.currentTime;
  if(!isKept(cutStart)) toast('That moment is already removed. Move to a kept part first.');
  renderTrim();
}
function markCutTo(){
  if(cutStart == null) return;
  video.pause();
  const a = Math.min(cutStart, video.currentTime), b = Math.max(cutStart, video.currentTime);
  cutStart = null;
  if(b - a < 0.05){ toast('The cut is too short. Play forward to where the unwanted part ends, then press …to here.'); renderTrim(); return; }
  trim.cuts = normCuts([...trim.cuts, [a,b]]); saveTrim();
  toast(`Cut ${fmtT(a)} – ${fmtT(b)} (${(b-a).toFixed(1)} s) removed`);
}
function openTrim(){
  if(!trim) return;
  trimOpen = true; video.pause(); previewing = false;
  $('trimBox').classList.remove('hidden');
  renderTrim();
  $('trimBox').scrollIntoView({behavior:'smooth', block:'nearest'});
}
function closeTrim(){
  trimOpen = false; cutStart = null; previewing = false; video.pause();
  $('trimBox').classList.add('hidden');
  if(trimmed() && !isKept(video.currentTime)) video.currentTime = snapKept(video.currentTime, 1);
  renderTrim();
}
function renderTrim(){
  if(!trim) return;
  const D = D_(), K = keptDur(), kr = keptRanges();
  const sum = trimmed()
    ? `Keeping <b>${fmtDur(K)}</b> of ${fmtDur(D)}${trim.cuts.length ? `, ${plural(trim.cuts.length,'cut')}` : ''}`
    : `Using the whole video (${fmtDur(D)})`;
  $('trimSum').innerHTML = sum;
  $('keepInfo').innerHTML = sum;
  $('batchRange').innerHTML = trimmed() ? `Uses the kept parts: <b>${fmtDur(K)}</b> of ${fmtDur(D)}` : `Uses the whole video (<b>${fmtDur(D)}</b>)`;
  $('keepBar').innerHTML = kr.map(([a,b]) => `<span style="left:${pct(a)};width:${(b-a)/D*100}%"></span>`).join('');
  // track overlays
  let h = '';
  if(trim.start > 0.01) h += `<div class="tshade" style="left:0;width:${pct(trim.start)}"></div>`;
  if(trim.end < D - 0.01) h += `<div class="tshade" style="left:${pct(trim.end)};right:0"></div>`;
  trim.cuts.forEach(([a,b]) => h += `<div class="tshade cut" style="left:${pct(a)};width:${(b-a)/D*100}%" title="Cut ${fmtT(a)} – ${fmtT(b)}"></div>`);
  kr.forEach(([a,b]) => h += `<div class="tkept" style="left:${pct(a)};width:${(b-a)/D*100}%"></div>`);
  if(cutStart != null){ const t = video.currentTime, a = Math.min(cutStart,t), b = Math.max(cutStart,t); h += `<div class="tshade pending" style="left:${pct(a)};width:${(b-a)/D*100}%"></div>`; }
  $('tlayer').innerHTML = h;
  $('hStart').style.left = pct(trim.start); $('hEnd').style.left = pct(trim.end);
  $('tph').style.left = pct(video.currentTime);
  $('tDur').textContent = fmtT(D); $('tMid').textContent = fmtT(D/2);
  if(document.activeElement !== $('tStart')) $('tStart').value = fmtT(trim.start);
  if(document.activeElement !== $('tEnd')) $('tEnd').value = fmtT(trim.end);
  // cut buttons
  $('cutFrom').classList.toggle('armed', cutStart != null);
  $('cutTo').disabled = cutStart == null;
  $('cutCancel').classList.toggle('hidden', cutStart == null);
  $('cutHint').textContent = cutStart != null ? `Cut starts at ${fmtT(cutStart)}. Play or step to where the unwanted part ends, then press …to here.` : '';
  $('cutList').innerHTML = trim.cuts.map(([a,b],i) => `<span class="chip"><button class="go" data-go="${a}" title="Show this part">✂ ${fmtT(a)} – ${fmtT(b)} <span style="color:var(--muted)">(${(b-a).toFixed(1)} s)</span></button><button data-rm="${i}" title="Keep this part again" aria-label="Remove cut">${ico('x')}</button></span>`).join('');
  $('cutList').querySelectorAll('[data-go]').forEach(b => b.onclick = () => { video.pause(); video.currentTime = +b.dataset.go; });
  $('cutList').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { trim.cuts.splice(+b.dataset.rm, 1); saveTrim(); });
  $('trimReset').disabled = !trimmed();
  $('trimBtn').classList.toggle('on', trimOpen);
  $('trimBtn').setAttribute('aria-expanded', String(trimOpen));
  $('trimBtn').title = trimOpen ? 'Hide the trimming options' : 'Show the trimming options';
  $('trimBtn').innerHTML = ico('scissors') + 'Trimming' + (trimmed() ? ` <span class="badge">${fmtDur(K)} of ${fmtDur(D)}</span>` : '');
  $('trimDone').textContent = trimmed() ? 'Done' : 'Use whole video';
  $('trimPreview').innerHTML = previewing ? ico('pause') + 'Stop preview' : ico('play') + 'Preview';
}
// track interactions: click to seek, drag handles
function trackTime(ev){ const r = $('ttrack').getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * D_(); }
function dragHandle(which){
  return ev => {
    ev.preventDefault(); ev.stopPropagation(); video.pause();
    const h = ev.currentTarget; h.setPointerCapture(ev.pointerId);
    const move = e => { const t = trackTime(e); if(which === 'start') trim.start = Math.max(0, Math.min(t, trim.end - 0.2)); else trim.end = Math.min(D_(), Math.max(t, trim.start + 0.2)); video.currentTime = which === 'start' ? trim.start : trim.end; renderTrim(); };
    const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); trim.cuts = normCuts(trim.cuts); saveTrim(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  };
}
$('hStart').addEventListener('pointerdown', dragHandle('start'));
$('hEnd').addEventListener('pointerdown', dragHandle('end'));
[['hStart', setStart, () => trim.start], ['hEnd', setEnd, () => trim.end]].forEach(([id, set, get]) => {
  $(id).addEventListener('keydown', e => {
    if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); e.stopPropagation();
    const d = (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 1/fps);
    set(get() + d); video.currentTime = get();
  });
});
$('ttrack').addEventListener('pointerdown', ev => { if(ev.target.closest('.thandle')) return; video.pause(); video.currentTime = trackTime(ev); });
$('setStart').onclick = () => setStart(video.currentTime);
$('setEnd').onclick = () => setEnd(video.currentTime);
$('tStart').onchange = e => { const t = parseT(e.target.value); if(isFinite(t)) setStart(t); else renderTrim(); };
$('tEnd').onchange = e => { const t = parseT(e.target.value); if(isFinite(t)) setEnd(t); else renderTrim(); };
$('cutFrom').onclick = markCutFrom;
$('cutTo').onclick = markCutTo;
$('cutCancel').onclick = () => { cutStart = null; renderTrim(); };
$('trimReset').onclick = () => { trim = {start:0, end:D_(), cuts:[]}; cutStart = null; saveTrim(); };
$('trimBtn').onclick = () => trimOpen ? closeTrim() : openTrim();
$('trimClose').onclick = closeTrim;
$('batchEditTrim').onclick = openTrim;
$('trimDone').onclick = () => { closeTrim(); toast(trimmed() ? `Trim saved. Frames will only come from the ${fmtDur(keptDur())} you kept.` : 'Using the whole video.'); };
$('trimPreview').onclick = () => {
  if(previewing){ previewing = false; video.pause(); renderTrim(); return; }
  const r = keptRanges(); if(!r.length){ toast('Nothing is kept: the trim removes the whole video.'); return; }
  previewing = true; cutStart = null;
  if(!isKept(video.currentTime) || video.currentTime >= r[r.length-1][1] - 0.05) video.currentTime = r[0][0];
  video.play(); renderTrim();
};
// During normal playback (trim closed) and Preview, jump over removed parts
function skipRemoved(){
  if(video.paused || !trim || !trimmed() || (trimOpen && !previewing)) return;
  const t = video.currentTime, r = keptRanges();
  if(isKept(t)) return;
  const last = r.length ? r[r.length-1][1] : 0;
  if(!r.length || t >= last - 0.01){ video.pause(); video.currentTime = Math.max(0, last - 0.001); if(previewing){ previewing = false; renderTrim(); } return; }
  video.currentTime = snapKept(t, 1);
}
video.addEventListener('timeupdate', skipRemoved);
(function loop(){
  if(video.requestVideoFrameCallback){ const cb = () => { skipRemoved(); if(trimOpen && cutStart != null) renderTrim(); video.requestVideoFrameCallback(cb); }; video.requestVideoFrameCallback(cb); }
})();
video.addEventListener('pause', () => { if(previewing){ previewing = false; renderTrim(); } });
video.addEventListener('seeked', () => { if(trimOpen && cutStart != null) renderTrim(); });
// Filmstrip of 12 frames behind the trim bar, built in the background
async function buildStrip(){
  const token = ++stripToken, D = D_();
  const cv = $('strip'), cx = cv.getContext('2d'); cx.fillStyle = '#05090b'; cx.fillRect(0, 0, cv.width, cv.height);
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
  v.style.cssText = 'position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(v); v.src = objUrl;
  await new Promise(r => { if(v.readyState >= 2) return r(); v.addEventListener('loadeddata', r, {once:true}); setTimeout(r, 5000); });
  const n = 12, w = cv.width / n, h = cv.height;
  for(let i = 0; i < n && token === stripToken; i++){
    await waitSeek(v, D * (i + 0.5) / n);
    if(token !== stripToken) break;
    const vw = v.videoWidth, vh = v.videoHeight; if(!vw) continue;
    const sc = Math.max(w / vw, h / vh), sw = w / sc, sh = h / sc;
    cx.drawImage(v, (vw - sw) / 2, (vh - sh) / 2, sw, sh, i * w, 0, w, h);
  }
  v.removeAttribute('src'); v.load(); v.remove();
}
