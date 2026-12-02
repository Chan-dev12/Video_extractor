// Blade Frame Extractor - Opening, changing and removing a video, and loading videos from Google Drive links.

// ================= loading video =================
$('drop').onclick = () => $('file').click();
$('drop').onkeydown = e => { if(e.key==='Enter'||e.key===' '){ e.preventDefault(); $('file').click(); } };
$('newVid').onclick = () => $('file').click();
$('file').onchange = e => { if(e.target.files[0]) load(e.target.files[0]); e.target.value=''; };
['dragenter','dragover'].forEach(ev=>document.addEventListener(ev,e=>{e.preventDefault(); if(curTab==='extract') $('drop').classList.add('over');}));
['dragleave','drop'].forEach(ev=>document.addEventListener(ev,e=>{e.preventDefault();$('drop').classList.remove('over');}));
document.addEventListener('drop', e=>{
  const f=e.dataTransfer?.files?.[0];
  if(f){ if(curTab!=='extract') showTab('extract'); load(f); return; }
  const link = (e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '').trim().split(/\s+/)[0];
  if(link && parseDriveLink(link)){ if(curTab!=='extract') showTab('extract'); openDrive(link); }
});

const isVideo = (name, type='') => type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v|ogv|avi)$/i.test(name);
// src (optional): {key, label} for videos that didn't come from a local file, e.g. Google Drive
function load(file, src={}){
  if(!isVideo(file.name, file.type)){ toast('That file isn\'t a video. Choose an MP4, WebM or MOV.'); return; }
  if(!src.key && driveCtl) driveCtl.abort();          // a dropped file wins over a Drive download in progress
  if(objUrl) URL.revokeObjectURL(objUrl);
  objUrl = URL.createObjectURL(file);
  curVid = {key: src.key || `${file.name}|${file.size}|${file.lastModified}`, name:file.name};
  session = null; trimOpen = false; cutStart = null; previewing = false;
  $('trimBox').classList.add('hidden');            // trimming only shows when the Trimming button is pressed
  video.src = objUrl;
  video.onerror = () => toast('This browser can\'t play that video format. Convert it to MP4 (H.264) or WebM.', 5000);
  video.onloadedmetadata = () => {
    $('emptyExtract').classList.add('hidden'); $('app').classList.remove('hidden');
    $('dur').textContent = fmtTime(video.duration);
    loadTrim(); buildStrip();
    $('info').innerHTML = `<dt>File</dt><dd>${esc(file.name)}</dd>${src.label ? `<dt>Source</dt><dd>${esc(src.label)}</dd>` : ''}<dt>Resolution</dt><dd>${video.videoWidth} × ${video.videoHeight}</dd><dt>Length</dt><dd class="mono">${fmtTime(video.duration)}</dd><dt>Size</dt><dd>${(file.size/1048576).toFixed(1)} MB</dd>`;
    detectFps(); updateUI();
    openTagModal(true, null, file.name);
  };
}
// Close the video in the app. Nothing is deleted: the file stays on disk and saved frames stay.
function unloadVideo(){
  if(busy){ toast('Stop the batch extract first, then remove the video.'); return; }
  const name = curVid.name;
  trimOpen = false; cutStart = null; previewing = false; $('trimBox').classList.add('hidden');
  stripToken++;                                     // stops a filmstrip that is still being built
  video.pause(); video.onerror = null; video.onloadedmetadata = null;
  video.removeAttribute('src'); video.load();
  if(objUrl){ URL.revokeObjectURL(objUrl); objUrl = null; }
  curVid = {key:'', name:''}; session = null; trim = null;
  $('info').innerHTML = ''; $('keepBar').innerHTML = ''; $('batchNote').textContent = '';
  $('app').classList.add('hidden'); $('emptyExtract').classList.remove('hidden');
  renderAll(); window.scrollTo({top:0});
  toast(`Removed ${name ? '“' + name + '”' : 'the video'} from the app. The video file and your saved frames are kept.`, 4500);
}
$('removeVid').onclick = unloadVideo;
function detectFps(){
  if(!video.requestVideoFrameCallback) return;
  const probe = document.createElement('video'); probe.muted = true; probe.src = objUrl; probe.playsInline = true;
  let last=null, diffs=[];
  const cb = (now, meta) => {
    if(last!==null){ const d=meta.mediaTime-last; if(d>0.004 && d<0.2) diffs.push(d); }
    last = meta.mediaTime;
    if(diffs.length < 20) probe.requestVideoFrameCallback(cb);
    else {
      probe.pause(); probe.removeAttribute('src'); probe.load();
      diffs.sort((a,b)=>a-b); const est = 1/diffs[Math.floor(diffs.length/2)];
      const best = [...$('fps').options].map(o=>+o.value).reduce((a,b)=>Math.abs(b-est)<Math.abs(a-est)?b:a);
      if(Math.abs(best-est)/est < 0.06){ $('fps').value=String(best); fps=best; updateUI(); }
    }
  };
  probe.requestVideoFrameCallback(cb); probe.play().catch(()=>{});
}

// ================= load from Google Drive =================
// Drive doesn't let a web page read its files directly, so the local server
// (server.py, started by start.bat) downloads the file and streams it to this page.
// The video then opens exactly like a dropped file.
let driveCtl = null, driveReady = null;
const VIDEO_TYPES = {mp4:'video/mp4', m4v:'video/mp4', mov:'video/quicktime', webm:'video/webm', mkv:'video/x-matroska', ogv:'video/ogg', avi:'video/x-msvideo'};
function parseDriveLink(s){
  s = String(s || '').trim();
  if(/^[\w-]{25,}$/.test(s)) return {id:s};                              // a bare file ID
  let u; try{ u = new URL(s); }catch(_){ return null; }
  if(!/^(drive|docs)\.google\.com$|^drive\.usercontent\.google\.com$/.test(u.hostname)) return null;
  if(/\/folders\//.test(u.pathname)) return {folder:true};
  if(/^\/(document|spreadsheets|presentation|forms)\//.test(u.pathname)) return {doc:true};
  const id = (u.pathname.match(/\/d\/([\w-]{10,})/) || [])[1] || u.searchParams.get('id');
  return id && /^[\w-]{10,}$/.test(id) ? {id, rk: u.searchParams.get('resourcekey') || ''} : null;
}
function driveMsg(html, bad=false){ const n = $('driveNote'); n.innerHTML = html; n.classList.toggle('bad', bad); }
function driveBusy(on){
  $('driveGo').classList.toggle('hidden', on); $('driveStop').classList.toggle('hidden', !on);
  $('driveLink').disabled = on; $('driveClose').disabled = on;
  $('driveProg').classList.toggle('hidden', !on); $('driveProg').firstElementChild.style.width = '0';
}
async function checkDrive(){
  if(driveReady !== null) return driveReady;
  try{ const r = await fetch('api/ping', {cache:'no-store'}); driveReady = r.ok && !!(await r.json()).drive; }
  catch(_){ driveReady = false; }
  if(!driveReady){
    driveMsg('Loading from Google Drive needs the app opened with <b>start.bat</b> (on a Mac or Linux, <b>start.sh</b>). Until then, download the video from Drive and add it as a file.', true);
    $('driveLink').disabled = $('driveGo').disabled = true;
  }
  return driveReady;
}
const driveModalOpen = () => $('driveModal').style.display === 'flex';
function openDrive(link){
  if(!$('app').classList.contains('hidden') && !driveModalOpen()){      // a video is open: use the dialog
    $('driveSlot').appendChild($('driveBox'));
    $('driveModal').style.display = 'flex';
    if(driveReady && !driveCtl) driveMsg('');
  }
  if(driveCtl) return;
  if(link){ $('driveLink').value = link; loadFromDrive(); }
  else setTimeout(() => $('driveLink').focus(), 50);
}
function closeDrive(){
  if(driveCtl) return;                                                   // cancel the download first
  $('driveModal').style.display = 'none';
  $('driveHome').appendChild($('driveBox'));
}
const fmtLeft = s => s < 60 ? `${Math.ceil(s)} s` : `${Math.ceil(s/60)} min`;
async function loadFromDrive(){
  if(driveCtl || !(await checkDrive())) return;
  const link = $('driveLink').value.trim(), d = parseDriveLink(link);
  if(!link){ driveMsg('Paste a Google Drive link first.', true); $('driveLink').focus(); return; }
  if(!d){ driveMsg('That isn\'t a Google Drive link. In Drive, right-click the video, choose <b>Share → Copy link</b>, and paste it here.', true); return; }
  if(d.folder){ driveMsg('That\'s a link to a folder. Open the folder, right-click the video, choose <b>Share → Copy link</b>, and paste that link here.', true); return; }
  if(d.doc){ driveMsg('That\'s a Google Docs, Sheets or Slides link, not a video.', true); return; }
  const ctl = driveCtl = new AbortController();
  driveBusy(true); driveMsg('Connecting to Google Drive…');
  try{
    const res = await fetch(`api/drive?id=${encodeURIComponent(d.id)}${d.rk ? '&rk='+encodeURIComponent(d.rk) : ''}`, {signal:ctl.signal, cache:'no-store'});
    if(!res.ok){ let m = ''; try{ m = (await res.json()).error; }catch(_){} throw new Error(m || `Google Drive returned an error (${res.status}). Try again.`); }
    let name = 'drive-video.mp4'; try{ name = decodeURIComponent(res.headers.get('X-File-Name') || '') || name; }catch(_){}
    let type = (res.headers.get('Content-Type') || '').split(';')[0].trim();
    if(!isVideo(name, type)){ ctl.abort(); throw new Error(`“${name}” isn't a video. Choose an MP4, WebM or MOV.`); }
    if(!type.startsWith('video/')) type = VIDEO_TYPES[name.split('.').pop().toLowerCase()] || 'video/mp4';
    const total = +res.headers.get('Content-Length') || 0, bar = $('driveProg').firstElementChild, t0 = performance.now();
    let got = 0, shown = 0;
    const show = () => {
      const secs = (performance.now() - t0) / 1000, rate = got / Math.max(secs, 1e-3);
      let s = `Downloading <b>${esc(name)}</b> · ${fmtBytes(got)}${total ? ' of ' + fmtBytes(total) : ''}`;
      if(secs > 1.5 && rate > 0){ s += ` · ${(rate/1e6).toFixed(1)} MB/s`; if(total > got) s += ` · about ${fmtLeft((total - got) / rate)} left`; }
      driveMsg(s); if(total) bar.style.width = (got / total * 100).toFixed(1) + '%';
    };
    show();
    const counted = res.body.pipeThrough(new TransformStream({transform(chunk, c){
      got += chunk.byteLength; const now = performance.now(); if(now - shown > 150){ shown = now; show(); } c.enqueue(chunk);
    }}));
    const blob = await new Response(counted).blob();
    if(total && blob.size < total) throw new Error('The download stopped before the end. Check the connection and try again.');
    const file = new File([blob], name, {type, lastModified: Date.parse(res.headers.get('X-File-Modified') || '') || Date.now()});
    driveCtl = null; driveBusy(false); driveMsg(''); $('driveLink').value = '';
    closeDrive();
    load(file, {key:'gdrive:' + d.id, label:'Google Drive'});
  }catch(e){
    if(ctl.signal.aborted && (e.name === 'AbortError' || e instanceof TypeError)) driveMsg('Download cancelled.');
    else if(e instanceof TypeError) driveMsg('The download was interrupted. Check that the start.bat window is still open and this computer is online, then try again.', true);
    else driveMsg(esc(e.message), true);
  }finally{
    if(driveCtl === ctl){ driveCtl = null; driveBusy(false); }
  }
}
$('driveForm').onsubmit = e => { e.preventDefault(); loadFromDrive(); };
$('driveLink').addEventListener('paste', () => setTimeout(() => { if(parseDriveLink($('driveLink').value)?.id) loadFromDrive(); }, 0));
$('driveStop').onclick = () => driveCtl?.abort();
$('driveVid').onclick = () => openDrive();
$('driveClose').onclick = closeDrive;
checkDrive();
