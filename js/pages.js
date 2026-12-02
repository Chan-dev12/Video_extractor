// Blade Frame Extractor - Rendering the Extract, Turbines and Log pages.

// ================= rendering =================
function renderAll(){
  const names = turbineNames();
  $('tCount').textContent = names.length;
  $('lCount').textContent = logs.length;
  renderQuick(names);
  if(curTab==='extract') renderExtract();
  if(curTab==='turbines') renderTurbines();
  if(curTab==='log') renderLog();
}
function renderQuick(names){
  const q = $('quick');
  if(!names.length){ q.innerHTML = '<div class="empty">Turbines you tag will be listed here.</div>'; return; }
  q.innerHTML = '';
  names.forEach(n=>{
    const st = turbineStats(n);
    const b = document.createElement('button');
    b.className = (curTab==='turbines' && selTurbine===n) ? 'on' : '';
    b.innerHTML = `<svg viewBox="-130 -130 260 260" width="22" height="22">${rotorSvg(st, {mini:true})}</svg><span class="nm">${esc(n)}</span><span class="p">${st.coreDone}/12</span>`;
    b.title = `${n}: ${st.coreDone} of 12 sides done`;
    b.onclick = () => openTurbine(n);
    q.appendChild(b);
  });
}
function thumbCard(f, n, opts={}){
  const d = document.createElement('div'); d.className='thumb';
  const canJump = opts.jump && f.vid===curVid.key && objUrl;
  d.innerHTML = `<img alt="Frame ${n}" loading="lazy"><span class="num">${n}</span><div class="meta"><span class="t mono">${fmtTime(f.time)}</span>${canJump?`<button data-a="jump" title="Show this moment in the video" aria-label="Show in video">${ico('jump')}</button>`:''}<button data-a="dl" title="Download" aria-label="Download">${ico('download')}</button><button data-a="rm" title="Delete" aria-label="Delete" class="danger">${ico('trash')}</button></div>`;
  d.querySelector('img').src = thumbUrl(f);
  d.querySelector('img').onclick = () => openViewer(f);
  d.querySelectorAll('button').forEach(b=>b.onclick=async()=>{
    if(b.dataset.a==='jump'){ showTab('extract'); video.pause(); video.currentTime=f.time; }
    if(b.dataset.a==='dl') save(nameFor(f), f.blob);
    if(b.dataset.a==='rm') deleteFrames([f]);
  });
  return d;
}
function renderExtract(){
  if(tagReady()){
    $('crumbs').innerHTML = `<span>${esc(tag.turbine)}</span><span class="sep">/</span><span>Blade ${tag.blade}</span><span class="sep">/</span><span>${tag.side}</span><span class="sn">${sideName(tag.side)}</span>`;
    $('ctxAf').innerHTML = airfoilSvg(tag.side, {stroke:5});
  } else { $('crumbs').innerHTML = '<span class="sn">Not tagged yet</span>'; $('ctxAf').innerHTML = airfoilSvg(null, {stroke:5}); }
  const m = seqMap();
  const list = tagReady() ? nameOrder(framesWhere(tag), m) : [];
  $('galTitle').textContent = tagReady() ? `Blade ${tag.blade} ${sideName(tag.side).toLowerCase()} frames` : 'Frames';
  $('cnt').textContent = list.length;
  $('zipSide').disabled = !list.length;
  $('dedupeSide').disabled = list.length < 2;
  const rev = tagReady() && isRev(tag);
  $('revSide').disabled = !tagReady();
  $('revSide').classList.toggle('on', rev);
  $('revSide').setAttribute('aria-pressed', String(rev));
  $('revSide').innerHTML = ico('swap') + (rev ? 'Reversed' : 'Reverse');
  $('revNote').classList.toggle('hidden', !rev);
  $('revNote').innerHTML = rev ? `${ico('swap')}<span><b>Reverse is on for this side</b> (video flown tip to root). Frames are extracted in the normal way, then numbered from the last one${list.length > 1 ? `: the last frame is <span class="mono">_1</span>, the first is <span class="mono">_${list.length}</span>` : ''}. Press Reversed to go back to normal order.</span>` : '';
  $('openTurbine').classList.toggle('hidden', !tagReady() || !frames.some(f=>f.turbine===tag.turbine));
  const g = $('gallery'); g.innerHTML='';
  if(!list.length){ g.innerHTML='<div class="empty">No frames for this side yet. Capture one, or use Batch extract.</div>'; return; }
  list.forEach(f=>g.appendChild(thumbCard(f, m.get(f.id), {jump:true})));
}
$('zipSide').onclick = () => downloadZip(framesWhere(tag), `${tFolder(tag.turbine)}_Blade_${tag.blade}_${tag.side}`);
$('dedupeSide').onclick = () => removeDuplicates({...tag});
$('revSide').onclick = () => { if(tagReady()) setReversed({...tag}, !isRev(tag)); };
function syncDupUI(){
  $('dupOn').checked = dupOn;
  $('dupWrap').classList.toggle('hidden', !dupOn);
  $('dupLevel').querySelectorAll('button').forEach(b=>b.classList.toggle('on', b.dataset.v===dupLevel));
  try{ localStorage.setItem('fx_dup', JSON.stringify({on:dupOn, level:dupLevel})); }catch(_){}
}
$('dupOn').onchange = e => { dupOn = e.target.checked; syncDupUI(); };
$('dupLevel').querySelectorAll('button').forEach(b=>b.onclick=()=>{ dupLevel=b.dataset.v; syncDupUI(); });
syncDupUI();
$('openTurbine').onclick = () => openTurbine(tag.turbine);

function turbineStats(name){
  const fr = frames.filter(f=>f.turbine===name);
  const done = new Set(fr.map(f=>f.blade+'|'+f.side));
  const perBlade = Object.fromEntries(BLADES.map(b=>[b, SIDES.filter(([s])=>done.has(b+'|'+s)).length]));
  const coreDone = Object.values(perBlade).reduce((a,b)=>a+b,0);
  const last = Math.max(0, ...logs.filter(l=>l.turbine===name).map(l=>l.updated||l.ts));
  return {fr, done, perBlade, coreDone, last, bytes: fr.reduce((a,f)=>a+(f.blob?.size||0),0)};
}

// Rotor: each blade fills from root to tip as its 4 sides are done; red tip band like real blades
let rotN = 0;
const BLADE_PATH = 'M-10,-16 C-19,-48 -15,-86 -6,-118 L6,-118 C14,-86 20,-48 10,-16 Z';
function rotorSvg(st, opts={}){
  let g = '';
  BLADES.forEach((b,i)=>{
    const k = st.perBlade[b] || 0, frac = k/4, id = 'rc'+(rotN++);
    const col = k===4 ? 'var(--done)' : 'var(--primary)';
    const y = -16 - frac*102;
    g += `<g class="bl" data-b="${b}" transform="rotate(${i*120})">
      <defs><clipPath id="${id}"><rect x="-30" y="${y}" width="60" height="${-16-y+1}"/></clipPath></defs>
      <path class="base" d="${BLADE_PATH}" fill="${opts.mini?'#2A3D4A':'var(--panel2)'}" stroke="${opts.mini?'none':'var(--line2)'}" stroke-width="2"/>
      ${k?`<path d="${BLADE_PATH}" fill="${col}" clip-path="url(#${id})"/>`:''}
      <path d="M-6.4,-104 L6.4,-104 L6,-118 L-6,-118 Z" fill="var(--tip)"/>
      ${opts.mini?'':`<title>Blade ${b}: ${k} of 4 sides done</title>`}
    </g>`;
    if(!opts.mini){
      const a = (i*120-90)*Math.PI/180, r = 146;
      const lx = Math.cos(a)*r, ly = Math.sin(a)*r;
      g += `<text x="${lx.toFixed(1)}" y="${(ly+5).toFixed(1)}" text-anchor="middle" style="font:600 15px 'IBM Plex Sans',system-ui,sans-serif;fill:var(--ink)">B${b}<tspan style="font-weight:400;fill:var(--muted)"> ${k}/4</tspan></text>`;
    }
  });
  g += `<circle r="${opts.mini?20:17}" fill="${opts.mini?'#3FB5BF':'var(--ink)'}"/>`;
  if(!opts.mini) g += `<circle r="6" fill="var(--panel)"/>`;
  return g;
}

function renderTurbines(){
  const root = $('turbinesView'); root.innerHTML='';
  const names = turbineNames();
  if(selTurbine && !names.includes(selTurbine)) selTurbine = null;
  if(selTurbine) return renderTurbineDetail(root, selTurbine);

  root.insertAdjacentHTML('beforeend', `<div class="ph"><h1>Turbines</h1><span class="count">${names.length}</span><div class="spacer"></div><span class="sub" id="usage" style="font-size:13px"></span></div>`);
  navigator.storage?.estimate?.().then(e=>{ const u=$('usage'); if(u && e) u.textContent=`${fmtBytes(e.usage||0)} of browser storage used`; }).catch(()=>{});
  if(!names.length){
    root.insertAdjacentHTML('beforeend','<div class="empty">No turbines yet. Upload a video on the Extract page and tag it with a turbine name.</div>');
    return;
  }
  const wrap = document.createElement('div'); wrap.className='tlist'; root.appendChild(wrap);
  names.forEach(name=>{
    const st = turbineStats(name);
    const c = document.createElement('div'); c.className='panel tcard'; c.tabIndex=0; c.setAttribute('role','button');
    c.innerHTML = `<svg class="rotor" viewBox="-130 -130 260 260">${rotorSvg(st,{mini:false, nolabel:true})}</svg>
      <div><div class="nm">${esc(name)}</div>
      <div class="sub">${plural(st.fr.length,'frame')}${st.last?`, last ${fmtDate(st.last)}`:''}</div>
      <div class="frac"><b>${st.coreDone}</b><span class="sub">of 12 blade sides done</span></div></div>`;
    c.querySelectorAll('text').forEach(t=>t.remove());
    c.onclick = () => openTurbine(name);
    c.onkeydown = e => { if(e.key==='Enter') openTurbine(name); };
    wrap.appendChild(c);
  });
}
function renderTurbineDetail(root, name){
  const st = turbineStats(name), m = seqMap();
  const head = document.createElement('div'); head.className='ph';
  head.innerHTML = `<button class="quiet icon" data-a="back" title="All turbines" aria-label="All turbines">${ico('back')}</button><h1>${esc(name)}</h1>
    <span class="count">${plural(st.fr.length,'frame')}, ${fmtBytes(st.bytes)}</span><div class="spacer"></div>
    <button data-a="del" class="danger">${ico('trash')}Delete turbine</button>
    <button data-a="dl" class="primary" ${st.fr.length?'':'disabled'}>${ico('download')}Download all blades</button>`;
  head.querySelector('[data-a=back]').onclick = () => { selTurbine=null; renderAll(); };
  head.querySelector('[data-a=dl]').onclick = () => downloadZip(framesWhere({turbine:name}), tFolder(name), logs.filter(l=>l.turbine===name));
  head.querySelector('[data-a=del]').onclick = async () => {
    if(!(await ask(`Delete ${name}?`, `This deletes all ${plural(st.fr.length,'frame')} and the log entries for ${name} from this browser. Download it first if you still need the images.`, 'Delete turbine', true))) return;
    await deleteFrames(framesWhere({turbine:name}), true);
    for(const l of logs.filter(l=>l.turbine===name)) await dbDel('log', l.id);
    [...reversed].filter(k=>k.startsWith(name+'|')).forEach(k=>reversed.delete(k)); saveReversed();
    logs = logs.filter(l=>l.turbine!==name); selTurbine=null; renderAll(); toast(`Deleted ${name}`);
  };
  root.appendChild(head);

  const extraBlades = [...new Set(st.fr.map(f=>f.blade))].filter(b=>!BLADES.includes(b)).sort(natural);
  const blades = [...BLADES, ...extraBlades];

  // hero: rotor + matrix
  const hero = document.createElement('div'); hero.className='panel hero';
  let mx = '<table class="matrix"><tr><th></th>' + SIDES.map(([s,n])=>`<th><b>${s}</b>${n}</th>`).join('') + '</tr>';
  blades.forEach(b=>{
    mx += `<tr><th class="bl" data-b="${esc(b)}">Blade ${esc(b)}</th>` + SIDES.map(([s])=>{
      const n = st.fr.filter(f=>f.blade===b && f.side===s).length;
      return `<td class="${n?'on':''}" data-b="${esc(b)}" data-s="${s}" title="Blade ${esc(b)} ${sideName(s).toLowerCase()}: ${plural(n,'frame')}">${n||'–'}</td>`;
    }).join('') + '</tr>';
  });
  mx += '</table>';
  hero.innerHTML = `<div class="rwrap"><svg class="rotor" viewBox="-172 -168 344 336">${rotorSvg(st)}</svg></div>
    <div><h2>${st.coreDone} of 12 blade sides done</h2><p class="hint">Frame counts for each blade side. Click a blade or a count to jump to its frames.</p>
    <div style="margin-top:12px">${mx}</div>
    <div class="legend"><span><i style="background:var(--done)"></i>Side has frames</span><span><i style="background:var(--panel2);border:1px solid var(--line)"></i>Not extracted yet</span></div></div>`;
  root.appendChild(hero);

  blades.forEach(b=>{
    const bf = st.fr.filter(f=>f.blade===b);
    const sec = document.createElement('div'); sec.className='panel bladeSec'; sec.id='blade-'+b;
    const dots = SIDES.map(([s])=>`<i class="${bf.some(f=>f.side===s)?'on':''}" title="${s}"></i>`).join('');
    sec.innerHTML = `<div class="bh"><span class="chev">${ico('chev')}</span><h3>Blade ${esc(b)}</h3><div class="dots">${dots}</div><span class="sub" style="color:var(--muted);font-size:13px">${plural(bf.length,'frame')}</span><div class="spacer"></div><button class="sm" data-a="dlb" ${bf.length?'':'disabled'}>${ico('download')}Download blade ${esc(b)}</button></div><div class="bb"></div>`;
    sec.querySelector('.bh').onclick = e => { if(!e.target.closest('button')) sec.classList.toggle('collapsed'); };
    sec.querySelector('[data-a=dlb]').onclick = () => downloadZip(framesWhere({turbine:name, blade:b}), `${tFolder(name)}_Blade_${b}`, logs.filter(l=>l.turbine===name && l.blade===b));
    const body = sec.querySelector('.bb');
    SIDES.forEach(([s,n])=>{
      const sf = nameOrder(bf.filter(f=>f.side===s), m);
      const here = {turbine:name, blade:b, side:s}, rev = isRev(here);
      const sd = document.createElement('div'); sd.className='sideBlock'; sd.id=`side-${b}-${s}`;
      sd.innerHTML = `<div class="sh"><svg class="af" viewBox="0 0 440 150">${airfoilSvg(s,{stroke:6})}</svg><span class="tag ${sf.length?'':'off'}">${s}</span><b>${n}</b><span class="m">${plural(sf.length,'frame')}${rev?' · numbered in reverse':''}</span><div class="spacer"></div>${sf.length>1?`<button class="sm quiet" data-a="dds">${ico('layers')}Remove duplicates</button>`:''}${sf.length||rev?`<button class="sm quiet toggle ${rev?'on':''}" data-a="rev" aria-pressed="${rev}" title="For videos flown tip to root: number this side's frames from the last one">${ico('swap')}${rev?'Reversed':'Reverse'}</button>`:''}${sf.length?`<button class="sm quiet" data-a="dls">${ico('download')}Download ${s}</button>`:''}</div>`;
      const rb = sd.querySelector('[data-a=rev]'); if(rb) rb.onclick = () => setReversed(here, !rev);
      if(sf.length){
        sd.querySelector('[data-a=dls]').onclick = () => downloadZip(sf, `${tFolder(name)}_Blade_${b}_${s}`);
        const dds = sd.querySelector('[data-a=dds]'); if(dds) dds.onclick = () => removeDuplicates({turbine:name, blade:b, side:s});
        const g = document.createElement('div'); g.className='gallery small';
        sf.forEach(f=>g.appendChild(thumbCard(f, m.get(f.id), {jump:true})));
        sd.appendChild(g);
      } else {
        const none = document.createElement('div'); none.className='none';
        none.innerHTML = `<span>No frames yet.</span><button class="sm">${ico('camera')}Extract this side</button>`;
        none.querySelector('button').onclick = () => extractFor({turbine:name, blade:b, side:s});
        sd.appendChild(none);
      }
      body.appendChild(sd);
    });
    root.appendChild(sec);
  });
  const goBlade = b => { const el=$('blade-'+b); el?.classList.remove('collapsed'); el?.scrollIntoView({behavior:'smooth', block:'start'}); };
  hero.querySelectorAll('td').forEach(td=>td.onclick=()=>{ $('blade-'+td.dataset.b)?.classList.remove('collapsed'); $(`side-${td.dataset.b}-${td.dataset.s}`)?.scrollIntoView({behavior:'smooth', block:'center'}); });
  hero.querySelectorAll('th.bl').forEach(th=>th.onclick=()=>goBlade(th.dataset.b));
  hero.querySelectorAll('.rotor .bl').forEach(g=>g.onclick=()=>goBlade(g.dataset.b));
}
function extractFor(t){
  setTag(t); showTab('extract');
  if(!objUrl) $('file').click();
  else toast(`New frames now go to ${t.turbine} / Blade ${t.blade} / ${t.side}. Load the video for this side, or keep using this one.`, 4500);
}

function renderLog(){
  const names = turbineNames();
  if(logFilter && !names.includes(logFilter)) logFilter='';
  $('logFilter').innerHTML = '<option value="">All turbines</option>' + names.map(n=>`<option ${n===logFilter?'selected':''} value="${esc(n)}">${esc(n)}</option>`).join('');
  const list = logs.filter(l=>!logFilter || l.turbine===logFilter).sort((a,b)=>b.ts-a.ts);
  $('logCsv').disabled = !list.length;
  const v = $('logView');
  if(!list.length){ v.innerHTML='<div class="empty">Nothing logged yet. Each video you extract frames from is added here.</div>'; return; }
  v.innerHTML = `<div class="panel tablewrap"><table class="log"><thead><tr><th>Date</th><th>Turbine</th><th>Blade</th><th>Side</th><th>Video</th><th>Kept</th><th class="num">Frames</th><th><span class="hidden">Actions</span></th></tr></thead><tbody>` +
    list.map(l=>`<tr><td>${fmtDate(l.ts)}</td><td><a data-t="${esc(l.turbine)}">${esc(l.turbine)}</a></td><td>Blade ${esc(l.blade)}</td><td><span class="tag">${esc(l.side)}</span> ${sideName(l.side)}${isRev(l)?` <span class="tag" title="This side's frames are numbered in reverse (tip to root)">reversed</span>`:''}</td><td class="vid mono" title="${esc(l.video||'')}">${esc(l.video||'–')}</td><td title="${l.kept&&l.kept.ranges?esc(rangesText(l.kept.ranges)):''}">${keptLabel(l.kept)}</td><td class="num">${l.count}</td><td class="act"><button class="quiet icon danger" data-del="${l.id}" title="Delete this entry and its frames" aria-label="Delete entry">${ico('trash')}</button></td></tr>`).join('') + '</tbody></table></div>';
  v.querySelectorAll('a[data-t]').forEach(a=>a.onclick=()=>openTurbine(a.dataset.t));
  v.querySelectorAll('button[data-del]').forEach(b=>b.onclick=()=>deleteLogEntry(logs.find(l=>l.id===+b.dataset.del)));
}
async function deleteLogEntry(l){
  if(!l) return;
  const fr = framesWhere({session:l.id});
  const where = `${l.turbine} / Blade ${l.blade} / ${l.side}`;
  const msg = fr.length
    ? `This also deletes the ${plural(fr.length,'frame')} it saved to ${where}. Other frames in that folder are kept and renumbered.`
    : `It has no frames left in ${where}.`;
  if(!(await ask('Delete this log entry?', msg, fr.length ? `Delete entry and ${plural(fr.length,'frame')}` : 'Delete entry', true))) return;
  await deleteFrames(fr, true);
  await dbDel('log', l.id);
  logs = logs.filter(x=>x!==l);
  if(session && session.id===l.id) session = null;
  renderAll(); toast('Log entry deleted');
}
$('logFilter').onchange = e => { logFilter = e.target.value; renderLog(); };
function logCsv(list){
  const rows = [['Date','Time','Turbine','Blade','Side','Side name','Video','Video length (s)','Kept (s)','Cuts','Kept parts','Frames','Numbering']];
  [...list].sort((a,b)=>a.ts-b.ts).forEach(l=>{ const d=new Date(l.ts), k=l.kept;
    rows.push([d.toLocaleDateString('en-CA'), d.toTimeString().slice(0,8), l.turbine, 'Blade '+l.blade, l.side, sideName(l.side), l.video||'',
      k?k.total.toFixed(1):'', k?k.kept.toFixed(1):'', k?k.cuts:'', k?rangesText(k.ranges):'', l.count, isRev(l)?'Reversed (tip to root)':'Normal']); });
  return rows.map(r=>r.map(c=>{ c=String(c); return /[",\r\n]/.test(c) ? '"'+c.replace(/"/g,'""')+'"' : c; }).join(',')).join('\r\n');
}
$('logCsv').onclick = () => {
  const list = logs.filter(l=>!logFilter || l.turbine===logFilter);
  save(`${logFilter ? tFolder(logFilter)+'_' : ''}inspection_log.csv`, logCsv(list));
};
