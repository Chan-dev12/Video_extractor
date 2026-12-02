// Blade Frame Extractor - Tabs and the "Tag this video" dialog, including reading turbine / blade / side from the file name.

// ================= tabs =================
let curTab = 'extract';
function showTab(t){
  curTab = t;
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on', b.dataset.tab===t));
  ['extract','turbines','log'].forEach(x=>$('tab-'+x).classList.toggle('hidden', x!==t));
  if(t!=='extract') video.pause();
  renderAll();
  window.scrollTo({top:0});
}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{ if(b.dataset.tab==='turbines') selTurbine=null; showTab(b.dataset.tab); });
function openTurbine(name){ selTurbine = name; showTab('turbines'); }

// ================= tag dialog =================
let draft = {}, onTagDone = null;
$('sideOpts').innerHTML = SIDES.map(([k,n])=>`<button type="button" data-v="${k}"><b>${k}</b><small>${n}</small></button>`).join('');
function tagModalOpen(){ return $('tagModal').style.display==='flex'; }

// ---------- read turbine / blade / side from the video's file name ----------
// e.g. "WTG-07_B1_PS.mp4", "wtg07 blade 2 suction side.mov", "T12-BL3-LE.mp4", "WTG7_Blade_C_LW.mp4"
const SIDE_RE = {
  LE:/(?:^|[^a-z])(?:le|leading ?edge|leading)(?![a-z])/,
  TE:/(?:^|[^a-z])(?:te|trailing ?edge|trailing)(?![a-z])/,
  PS:/(?:^|[^a-z])(?:ps|pressure ?side|pressure|ww|windward|upwind)(?![a-z])/,
  SS:/(?:^|[^a-z])(?:ss|suction ?side|suction|lw|leeward|downwind)(?![a-z])/
};
const BLADE_RE = /(?:^|[^a-z])(?:blade|blad|bld|bl|b) ?0*([1-3])(?![0-9])/;
const BLADE_ABC = /(?:^|[^a-z])(?:blade|bl) ?([abc])(?![a-z])/;
const TURBINE_RE = /(?:^|[^a-z])(?:(wtg|wea|wt|turbine)( ?)(\d{1,4})|t(\d{1,3}))(?![0-9])/;
function turbineRe(name){           // an existing turbine name, matched with or without separators / leading zeros
  const parts = String(name).toLowerCase().match(/[a-z]+|\d+/g); if(!parts) return null;
  const num = p => /^\d/.test(p);
  const body = parts.map(p => num(p) ? '0*' + p.replace(/^0+(?=\d)/, '') : p).join('[^a-z0-9]*');
  return new RegExp((num(parts[0]) ? '(?:^|[^0-9])' : '(?:^|[^a-z])') + '(' + body + ')' + (num(parts[parts.length-1]) ? '(?![0-9])' : '(?![a-z])'));
}
function detectTag(fileName){
  let n = ' ' + String(fileName || '').replace(/\.[a-z0-9]{2,4}$/i, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ') + ' ';
  const out = {};
  // turbine: a name you already use, else a WTG-07 / T12 style code
  let best = null;
  for(const t of turbineNames()){ const re = turbineRe(t), m = re && n.match(re); if(m && (!best || m[1].length > best.len)) best = {name:t, len:m[1].length, at:m.index + m[0].length - m[1].length}; }
  if(best){ out.turbine = best.name; n = n.slice(0, best.at) + ' '.repeat(best.len) + n.slice(best.at + best.len); }
  else {
    const m = n.match(TURBINE_RE);
    if(m){
      out.turbine = m[1] ? ({wtg:'WTG', wea:'WEA', wt:'WT', turbine:'Turbine'}[m[1]] + (m[2] ? '-' : '') + m[3]) : 'T' + m[4];
      n = n.replace(m[0], ' '.repeat(m[0].length));
    }
  }
  const b = n.match(BLADE_RE), abc = n.match(BLADE_ABC);
  if(b) out.blade = b[1]; else if(abc) out.blade = String('abc'.indexOf(abc[1]) + 1);
  const sides = Object.keys(SIDE_RE).filter(s => SIDE_RE[s].test(n));
  if(sides.length === 1) out.side = sides[0]; else if(sides.length > 1) out.sides = sides;
  return out;
}
// The next blade side of a turbine that has no frames yet, continuing on from the last tag
function nextOpenSide(turbine, blade, side, from){
  if(!clean(turbine || '')) return null;
  const t = turbine.toLowerCase();
  const done = new Set(frames.filter(f => f.turbine.toLowerCase() === t).map(f => f.blade + '|' + f.side));
  const seq = BLADES.flatMap(b => SIDES.map(([s]) => [b, s])).filter(([b, s]) => (!blade || b === blade) && (!side || s === side));
  const i0 = from && String(from.turbine || '').toLowerCase() === t ? seq.findIndex(([b, s]) => b === from.blade && s === from.side) + 1 : 0;
  for(let i = 0; i < seq.length; i++){ const [b, s] = seq[(i0 + i) % seq.length]; if(!done.has(b + '|' + s)) return {blade:b, side:s}; }
  return null;
}

function openTagModal(first, then, fileName){
  draft = {...tag}; onTagDone = then || null;
  let note = '', guessed = false;
  if(first && fileName){
    const d = detectTag(fileName), found = [], sug = [];
    if(d.turbine) draft.turbine = matchTurbine(d.turbine);
    if(!(d.blade && d.side)){
      const g = nextOpenSide(draft.turbine, d.blade, d.side, tag);
      if(g){ if(!d.blade){ draft.blade = g.blade; sug.push('Blade ' + g.blade); } if(!d.side){ draft.side = g.side; sug.push(g.side); } }
    }
    if(d.blade) draft.blade = d.blade;
    if(d.side) draft.side = d.side;
    if(d.turbine) found.push(esc(draft.turbine));
    if(d.blade) found.push('Blade ' + d.blade);
    if(d.side) found.push(`${d.side} (${sideName(d.side).toLowerCase()})`);
    const parts = [];
    if(found.length) parts.push(`Read from the file name: <b>${found.join(' · ')}</b>.`);
    else if(sug.length) parts.push('The file name doesn\'t say which blade side this is.');
    if(d.sides) parts.push(`The name mentions ${d.sides.join(' and ')}, so the side isn't set from it.`);
    if(sug.length){ guessed = true; parts.push(`Suggested <b>${sug.join(' · ')}</b>: the next one on ${esc(draft.turbine)} without frames.`); }
    if(parts.length) note = ico('spark') + `<div>${parts.join(' ')} Check it, then save.</div>`;
  }
  $('tagDetect').innerHTML = note;
  $('tagDetect').classList.toggle('hidden', !note);
  $('tagDetect').classList.toggle('guess', guessed);
  $('turbineIn').value = draft.turbine || '';
  const names = turbineNames();
  $('turbineList').innerHTML = names.map(n=>`<option value="${esc(n)}">`).join('');
  $('turbineChips').innerHTML = names.slice(0,10).map(n=>`<button type="button" data-n="${esc(n)}">${esc(n)}</button>`).join('');
  $('turbineChips').querySelectorAll('button').forEach(b=>b.onclick=()=>{ $('turbineIn').value=b.dataset.n; syncTag(); });
  $('tagCancel').classList.toggle('hidden', first && !tagReady());
  $('tagSub').textContent = first ? 'Which turbine, blade and side does it show?' : 'New frames will be saved here. Frames already saved stay where they are.';
  $('tagErr').textContent = ''; syncTag();
  $('tagModal').style.display = 'flex';
  setTimeout(()=>(note && tagReady(draft) ? $('tagSave') : $('turbineIn')).focus(), 50);
}
function matchTurbine(name){ const n = name.trim(); return turbineNames().find(x=>x.toLowerCase()===n.toLowerCase()) || n; }
function syncTag(){
  $('tagErr').textContent = '';
  draft.turbine = $('turbineIn').value.trim();
  $('bladeOpts').querySelectorAll('button').forEach(b=>b.classList.toggle('on', b.dataset.v===draft.blade));
  $('sideOpts').querySelectorAll('button').forEach(b=>b.classList.toggle('on', b.dataset.v===draft.side));
  $('turbineChips').querySelectorAll('button').forEach(b=>b.classList.toggle('on', b.dataset.n.toLowerCase()===draft.turbine.toLowerCase()));
  $('afPick').innerHTML = airfoilSvg(draft.side, {labels:true});
  $('afPick').querySelectorAll('[data-s]').forEach(z=>z.onclick=()=>{ draft.side=z.dataset.s; syncTag(); });
  $('tagPreview').textContent = tagReady(draft) && clean(draft.turbine) ? folderPath({...draft, turbine:matchTurbine(draft.turbine)}) + '/' : 'choose a turbine, blade and side';
}
$('turbineIn').oninput = syncTag;
$('bladeOpts').querySelectorAll('button').forEach(b=>b.onclick=()=>{ draft.blade=b.dataset.v; syncTag(); });
$('sideOpts').querySelectorAll('button').forEach(b=>b.onclick=()=>{ draft.side=b.dataset.v; syncTag(); });
$('tagCancel').onclick = () => { $('tagModal').style.display='none'; onTagDone=null; };
$('tagForm').onsubmit = e => {
  e.preventDefault(); syncTag();
  if(!clean(draft.turbine)){ $('tagErr').textContent='Enter the turbine name.'; $('turbineIn').focus(); return; }
  if(!draft.blade){ $('tagErr').textContent='Choose blade 1, 2 or 3.'; return; }
  if(!draft.side){ $('tagErr').textContent='Choose the side: LE, TE, PS or SS.'; return; }
  setTag({turbine:matchTurbine(draft.turbine), blade:draft.blade, side:draft.side});
  $('tagModal').style.display = 'none';
  if(onTagDone){ const f=onTagDone; onTagDone=null; f(); }
};
function setTag(t){
  const changed = fkey(t)!==fkey(tag);
  tag = {...t};
  if(changed) session = null;
  try{ localStorage.setItem('fx_lastTag', JSON.stringify(tag)); }catch(_){}
  renderAll();
}
$('editTag').onclick = () => openTagModal(false);
