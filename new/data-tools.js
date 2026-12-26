import {S,esc,TODAY,money,locale} from './core.js';import {modal,closeModal,btn,toast} from './ui.js';import {icon} from './icons.js';
const api=()=>window.parent.TrackDashboardUI;
function download(data,suffix='backup'){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=(S.profile.brand==='Track MRP'?'trackmrp':'trackcmg')+'-'+suffix+'-'+TODAY+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function dataTools(){
 const backup=api().backup(),snaps=(api().snapshots?.()||[]);
 const snapHtml=snaps.length?`<h3>Copias automáticas en este dispositivo</h3><p class="form-hint">Se guardan automáticamente al sincronizar o editar para proteger tus datos.</p><div class="snapshot-list">${snaps.map((s,i)=>{const c=s.counts||{};const when=s.at?new Date(s.at).toLocaleString(locale(),{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';return `<div class="snapshot-item"><div><b>${esc(when)}</b><small>${c.holdings||0} pos · ${c.brokers||0} brokers · ${c.watchlist||0} seg · ${c.workouts||0} gym · ${c.games||0} juegos</small></div>${btn('Revisar','restore-snapshot',`data-index="${i}"`,'small')}</div>`;}).join('')}</div>`:'';
 const d=modal(`<h2>Copias y datos</h2><div class="editor-menu">${btn(icon('download',18)+' Descargar copia JSON','export-data')}${btn(icon('upload',18)+' Importar copia JSON completa','import-data')}${S.capabilities.brokers?btn(icon('shield',18)+' Importar configuración de brokers (.json)','import-brokers'):''}${backup?btn(icon('undo',18)+' Revisar copia anterior al último cambio','restore-backup'):''}${btn(icon('chart',18)+' Editar histórico','history-editor')}</div>${snapHtml}<p class="form-hint">Antes de importar se valida el archivo y se guarda una copia automática del estado actual.</p>`,{wide:true});
 return d;
}
export function exportData(){download(api().read().data);toast('Copia descargada');}
export function importBrokersModal(){
 const d=modal(`<span class="eyebrow">BROKERS</span><h2>Importar configuración de brokers</h2><p>Restaura tus saldos de brokers (IBKR, Trading212, Degiro, XTB) sin sobrescribir tus posiciones, libros, juegos ni entrenamientos recientes.</p><label class="form-field">Archivo JSON de brokers (formato trackcmg-brokers)<input id="brokerSetupFile" type="file" accept=".json,application/json"></label><label class="form-field">O pega el JSON aquí<textarea id="brokerSetupText" rows="7" spellcheck="false" placeholder='{"format":"trackcmg-brokers","brokers":[...],"positions":[]}'></textarea></label><p class="form-error" id="brokerSetupErr" role="alert"></p><div class="modal-actions">${btn('Cancelar','close','','ghost')}<button class="btn primary" id="applyBrokerSetup">${icon('check',16)} Restaurar brokers</button></div>`,{wide:true});
 d.querySelector('#brokerSetupFile').onchange=async e=>{const file=e.target.files[0];if(file)d.querySelector('#brokerSetupText').value=await file.text();};
 d.querySelector('#applyBrokerSetup').onclick=()=>{
  const raw=d.querySelector('#brokerSetupText').value.trim();
  const errEl=d.querySelector('#brokerSetupErr');errEl.textContent='';
  if(!raw){errEl.textContent='Selecciona un archivo o pega el JSON de brokers.';return;}
  download(api().read().data,'antes-de-brokers');
  const res=api().importBrokerSetup(raw);
  if(!res.ok){errEl.textContent=res.error||'No se pudo importar.';return;}
  closeModal();S.ui.page='portfolio';S.ui.portfolioTab='brokers';
  window.dispatchEvent(new CustomEvent('dashboard-state',{detail:api().read()}));
  toast(`${res.count} brokers restaurados y sincronizando…`);
 };
}
export function importData(prefill=''){
 const d=modal(`<h2>Importar copia JSON</h2><label class="form-field">Archivo JSON<input id="nativeImportFile" type="file" accept=".json,application/json"></label><label class="form-field">O pega el JSON<textarea id="nativeImportText" rows="6" spellcheck="false">${esc(prefill)}</textarea></label><button class="btn primary" id="analyzeNativeImport">Analizar</button><div id="nativeImportPreview"></div>`,{wide:true});let staged;
 d.querySelector('#nativeImportFile').onchange=async e=>{const file=e.target.files[0];if(file)d.querySelector('textarea').value=await file.text();};
 d.querySelector('#analyzeNativeImport').onclick=()=>{
  staged=api().analyzeImport(d.querySelector('textarea').value);const preview=d.querySelector('#nativeImportPreview');
  if(!staged.ok){preview.innerHTML=`<p class="form-error">${(staged.errors||[]).map(esc).join('<br>')}</p>`;return;}
  const labels={holdings:'Posiciones',closedTrades:'Operaciones cerradas',brokers:'Brokers',history:'Histórico',books:'Libros',movies:'Películas',series:'Series',games:'Videojuegos',gym:'Medidas',workouts:'Sesiones',watchlist:'Seguimiento'};
  preview.innerHTML=`<h3>Revisión del archivo</h3><div class="import-summary">${staged.summary.map(row=>`<div><span>${labels[row.key]||row.key}</span><b>${row.before} → ${row.after}</b></div>`).join('')}<div><span>Efectivo</span><b>${money(staged.cash)}</b></div><div><span>Aportado</span><b>${money(staged.totalInvested)}</b></div></div>${staged.warnings?.length?`<details><summary>Avisos del archivo</summary><ul>${staged.warnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></details>`:''}<label class="editor-check"><input type="checkbox" id="mergeNativeHistory" checked> Conservar también los cierres locales que no estén en el archivo</label><label class="editor-check"><input type="checkbox" id="confirmNativeImport"> Entiendo que se sustituirán los datos actuales</label><button class="btn primary" id="applyNativeImport" disabled>Importar y sincronizar</button><p class="form-error" id="nativeImportError"></p>`;
  d.querySelector('#confirmNativeImport').onchange=e=>d.querySelector('#applyNativeImport').disabled=!e.target.checked;
  d.querySelector('#applyNativeImport').onclick=()=>{
   if(!d.querySelector('#confirmNativeImport').checked)return;download(api().read().data,'antes-de-importar');
   const result=api().importData({token:staged.token,confirmed:true,mergeHistory:d.querySelector('#mergeNativeHistory').checked});
   if(!result.ok){d.querySelector('#nativeImportError').textContent=result.error;return;}
   closeModal();S.ui.page='portfolio';window.dispatchEvent(new CustomEvent('dashboard-state',{detail:api().read()}));toast('Datos importados. Sincronizando…');
  };
 };
}
export function restoreBackup(){const saved=api().backup();if(saved)importData(JSON.stringify(saved.data,null,2));}
export function restoreSnapshot(index){const snaps=api().snapshots?.()||[];const item=snaps[index];if(item?.data)importData(JSON.stringify(item.data,null,2));}
export function benchmarkPanel(){const period=S.ui.benchmarkPeriod||'all';return `<section class="panel native-benchmark"><div class="section-head"><h2>Benchmarks</h2><div class="periods" id="benchmarkBtns">${[['all','Todo'],['1y','1A'],['6m','6M'],['3m','3M'],['1m','1M']].map(([id,label])=>`<button class="btn ${period===id?'active selected':''}" data-action="benchmark-period" data-period="${id}">${label}</button>`).join('')}</div></div><div class="native-benchmark-chart"><canvas id="cBenchmark" aria-label="Cartera frente a índices"></canvas></div><p class="muted" id="nativeBenchmarkStatus" role="status">Cargando índices…</p></section>`;}
export async function loadBenchmarks(){if(!document.getElementById('cBenchmark'))return;try{const state=await api().renderBenchmarks(document);const el=document.getElementById('nativeBenchmarkStatus');if(el)el.textContent=state?.available?'':'Índices no disponibles. Vuelve a abrir Análisis para reintentar.';}catch{const el=document.getElementById('nativeBenchmarkStatus');if(el)el.textContent='No se han podido cargar los índices. Vuelve a abrir Análisis para reintentar.';}}
