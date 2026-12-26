import {handleEditorAction} from './editors.js';
import {mediaEditor,removeMedia} from './media-editor.js';
import {dataTools,exportData,importData,importBrokersModal,restoreBackup,restoreSnapshot,loadBenchmarks} from './data-tools.js';
import '../js/company-logos.js';
import {S,init,saveSettings,esc,norm,title,key,commit,undoLast,toggleFavorite,TODAY,kinds,syncView} from './core.js';
import {icon} from './icons.js';import {btn,modal,closeModal,toast,settings,syncBadge} from './ui.js';
import {home} from './home.js';import {portfolio,watchlist,analytics,updateGoal,openPosition,openTrade,openWatch,addWatch} from './finance.js';
import {library,refreshGrid,openMedia,setDone,advance,setProgress,editReview,discover,yearbook,tasteProfile} from './media.js';
import {gym,openWorkout,repeatWorkout,gymDay,removeWorkout,openMeasurement} from './training.js';import {hookCharts} from './charts.js';
import {watchRows,mergeWatchQuotes} from '../js/watchlist-model.js';

const nav=[['portfolio','Cartera','wallet'],['home','Resumen','home'],['watchlist','Seguimiento','pin'],['analytics','Análisis','chart'],['gym','Gimnasio','gym'],['library','Biblioteca','library']];
const primaryNav=[['portfolio','Cartera','wallet'],['gym','Gimnasio','gym'],['library','Biblioteca','library'],['home','Resumen','home']];
let searchIndex=-1;

function watchHitCount(){
 return watchRows(S.data.watchlist||[],mergeWatchQuotes(S.market.quotes,S.market.watchlist?.quotes)).filter(r=>r.hit).length;
}

function shell(){
 const hits=watchHitCount();
 document.getElementById('app').innerHTML=`<aside class="sidebar"><a class="brand" href="#portfolio" data-action="navigate" data-page="portfolio"><img src="../icons/icon-192.png" alt=""><span>Track CMG<small>Dashboard</small></span></a><span class="nav-label">MI ESPACIO</span><nav>${nav.map(([id,label,symbol])=>`<button class="nav-item ${S.ui.page===id?'selected':''}" data-action="navigate" data-page="${id}">${icon(symbol)}<span>${label}</span>${id==='library'?'<small>'+Object.keys(kinds).reduce((n,k)=>n+S.data[k].length,0)+'</small>':id==='watchlist'&&hits?'<small class="nav-hit-badge">'+hits+'</small>':''}</button>`).join('')}</nav><div class="sidebar-bottom">${syncBadge('sidebar-sync')}<button class="profile" data-action="settings"><span class="avatar">C</span><span>Track CMG<small>Ajustes</small></span>${icon('settings',18)}</button></div></aside><div class="workspace"><header class="topbar"><a class="mobile-brand" href="#portfolio" data-action="navigate" data-page="portfolio"><img src="../icons/icon-192.png" alt=""><b>Track CMG</b></a><button class="command-trigger" data-action="search">${icon('search',18)}<span>Buscar</span><kbd>Ctrl K</kbd></button><div class="topbar-right">${syncBadge('desktop-sync')}<button class="icon-btn" data-action="refresh-prices" aria-label="Actualizar precios" title="Actualizar cotizaciones">${icon('refresh',18)}</button><button class="icon-btn topbar-theme-btn" data-action="theme" aria-label="Cambiar tema" title="Claro / Oscuro">${icon(S.ui.theme==='light'?'moon':'sun',18)}</button><button class="icon-btn mobile-search" data-action="search" aria-label="Buscar">${icon('search')}</button><button class="quick-button" data-action="quick" aria-label="Añadir algo">${icon('plus',19)}<span>Añadir</span></button><button class="icon-btn" data-action="settings" aria-label="Ajustes">${icon('settings')}</button></div>${syncBadge('mobile-sync')}</header><main id="main" tabindex="-1"></main><footer class="workspace-footer"><span>Track CMG <i>·</i> Dashboard</span><button data-action="about">Estado ${icon('arrow',14)}</button></footer></div><nav class="mobile-dock" aria-label="Navegación principal">${primaryNav.map(([id,label,symbol])=>`<button data-action="navigate" data-page="${id}" class="${S.ui.page===id||(id==='portfolio'&&['watchlist','analytics'].includes(S.ui.page))?'selected':''}" ${S.ui.page===id?'aria-current="page"':''}>${icon(symbol,21)}<span>${label}</span></button>`).join('')}</nav>`;
}

function renderMainOnly(){
 const main=document.getElementById('main');if(!main)return render();
 const activeEl=document.activeElement,isWatchSearch=activeEl?.id==='watchSearch',selStart=isWatchSearch?activeEl.selectionStart:null,scrollY=window.scrollY;
 const view={home,portfolio,watchlist,analytics,library,gym}[S.ui.page]||portfolio;
 main.innerHTML=view();
 document.querySelectorAll('.poster-title,.poster-card>p,.mini-media h3,.tonight-content h3,.detail-heading h2,.detail-review blockquote,.recap-favorite p,.watch-note').forEach(x=>x.setAttribute('data-no-i18n',''));
 document.dispatchEvent(new Event('view-rendered'));
 hookCharts(main);
 if(S.ui.page==='analytics'){updateGoal();loadBenchmarks();}
 if(isWatchSearch){const field=document.getElementById('watchSearch');if(field){field.focus();if(selStart!=null)field.setSelectionRange(selStart,selStart);}}
 window.scrollTo(0,scrollY);
}

export function render(){
 document.documentElement.dataset.layout=S.ui.layout;document.body.dataset.page=S.ui.page;
 const expected='#'+S.ui.page+(S.ui.page==='library'?'/'+S.ui.shelf:'');
 if(location.hash!==expected)history.replaceState(null,'',expected);
 shell();
 const view={home,portfolio,watchlist,analytics,library,gym}[S.ui.page]||portfolio;
 document.getElementById('main').innerHTML=view();
 document.querySelectorAll('.poster-title,.poster-card>p,.mini-media h3,.tonight-content h3,.detail-heading h2,.detail-review blockquote,.recap-favorite p,.watch-note').forEach(x=>x.setAttribute('data-no-i18n',''));
 document.dispatchEvent(new Event('view-rendered'));
 hookCharts(document.getElementById('main'));
 if(S.ui.page==='analytics'){updateGoal();loadBenchmarks();}
 document.dispatchEvent(new Event('view-rendered'));
 document.title='Track CMG · '+(nav.find(x=>x[0]===S.ui.page)?.[1]||'Dashboard');
}

function navigate(page,shelf,tab){
 if(tab)S.ui.portfolioTab=tab;
 closeModal();S.ui.page=page;
 if(shelf){S.ui.shelf=shelf;S.ui.mediaQuery='';S.ui.mediaFilter='all';}
 S.ui.mediaLimit=18;history.pushState(null,'','#'+page+(page==='library'?'/'+S.ui.shelf:''));
 render();window.scrollTo({top:0,behavior:'instant'});
 if(page==='watchlist')window.parent.TrackDashboardUI.refreshWatchlist();
}

function quick(){modal(`<span class="eyebrow">AÑADIR</span><h2>Añadir registro</h2><div class="quick-grid">${[['purchase','wallet','Compra de acción','Añade o amplía posición'],['workout','gym','Un entrenamiento','Series, actividad y fecha'],['add-watch','pin','Una compañía','Ticker, objetivo y tesis'],['add-book','book','Un libro','Título y autor'],['add-movie','film','Una película','Título y director'],['add-game','game','Un videojuego','Título y plataforma'],['measurement','chart','Peso y medidas','Registro corporal'],['discover','shuffle','Elegir pendiente','Seleccionar de tu lista']].map(([act,symbol,heading,desc])=>`<button data-action="${act}"><span>${icon(symbol,22)}</span><b>${heading}</b><small>${desc}</small>${icon('arrow',16)}</button>`).join('')}</div>`);}
function more(){modal(`<span class="eyebrow">TU ESPACIO</span><h2>Secciones</h2><div class="mobile-more">${nav.map(([id,l,symbol])=>btn(icon(symbol,22)+`<span>${l}</span>`+icon('chevron',17),'navigate',`data-page="${id}"`)).join('')}</div>`);}
function about(){const state=syncView();modal(`<h2>Sincronización</h2><div class="sync-detail">${syncBadge('detail-sync')}<p>${esc(state.message)}</p>${S.syncInfo?.syncedAt?`<small>Última sincronización: ${esc(new Date(S.syncInfo.syncedAt).toLocaleString(S.ui.language==='en'?'en-GB':'es-ES'))}</small>`:''}</div><div class="modal-actions">${btn('Copias y datos','data-tools','','primary')}</div>`);}

function search(){
 const d=modal(`<div class="palette-input">${icon('search',24)}<input id="globalSearch" placeholder="Buscar títulos, compañías y secciones…" autocomplete="off" aria-label="Buscar en todo"><kbd>Esc</kbd></div><div id="searchResults" class="search-results"></div><div class="palette-footer"><span>↑ ↓ para moverte</span><span>↵ para abrir</span></div>`,{wide:true,cls:'command-palette'});
 const input=d.querySelector('input');
 const update=()=>{
  searchIndex=-1;const q=norm(input.value.trim()),results=[];
  if(!q){for(const [id,label,symbol]of nav)results.push({heading:label,sub:'Ir a esta sección',symbol,attrs:`data-action="navigate" data-page="${id}"`});}
  else{
   for(const [k,label]of Object.entries(kinds))S.data[k].forEach((x,i)=>{if(norm([title(x),x.title,x.translations?.en?.title,x.author,x.director,x.developer].join(' ')).includes(q))results.push({heading:title(x),sub:label,symbol:{books:'book',movies:'film',series:'tv',games:'game'}[k],art:x.artwork?.url,attrs:`data-action="open-media" data-kind="${k}" data-index="${i}"`});});
   for(const h of S.data.holdings)if(norm(h.name+' '+h.ticker).includes(q))results.unshift({heading:h.name,sub:'Cartera · '+h.ticker,symbol:'wallet',attrs:`data-action="position" data-ticker="${esc(h.ticker)}"`});
   S.data.watchlist.forEach((w,i)=>{if(norm((w.name||'')+' '+w.ticker).includes(q))results.push({heading:w.name||w.ticker,sub:'Seguimiento · '+w.ticker,symbol:'pin',attrs:`data-action="watch-detail" data-index="${i}"`});});
  }
  d.querySelector('#searchResults').innerHTML=results.length?results.slice(0,16).map(r=>`<button class="search-result" ${r.attrs}><span class="search-symbol">${icon(r.symbol,21)}</span><span><b>${esc(r.heading)}</b><small>${esc(r.sub)}</small></span>${icon('arrow',17)}</button>`).join(''):`<div class="empty-state"><h3>No he encontrado ese título.</h3><p>Prueba con una parte del nombre o con el ticker.</p></div>`;
 };
 input.oninput=update;
 input.onkeydown=e=>{
  const rows=[...d.querySelectorAll('.search-result')];
  if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();searchIndex=(searchIndex+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;rows.forEach((r,i)=>r.classList.toggle('keyboard-selected',i===searchIndex));rows[searchIndex]?.scrollIntoView({block:'nearest'});}
  if(e.key==='Enter'&&rows.length){e.preventDefault();rows[Math.max(0,searchIndex)].click();}
 };
 update();input.focus();
}

document.addEventListener('click',e=>{
 const b=e.target.closest('[data-action]');if(!b||b.disabled)return;
 if(window.parent.TrackDashboardUI?.busy&&['undo','media-done','advance','review','workout','repeat-workout'].includes(b.dataset.action)){toast('Guardando…');return;}
 const a=b.dataset.action,k=b.dataset.kind,i=+b.dataset.index;
 if(b.tagName==='A')e.preventDefault();
 if(handleEditorAction(a,b))return;
 if(a==='edit-media'){mediaEditor(k,i);return;}if(a==='remove-media'){removeMedia(k,i);return;}
 if(a==='data-tools'){dataTools();return;}if(a==='export-data'){exportData();return;}if(a==='import-data'){importData();return;}
 if(a==='import-brokers'){importBrokersModal();return;}if(a==='restore-backup'){restoreBackup();return;}if(a==='restore-snapshot'){restoreSnapshot(i);return;}
 if(a==='dismiss-guard'){window.parent.TrackDashboardUI.clearGuardAlert?.();S.guardAlert=null;render();return;}
 if(a==='benchmark-period'){S.ui.benchmarkPeriod=b.dataset.period;document.querySelectorAll('#benchmarkBtns .btn').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('#benchmarkBtns .btn').forEach(x=>x.classList.toggle('selected',x===b));loadBenchmarks();return;}
 if(a==='refresh-prices'){
  b.classList.add('is-spinning');
  window.parent.TrackDashboardUI.refreshPortfolio?.(true);
  if(S.ui.page==='watchlist')window.parent.TrackDashboardUI.refreshWatchlist({force:true});
  toast('Actualizando cotizaciones…');
  setTimeout(()=>b.classList.remove('is-spinning'),1600);
  return;
 }
 if(a==='position-view'){S.ui.positionView=b.dataset.view;saveSettings();render();return;}
 if(a==='goal-preset'){const r=+b.dataset.rate;S.ui.goal.rate=r;const inp=document.getElementById('goalRate');if(inp){inp.value=r;updateGoal();}document.querySelectorAll('[data-action="goal-preset"]').forEach(x=>x.classList.toggle('selected',+x.dataset.rate===r));return;}
 if(a==='navigate-watchlist-hits'){S.ui.watchDiscounts=true;S.ui.watchQuery='';navigate('watchlist');return;}
 if(a==='navigate')navigate(b.dataset.page,b.dataset.shelf,b.dataset.tab);
 else if(a==='signout')window.parent.TrackDashboardUI.signOut();else if(a==='close')closeModal();else if(a==='search')search();else if(a==='quick')quick();else if(a==='settings')settings();else if(a==='more')more();else if(a==='about')about();
 else if(a==='theme'||a==='privacy'){if(a==='theme')S.ui.theme=S.ui.theme==='dark'?'light':'dark';else S.ui.privacy=!S.ui.privacy;saveSettings();render();if(b.classList.contains('switch')){b.classList.toggle('on',a==='theme'?S.ui.theme==='light':S.ui.privacy);b.setAttribute('aria-pressed',a==='theme'?S.ui.theme==='light':S.ui.privacy);}}
 else if(a==='undo'){closeModal();undoLast();}
 else if(a==='shelf'){S.ui.shelf=k;S.ui.mediaQuery='';S.ui.mediaFilter='all';S.ui.mediaLimit=18;S.ui.favoriteOnly=false;render();}
 else if(a==='open-media')openMedia(k,i);else if(a==='favorite'){const inDialog=!!b.closest('dialog');toggleFavorite(k,i);if(inDialog&&k!=='watchlist')openMedia(k,i);}else if(a==='media-done')setDone(k,i);else if(a==='advance')advance(k,i);else if(a==='set-progress')setProgress(k,i);else if(a==='review')editReview(k,i);else if(a==='discover')discover();else if(a==='yearbook')yearbook();else if(a==='taste')tasteProfile();
 else if(a==='add-media'||a==='add-book'||a==='add-movie'||a==='add-game'){if(a!=='add-media')S.ui.shelf={'add-book':'books','add-movie':'movies','add-game':'games'}[a];mediaEditor(S.ui.shelf);}
 else if(a==='media-filter'){S.ui.mediaFilter=b.dataset.filter;S.ui.mediaLimit=18;render();}else if(a==='media-favorites'){S.ui.favoriteOnly=!S.ui.favoriteOnly;S.ui.mediaLimit=18;render();}else if(a==='more-media'){S.ui.mediaLimit+=18;refreshGrid();}
 else if(a==='period'){S.ui.period=b.dataset.period;render();}else if(a==='portfolio-tab'){S.ui.portfolioTab=b.dataset.tab;render();}else if(a==='position')openPosition(b.dataset.ticker);else if(a==='trade')openTrade(i);else if(a==='watch-detail')openWatch(i);else if(a==='add-watch')addWatch();
 else if(a==='position-watch'){const h=S.data.holdings.find(h=>h.ticker===b.dataset.ticker);closeModal();let idx=S.data.watchlist.findIndex(w=>w.ticker===h.ticker);if(idx<0){commit('Compañía añadida a seguimiento',()=>S.data.watchlist.push({ticker:h.ticker,name:h.name,currency:h.currency,targetPrice:null}));idx=S.data.watchlist.length-1;}S.ui.page='watchlist';render();openWatch(idx);}
 else if(a==='watch-filter'){if(b.dataset.filter==='discounts')S.ui.watchDiscounts=!S.ui.watchDiscounts;else if(b.dataset.filter==='favorites')S.ui.watchFavorites=!S.ui.watchFavorites;else S.ui.watchWithNotes=!S.ui.watchWithNotes;render();}
 else if(a==='refresh-watchlist')window.parent.TrackDashboardUI.refreshWatchlist({force:true});else if(a==='measurement')openMeasurement(b.dataset.date||TODAY);else if(a==='workout')openWorkout(b.dataset.id||null,b.dataset.date||TODAY);else if(a==='repeat-workout')repeatWorkout();else if(a==='gym-day')gymDay(b.dataset.date);else if(a==='remove-workout')removeWorkout(b.dataset.id);else if(a==='load-routine')openWorkout(null,TODAY,S.extras.templates[i]);
 else if(a==='gym-month'){const day=new Date(S.ui.month+'-01T12:00:00');day.setMonth(day.getMonth()+Number(b.dataset.delta));S.ui.month=day.getFullYear()+'-'+String(day.getMonth()+1).padStart(2,'0');render();}else if(a==='muscle'){S.ui.muscleFilter=S.ui.muscleFilter===b.dataset.muscle?'':b.dataset.muscle;render();}
});

document.addEventListener('input',e=>{
 if(e.target.id==='mediaSearch'){S.ui.mediaQuery=e.target.value;S.ui.mediaLimit=18;refreshGrid();}
 if(e.target.id==='watchSearch'){const value=e.target.value,pos=e.target.selectionStart;S.ui.watchQuery=value;const main=document.getElementById('main'),scroll=window.scrollY;main.innerHTML=watchlist();const field=document.getElementById('watchSearch');field.focus();field.setSelectionRange(pos,pos);window.scrollTo(0,scroll);}
 if(['goalMonthly','goalRate'].includes(e.target.id))updateGoal();
});
document.addEventListener('toggle',e=>{if(e.target.matches?.('.portfolio-history'))S.ui.historyOpen=e.target.open;if(e.target.matches?.('.weight-panel'))S.ui.weightOpen=e.target.open;},true);
document.addEventListener('change',e=>{
 if(e.target.id==='settingLayout'){if(e.target.value==='classic'){closeModal();window.parent.TrackDashboardUI.setLayout('classic');}return;}
 if(e.target.id==='settingLanguage'){S.ui.language=e.target.value;saveSettings();render();settings();return;}
 if(e.target.id==='mediaSort'){S.ui.mediaSort=e.target.value;refreshGrid();}
 if(e.target.id==='brokerFilter'){S.ui.broker=e.target.value;render();}
 if(e.target.id==='positionSort'){S.ui.positionSort=e.target.value;render();}
 if(e.target.id==='watchSort'){S.ui.watchSort=e.target.value;delete S.ui.watchOrder;render();}
 if(e.target.id==='goalTarget')updateGoal();
 if(e.target.id==='settingGoal'){S.ui.weekGoal=+e.target.value;saveSettings();render();}
});
document.addEventListener('keydown',e=>{
 const typing=/INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search();}
 else if(!typing&&!document.querySelector('dialog')&&e.key.toLowerCase()==='n'){e.preventDefault();quick();}
 else if(!typing&&!document.querySelector('dialog')&&e.key.toLowerCase()==='p'){e.preventDefault();S.ui.privacy=!S.ui.privacy;saveSettings();render();toast(S.ui.privacy?'Modo privacidad activado':'Modo privacidad desactivado');}
 const row=e.target.closest('tr[data-action]');if(row&&e.target===row&&e.key==='Enter')row.click();
});
window.addEventListener('popstate',()=>{const [page,shelf]=location.hash.slice(1).split('/');closeModal();S.ui.page=nav.some(n=>n[0]===page)?page:'portfolio';if(kinds[shelf])S.ui.shelf=shelf;S.ui.mediaQuery='';render();if(S.ui.page==='watchlist')window.parent.TrackDashboardUI.refreshWatchlist();});
document.addEventListener('lab-change',e=>{render();if(e.detail)toast(e.detail,true);});
document.addEventListener('lab-market-change',()=>{renderMainOnly();});
document.addEventListener('lab-toast',e=>toast(e.detail));
document.addEventListener('error',e=>{if(e.target?.tagName==='IMG'){e.target.style.opacity='0';e.target.closest('.poster-top')?.classList.add('image-unavailable');}},true);

try{
 await init();
 const route=location.hash.slice(1).split('/');
 if(nav.some(n=>n[0]===route[0]))S.ui.page=route[0];
 if(kinds[route[1]])S.ui.shelf=route[1];
 render();
 if(S.ui.page==='watchlist')window.parent.TrackDashboardUI.refreshWatchlist();
}catch(error){
 document.getElementById('app').innerHTML=`<div class="boot"><h1>No se pudo abrir el dashboard.</h1><p>${esc(error.message)}</p></div>`;
 console.error(error);
}
