// Blade Frame Extractor - Shared constants, icons, app state, helpers, reverse numbering and browser storage (IndexedDB).

const $ = id => document.getElementById(id);
const video = $('video'), seek = $('seek');
const SIDES = [['LE','Leading edge'],['TE','Trailing edge'],['PS','Pressure side'],['SS','Suction side']];
const BLADES = ['1','2','3'];
const sideName = s => (SIDES.find(x=>x[0]===s)||[s,s])[1];

// ---------- icons ----------
const ICONS = {
  camera:'<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H7l1.5-2h7L17 6h1.5A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="12.5" r="3.5"/>',
  rotor:'<circle cx="12" cy="12" r="1.8"/><path d="M12 10.2V3.5M13.6 12.9l5.8 3.4M10.4 12.9l-5.8 3.4"/><path d="M12 22v-8"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  upload:'<path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  download:'<path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5"/><path d="M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  play:'<path d="M7 4.5v15l12-7.5z"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  stepback:'<path d="M6 5v14M19 5.5v13L9 12z"/>',
  stepfwd:'<path d="M18 5v14M5 5.5v13L15 12z"/>',
  jump:'<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4v4h4"/>',
  back:'<path d="M19 12H5m0 0 6-6m-6 6 6 6"/>',
  chev:'<path d="m6 9 6 6 6-6"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  warn:'<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  layers:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  link:'<path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/>',
  swap:'<path d="M7 4v16m0 0-3.5-3.5M7 20l3.5-3.5M17 20V4m0 0-3.5 3.5M17 4l3.5 3.5"/>',
  videox:'<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 10.5 6-3.5v10l-6-3.5"/><path d="m6.8 9.8 4.4 4.4m0-4.4-4.4 4.4"/>',
  spark:'<path d="M12 3.5 13.8 9 19.5 10.5 13.8 12 12 17.5 10.2 12 4.5 10.5 10.2 9z"/><path d="M18.5 16v4M16.5 18h4"/>'
};
const ico = (n, cls='i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]||''}</svg>`;
function paintIcons(root=document){ root.querySelectorAll('svg[data-i]').forEach(s=>{ s.setAttribute('viewBox','0 0 24 24'); s.setAttribute('aria-hidden','true'); s.innerHTML = ICONS[s.dataset.i]||''; s.removeAttribute('data-i'); }); }
paintIcons();

// ---------- airfoil cross-section (LE / TE / PS / SS) ----------
const AF_PATH = 'M48,80 C48,48 100,30 180,28 C270,26 350,56 412,82 C350,88 270,100 180,104 C100,108 48,106 48,80 Z';
const AF_ZONES = {
  LE:'0,0 104,0 104,150 0,150',
  TE:'340,0 440,0 440,150 340,150',
  SS:'104,0 340,0 340,82 104,72',
  PS:'104,72 340,82 340,150 104,150'
};
let afN = 0;
function airfoilSvg(selected, opts={}){
  const id = 'afc'+(afN++);
  const lab = opts.labels;
  const fill = s => s===selected ? 'var(--primary)' : (opts.done && opts.done.has(s) ? 'var(--done)' : 'var(--panel)');
  let g = `<defs><clipPath id="${id}"><path d="${AF_PATH}"/></clipPath></defs>`;
  for(const [s, pts] of Object.entries(AF_ZONES))
    g += `<polygon class="z" data-s="${s}" points="${pts}" clip-path="url(#${id})" fill="${fill(s)}"><title>${s} · ${sideName(s)}</title></polygon>`;
  g += `<path d="${AF_PATH}" fill="none" stroke="var(--ink)" stroke-width="${opts.stroke||3}"/>`;
  g += `<line x1="104" y1="38" x2="104" y2="104" stroke="var(--line2)" stroke-width="1.5" stroke-dasharray="4 4"/><line x1="340" y1="60" x2="340" y2="90" stroke="var(--line2)" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  if(lab){
    const T = (s,x,y,a) => `<text data-s="${s}" x="${x}" y="${y}" text-anchor="${a}" class="${s===selected?'on':''}">${s}</text>`;
    g += T('LE',40,85,'end') + T('TE',420,100,'start') + T('SS',222,16,'middle') + T('PS',222,140,'middle');
  }
  return g;
}

let fps = 30, fmt = 'png', objUrl = null, cancelled = false, busy = false;
let downloads = null;
let tag = {turbine:'', blade:'', side:''};
let session = null;
let curVid = {key:'', name:''};
let frames = [], logs = [];
let selTurbine = null, logFilter = '';

(async () => { try { if (window.claude && claude.use) downloads = await claude.use('downloads'); } catch(e) {} })();

// ================= helpers =================
const esc = s => String(s ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clean = s => String(s).trim().replace(/[\\/:*?"<>|]+/g,'').replace(/\s+/g,'_').replace(/_+/g,'_').replace(/^_|_$/g,'');
const tFolder = t => clean(t) || 'Turbine';
const folderPath = r => `${tFolder(r.turbine)}/Blade_${r.blade}/${r.side}`;
const fkey = r => `${r.turbine}|${r.blade}|${r.side}`;
const byOrder = (a,b) => a.session-b.session || a.time-b.time || a.id-b.id;
const natural = (a,b) => a.localeCompare(b, undefined, {numeric:true, sensitivity:'base'});
function fmtTime(t){ if(!isFinite(t)) t=0; const m=Math.floor(t/60), s=t-m*60; return String(m).padStart(2,'0')+':'+s.toFixed(3).padStart(6,'0'); }
function fmtDate(ts){ const d=new Date(ts); return d.toLocaleDateString(undefined,{day:'2-digit',month:'short',year:'numeric'})+', '+d.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}); }
function fmtBytes(b){ return b>1e9 ? (b/1e9).toFixed(2)+' GB' : (b/1e6).toFixed(1)+' MB'; }
function toast(msg, ms=2600){ const el=$('toast'); el.textContent=msg; el.style.display='block'; clearTimeout(toast._t); if(ms) toast._t=setTimeout(()=>el.style.display='none',ms); }
function ext(){ return fmt==='jpeg' ? 'jpg' : fmt; }
function tagReady(t=tag){ return !!(t.turbine && t.blade && t.side); }
const plural = (n, w) => `${n} ${w}${n===1?'':'s'}`;

// ---------- reverse numbering ----------
// Some blades are flown tip to root. Frames are still extracted in video order, but a side marked
// "reversed" is numbered from the last frame: of 20 frames, the 20th is _1 and the 1st is _20.
let reversed = new Set();
try{ reversed = new Set(JSON.parse(localStorage.getItem('fx_reversed') || '[]')); }catch(_){}
const isRev = r => reversed.has(fkey(r));
function saveReversed(){ try{ localStorage.setItem('fx_reversed', JSON.stringify([...reversed])); }catch(_){} }
function setReversed(r, on){
  const k = fkey(r); if(on) reversed.add(k); else reversed.delete(k);
  saveReversed(); renderAll();
  const n = framesWhere(r).length, where = `${r.turbine} / Blade ${r.blade} / ${r.side}`;
  toast(on ? (n > 1 ? `Reversed ${where}: the last frame is now _1 and the first is _${n}.` : `Reverse is on for ${where}. Frames are numbered from the last one.`)
           : `Normal order for ${where}: frames are numbered from the first one.`, 4500);
}

function seqMap(){
  const groups = {}, m = new Map();
  frames.forEach(f => (groups[fkey(f)] ??= []).push(f));
  Object.entries(groups).forEach(([k, g]) => { const n = g.length, rev = reversed.has(k); g.sort(byOrder).forEach((f,i) => m.set(f.id, rev ? n - i : i + 1)); });
  return m;
}
const nameOrder = (list, m = seqMap()) => [...list].sort((a,b) => m.get(a.id) - m.get(b.id));
function nameFor(f, m = seqMap()){ return `${tFolder(f.turbine)}_Blade_${f.blade}_${f.side}_${m.get(f.id)}.${f.ext}`; }
function framesWhere(p){ return frames.filter(f => (!p.turbine||f.turbine===p.turbine) && (!p.blade||f.blade===p.blade) && (!p.side||f.side===p.side) && (!p.session||f.session===p.session)).sort(byOrder); }
function turbineNames(){ return [...new Set([...frames.map(f=>f.turbine), ...logs.map(l=>l.turbine)])].sort(natural); }

const thumbUrls = new Map();
function thumbUrl(f){ if(!thumbUrls.has(f.id)) thumbUrls.set(f.id, URL.createObjectURL(f.thumb || f.blob)); return thumbUrls.get(f.id); }

// ================= storage (IndexedDB in this browser) =================
let idb = null, memId = 0;
function idbOpen(){
  return new Promise(res=>{
    try{
      const r = indexedDB.open('blade-frame-extractor', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        d.createObjectStore('frames', {keyPath:'id', autoIncrement:true});
        d.createObjectStore('log', {keyPath:'id', autoIncrement:true});
      };
      r.onsuccess = () => res(r.result);
      r.onerror = r.onblocked = () => res(null);
    }catch(e){ res(null); }
  });
}
function tx(store, mode, fn){
  return new Promise((res,rej)=>{
    const t = idb.transaction(store, mode); let out;
    const r = fn(t.objectStore(store)); if(r) r.onsuccess = () => out = r.result;
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
async function dbPut(store, rec){
  if(rec.id == null) delete rec.id;
  if(!idb){ if(rec.id == null) rec.id = ++memId; return rec.id; }
  const id = await tx(store, 'readwrite', s => s.put(rec)); rec.id = id; return id;
}
async function dbDel(store, id){ if(idb) await tx(store, 'readwrite', s => s.delete(id)); }
async function dbAll(store){ return idb ? (await tx(store, 'readonly', s => s.getAll())) || [] : []; }

async function initStore(){
  idb = await idbOpen();
  if(idb){ try{ frames = await dbAll('frames'); logs = await dbAll('log'); } catch(e){ idb = null; } }
  if(!idb){
    $('storeWarn').innerHTML = `${ico('warn')}<div><b>Frames won't be kept.</b> This browser is blocking storage, so the log and frames disappear when you close the page. Download your zips before you leave.</div>`;
    $('storeWarn').classList.remove('hidden');
    $('storeNote').textContent = 'Storage is blocked — nothing is kept after you close the page.';
  } else { try{ navigator.storage?.persist?.(); }catch(_){} }
  try{ const t = JSON.parse(localStorage.getItem('fx_lastTag')||'null'); if(t && t.turbine) tag = t; }catch(_){}
  renderAll();
}
