// Blade Frame Extractor - Deleting frames, confirm dialog, downloads / zips and the image viewer.

// ================= delete =================
async function deleteFrames(list, silent){
  for(const f of list){
    await dbDel('frames', f.id);
    const l = logs.find(x=>x.id===f.session);
    if(l){ l.count = Math.max(0, l.count-1); await dbPut('log', l); }
    if(thumbUrls.has(f.id)){ URL.revokeObjectURL(thumbUrls.get(f.id)); thumbUrls.delete(f.id); }
  }
  const ids = new Set(list.map(f=>f.id));
  frames = frames.filter(f=>!ids.has(f.id));
  if(!silent) renderAll();
}
function ask(title, msg, yes='OK', danger=false){
  return new Promise(res=>{
    $('askTitle').textContent=title; $('askMsg').textContent=msg; $('askYes').textContent=yes;
    $('askYes').style.background = danger ? 'var(--tip)' : ''; $('askYes').style.borderColor = danger ? 'var(--tip)' : '';
    $('askModal').style.display='flex'; setTimeout(()=>$('askNo').focus(), 30);
    const done = v => { $('askModal').style.display='none'; res(v); };
    $('askYes').onclick = () => done(true); $('askNo').onclick = () => done(false);
  });
}

// ================= downloads =================
async function save(filename, data){
  if(downloads){
    try{ await downloads.save({filename, data}); toast('Downloaded '+filename); return true; }
    catch(e){
      if(e && e.code==='declined') return false;
      if(e && e.code==='rate_limited'){ toast('Another download is waiting for confirmation. Try again in a moment.'); return false; }
      if(e && e.code==='too_large'){ toast('That zip is too large to save here. Download one blade or side at a time.', 5000); return false; }
    }
  }
  // Running locally: a normal browser download straight to the Downloads folder
  try{
    const blob = data instanceof Blob ? data : new Blob([data], {type: filename.endsWith('.csv') ? 'text/csv' : 'application/octet-stream'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url), 60000);
    toast('Downloaded '+filename); return true;
  }catch(e){ toast('The download failed. Try again, or download one blade at a time.', 5000); return false; }
}
async function downloadZip(list, zipName, logList){
  if(!list.length){ toast('There are no frames to download yet.'); return; }
  if(typeof JSZip==='undefined'){ toast('The zip tool didn\'t load. Check your connection and reload the page.'); return; }
  const z = new JSZip(), m = seqMap();
  list.forEach(f => z.file(`${folderPath(f)}/${nameFor(f, m)}`, f.blob));
  if(logList && logList.length){ const t=tFolder(list[0].turbine); z.file(`${t}/${t}_log.csv`, logCsv(logList)); }
  toast(`Zipping ${plural(list.length,'frame')}… 0%`, 0);
  const blob = await z.generateAsync({type:'blob', compression:'STORE'}, meta=>{ $('toast').textContent=`Zipping ${plural(list.length,'frame')}… ${Math.floor(meta.percent)}%`; });
  $('toast').style.display='none';
  await save(`${zipName}.zip`, blob);
}

// ================= viewer =================
let vFrame=null, vUrl=null;
function openViewer(f){
  vFrame=f; if(vUrl) URL.revokeObjectURL(vUrl); vUrl=URL.createObjectURL(f.blob);
  $('vImg').src=vUrl; $('vName').textContent=`${folderPath(f)}/${nameFor(f)}`;
  $('viewer').style.display='flex';
}
function closeViewer(){ $('viewer').style.display='none'; if(vUrl){ URL.revokeObjectURL(vUrl); vUrl=null; } vFrame=null; }
$('vClose').onclick=closeViewer;
$('viewer').onclick=e=>{ if(e.target.id==='viewer') closeViewer(); };
$('vDl').onclick=()=>{ if(vFrame) save(nameFor(vFrame), vFrame.blob); };
