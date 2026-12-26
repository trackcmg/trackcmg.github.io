import {positionCard,positionMetrics} from './positions.js';
import {tradesView,tradeResult} from './closed-trades.js';
import {benchmarkPanel} from './data-tools.js';
import {S,esc,num,money,pct,date,palette,norm,favorite,key,commit,TODAY} from './core.js';
import {icon} from './icons.js';import {btn,pageHead,sectionHead,modal,closeModal,empty,guardBanner} from './ui.js';import {historyChart,heatmap,monthlyRows,donut,projectGoal} from './charts.js';
import {watchRows,mergeWatchQuotes} from '../js/watchlist-model.js';
import {dailyPerformance} from '../js/portfolio-day.js';
import {brokerSummary,holdingAllocations} from '../js/broker-model.js';

const WATCH_CURRENCIES=['EUR','USD','CAD','GBP','JPY','PLN','CHF','SEK','NOK','DKK','AUD','HKD'];
export const holdingValue=h=>{const quote=S.market.quotes[h.ticker],original=S.seed.holdings.find(x=>x.ticker===h.ticker);return quote&&Number.isFinite(quote.value)&&original?.shares?quote.value*h.shares/original.shares:null;};
const quoteFor=h=>({...S.market.quotes[h.ticker],value:holdingValue(h)});
const holdings=()=>{
 const total=S.market.total;
 const list=S.data.holdings.flatMap(h=>{
  if(S.ui.broker==='all')return [h];
  const allocation=holdingAllocations(h).find(a=>a.broker===S.ui.broker);
  return allocation?[{...h,shares:allocation.shares,dividends:(h.dividends||0)*allocation.shares/h.shares}]:[];
 });
 const sort=S.ui.positionSort||'value';
 return list.sort((a,b)=>{
  const qa=quoteFor(a),qb=quoteFor(b);
  const ma=positionMetrics(a,qa,a.currency==='EUR'?1:S.rates?.[a.currency],total);
  const mb=positionMetrics(b,qb,b.currency==='EUR'?1:S.rates?.[b.currency],total);
  if(sort==='day')return (mb.dayPercent??-Infinity)-(ma.dayPercent??-Infinity);
  if(sort==='return')return (mb.returnPercent??-Infinity)-(ma.returnPercent??-Infinity);
  if(sort==='name')return (a.name||a.ticker).localeCompare(b.name||b.ticker);
  return (holdingValue(b)??-1)-(holdingValue(a)??-1);
 });
};

function watchHits(){
 const state=S.market.watchlist||{};
 const merged=mergeWatchQuotes(S.market.quotes,state.quotes);
 return watchRows(S.data.watchlist||[],merged).filter(r=>r.hit);
}

function compactPositionsTable(hs,total){
 if(!hs.length)return '<div class="panel">Sin posiciones abiertas</div>';
 const sign=v=>v>0?'+':'',tone=v=>v==null?'muted':v<0?'negative':'positive';
 return `<div class="panel table-panel positions-table-panel"><div class="table-wrap"><table class="data-table positions-compact-table"><thead><tr><th>Compañía</th><th>Precio</th><th>Hoy</th><th>Rentabilidad</th><th>Valor</th><th>Peso</th></tr></thead><tbody>${hs.map((h,i)=>{
  const q=quoteFor(h),m=positionMetrics(h,q,h.currency==='EUR'?1:S.rates?.[h.currency],total);
  const w=m.weight??0;
  return `<tr data-action="position" data-ticker="${esc(h.ticker)}" tabindex="0"><td><span class="company-cell"><span class="ticker-mark" style="--stock:${h.color||palette[i%palette.length]}">${esc(h.ticker.split('.')[0].slice(0,3))}</span><span><b>${esc(h.name||h.ticker)}</b><small>${esc(h.ticker)} · ${S.ui.privacy?'•••':num(h.shares)} acc.</small></span></span></td><td data-label="Precio"><b>${Number.isFinite(q.price)?num(q.price,2)+' '+esc(h.currency):'—'}</b><small>Med. ${num(h.entryPrice,2)} ${esc(h.currency)}</small></td><td data-label="Hoy" class="daily-cell ${tone(m.dayPercent)}"><b>${pct(m.dayPercent,2)}</b><small>${m.dayChange!=null?sign(m.dayChange)+num(m.dayChange,2)+' '+esc(h.currency):'—'}</small></td><td data-label="Rentabilidad" class="${tone(m.profit)}"><b>${pct(m.returnPercent,1)}</b><small>${m.profit!=null?sign(m.profit)+money(m.profit,0):'—'}</small></td><td data-label="Valor"><b>${money(m.value,2)}</b></td><td data-label="Peso"><b>${num(w,1)}%</b><span class="weight-track"><i style="width:${Math.min(100,w)}%;background:${h.color||palette[i%palette.length]}"></i></span></td></tr>`;
 }).join('')}</tbody></table></div></div>`;
}

export function portfolio(){
 const d=S.data,hs=holdings(),brokers=brokerSummary(d.holdings,d.brokers||[],holdingValue,d.cash),value=S.market.total;
 const day=dailyPerformance(d.holdings.map(quoteFor),d.cash),gain=value==null?null:value-d.totalInvested;
 const cashPct=value>0?(d.cash/value)*100:null;
 const sign=v=>v>0?'+':'',tone=v=>v==null?'muted':v<0?'negative':'positive';
 const tabs=[['positions','Posiciones'],['brokers','Por broker'],['trades','Operaciones cerradas']];
 const movers=d.holdings.map(h=>{const q=quoteFor(h);const dp=Number.isFinite(q.price)&&q.prev>0?(q.price/q.prev-1)*100:null;return {h,dp};}).filter(x=>x.dp!=null).sort((a,b)=>b.dp-a.dp);
 const bestDay=movers[0],worstDay=movers.length>1?movers.at(-1):null;
 const hits=watchHits();
 const history=`<details class="panel portfolio-history" ${S.ui.historyOpen===false?'':' open'}><summary><span>${icon('chart',18)}Evolución</span>${icon('chevron',16)}</summary><div class="section-head"><small class="muted">Valor y aportaciones</small>${periodButtons()}</div>${historyChart(S.ui.period)}<div class="chart-legend"><span><i class="dot" style="background:var(--green)"></i>Cartera</span><span><i class="dash"></i>Aportado</span></div></details>`;
 const brokerTotal=brokers.reduce((s,b)=>s+(b.current||0),0);
 const brokersSection=!d.brokers.length&&S.capabilities.brokers
  ?`<section class="panel broker-recovery-card"><span class="eyebrow">BROKERS SIN CONFIGURAR</span><h2>Restaura tus saldos por broker</h2><p>Tus posiciones ya conservan su broker asignado, pero los depósitos y retiradas acumulados están vacíos. Puedes restaurarlos desde un archivo de configuración (.json) sin sobrescribir ningún otro dato.</p><div class="panel-bottom">${btn(icon('upload',16)+' Importar brokers (.json)','import-brokers','','primary')}${btn(icon('edit',16)+' Configurar manualmente','broker-editor')}</div></section>`
  :`<div class="broker-grid">${brokers.map((b,i)=>{
   const max=Math.max(b.deposits||0,b.withdrawals||0,b.current||0,1);
   const roi=b.deposits>0&&b.profit!=null?(b.profit/b.deposits)*100:null;
   const share=brokerTotal>0&&b.current!=null?(b.current/brokerTotal)*100:null;
   return `<section class="panel broker-card"><div class="section-head"><div class="broker-title-wrap"><span class="broker-logo">${esc((b.name||'SA').slice(0,2).toUpperCase())}</span><div><span class="eyebrow">${esc(b.name||'Sin asignar')}</span>${share!=null?`<small class="muted">${num(share,1)}% del patrimonio</small>`:''}</div></div><div class="broker-chips">${b.profit!=null?`<span class="chip ${b.profit>=0?'green':'red'}">${b.profit>=0?'+':''}${money(b.profit)}${roi!=null?` · ${pct(roi,1)}`:''}</span>`:''}</div></div><h2>${money(b.current)}</h2><p>${b.positions.length} posiciones · ${money(b.cash)} en efectivo</p><div class="broker-bars">${[['Ingresado',b.deposits||0,'#6ea8fe'],['Retirado',b.withdrawals||0,'#f2c46d'],['Ahora',b.current||0,palette[i%palette.length]]].map(([l,v,c])=>`<div><span>${l}</span><i><b style="width:${Math.min(100,v/max*100)}%;background:${c}"></b></i><strong>${money(v)}</strong></div>`).join('')}</div>${b.positions.length?`<div class="broker-pos-pills">${b.positions.map(p=>`<button type="button" class="broker-pos-pill" data-action="position" data-ticker="${esc(p.ticker)}"><b>${esc(p.ticker)}</b><small>${S.ui.privacy?'•••':num(p.shares,Number.isInteger(p.shares)?0:2)}</small></button>`).join('')}</div>`:''}<small class="muted">Ganancia = valor actual + retirado − ingresado</small></section>`;
  }).join('')}</div>`;
 return `${guardBanner()}${pageHead('CARTERA','Cartera','',`<div class="page-head-actions">${btn(icon('refresh',16)+' Actualizar','refresh-prices','','ghost')}${btn(icon('edit',16)+' Editar','portfolio-editor')}</div>`)}
 <section class="portfolio-overview" aria-label="Resumen de cartera">
  <div class="portfolio-overview-head"><span class="eyebrow">VALOR DE LA CARTERA</span><span class="portfolio-updated"><i class="status-dot"></i>${date(S.market.captured,{day:'numeric',month:'short'})}</span></div>
  <div class="portfolio-hero-row"><b class="portfolio-value">${money(value,2)}</b>${movers.length?`<div class="day-movers">${bestDay?`<button type="button" class="mover-pill ${tone(bestDay.dp)}" data-action="position" data-ticker="${esc(bestDay.h.ticker)}"><span>${esc(bestDay.h.ticker)}</span><b>${pct(bestDay.dp,2)}</b></button>`:''}${worstDay&&worstDay.h.ticker!==bestDay?.h.ticker?`<button type="button" class="mover-pill ${tone(worstDay.dp)}" data-action="position" data-ticker="${esc(worstDay.h.ticker)}"><span>${esc(worstDay.h.ticker)}</span><b>${pct(worstDay.dp,2)}</b></button>`:''}</div>`:''}</div>
  <div class="portfolio-day"><span>Cambio diario</span><strong class="${tone(day?.change)}" title="Precios frente al cierre anterior, convertidos al cambio actual.">${day?`${sign(day.change)}${money(day.change,2)} <small>${pct(day.percent,2)}</small>`:'—'}</strong></div>
  <div class="portfolio-capital"><div><span>Aportado</span><b>${money(d.totalInvested)}</b></div><div><span>Ganancia total</span><b class="${tone(gain)}">${sign(gain)}${money(gain)}</b><small>${pct(d.totalInvested&&value!=null?(value/d.totalInvested-1)*100:null)} total</small></div><div><span>Efectivo</span><b>${money(d.cash)}</b>${cashPct!=null?`<small>${num(cashPct,1)}% de cartera</small>`:''}</div></div>
  <div class="portfolio-access">${btn(icon('pin',16)+' Seguimiento'+(hits.length?` <span class="mini-badge">${hits.length}</span>`:''),'navigate','data-page="watchlist"','ghost')}${btn(icon('chart',16)+' Análisis','navigate','data-page="analytics"','ghost')}${btn(icon('plus',16)+' Registrar compra','purchase','','ghost')}</div>
 </section>
 ${hits.length?`<button type="button" class="target-alert-strip" data-action="navigate-watchlist-hits"><span class="target-alert-icon">${icon('target',16)}</span><span><b>${hits.length} ${hits.length===1?'compañía':'compañías'} en precio objetivo</b> · ${hits.slice(0,3).map(r=>esc(r.x.name||r.x.ticker)).join(', ')}${hits.length>3?` y ${hits.length-3} más`:''}</span>${icon('arrow',16)}</button>`:''}
 <div class="view-toolbar"><div class="segmented">${tabs.map(([id,l])=>btn(l,'portfolio-tab',`data-tab="${id}"`,S.ui.portfolioTab===id?'selected':'')).join('')}</div>
  ${S.ui.portfolioTab==='positions'?`<div class="toolbar-controls">${d.brokers.length>1?`<select id="brokerFilter" aria-label="Filtrar por broker"><option value="all">Todos los brokers</option>${d.brokers.map(b=>`<option value="${esc(b.name)}" ${S.ui.broker===b.name?'selected':''}>${esc(b.name)}</option>`).join('')}</select>`:''}<select id="positionSort" aria-label="Ordenar posiciones">${[['value','Mayor valor'],['day','Cambio hoy'],['return','Mayor rentabilidad'],['name','Nombre A–Z']].map(([v,l])=>`<option value="${v}" ${(S.ui.positionSort||'value')===v?'selected':''}>${l}</option>`).join('')}</select><div class="view-toggle" role="group" aria-label="Modo de vista">${btn(icon('grid',15),'position-view','data-view="cards" aria-label="Vista tarjetas"',S.ui.positionView!=='table'?'selected':'')}${btn(icon('list',15),'position-view','data-view="table" aria-label="Vista tabla"',S.ui.positionView==='table'?'selected':'')}</div></div>`:S.ui.portfolioTab==='brokers'?`<div class="toolbar-controls">${btn(icon('edit',15)+' Editar brokers','broker-editor')}${btn(icon('arrow',15)+' Movimiento','broker-movement')}${btn(icon('upload',15)+' Importar','import-brokers','','ghost')}</div>`:''}
 </div>
 ${S.ui.portfolioTab==='positions'?`<div class="finance-layout"><section class="positions-section"><div class="section-head"><h2>${S.ui.broker==='all'?'Mis posiciones':'En '+esc(S.ui.broker)} <span class="count">${hs.length}</span></h2></div>${S.ui.positionView==='table'?compactPositionsTable(hs,value):`<div class="open-position-grid">${hs.map((h,i)=>positionCard(h,quoteFor(h),value,i)).join('')||'<div class="panel">Sin posiciones abiertas</div>'}</div>`}</section><section class="panel allocation-panel">${sectionHead('Distribución','')}${donut(d.holdings.map(h=>({value:holdingValue(h),color:h.color})),value-d.cash)}<div class="allocation-list">${[...d.holdings].sort((a,b)=>(holdingValue(b)||0)-(holdingValue(a)||0)).map(h=>`<button type="button" class="allocation-row" data-action="position" data-ticker="${esc(h.ticker)}"><span><i class="dot" style="background:${h.color}"></i>${esc(h.ticker)}</span><b>${num(value>0?(holdingValue(h)||0)/value*100:0,1)}%</b></button>`).join('')}</div></section></div>${history}`:S.ui.portfolioTab==='brokers'?brokersSection:tradesView()}`;
}

export function periodButtons(){return `<div class="periods">${[['all','Todo'],['1y','1A'],['6m','6M'],['3m','3M'],['1m','1M']].map(([id,l])=>btn(l,'period',`data-period="${id}"`,S.ui.period===id?'selected':'')).join('')}</div>`;}
export function openPosition(ticker){const h=S.data.holdings.find(h=>h.ticker===ticker),q=S.market.quotes[ticker]||{};if(!h)return;modal(`<span class="eyebrow">${esc(h.ticker)} · ${esc(h.exchange||'')}</span><h2>${esc(h.name)}</h2><div class="position-price">${money(q.value,2)}<small>valor de la posición</small></div><div class="fact-grid">${[['Acciones',(S.ui.privacy?'•••':num(h.shares))],['Precio',Number.isFinite(q.price)?num(q.price,2)+' '+h.currency:'—'],['Entrada media',num(h.entryPrice,2)+' '+h.currency],['Primera compra',h.buyDate?date(h.buyDate,{day:'numeric',month:'long',year:'numeric'}):'Sin indicar'],['Variación del precio',pct(Number.isFinite(q.price)&&h.entryPrice>0?(q.price/h.entryPrice-1)*100:null)],['Dividendos registrados',num(h.dividends||0,2)+' '+h.currency]].map(([l,v])=>`<div><span>${l}</span><b>${v}</b></div>`).join('')}</div><h3>En mis brokers</h3><div class="account-splits">${holdingAllocations(h).map(a=>`<div><span>${esc(a.broker)}</span><b>${(S.ui.privacy?'•••':num(a.shares))} acciones</b><i style="width:${a.shares/h.shares*100}%"></i></div>`).join('')||'<p class="muted">Sin broker asignado</p>'}</div><div class="modal-actions">${btn(icon('edit',16)+' Editar','position-editor',`data-ticker="${esc(ticker)}"`)}${btn('Registrar compra','purchase',`data-ticker="${esc(ticker)}"`)}${btn('Registrar venta','sell-position',`data-ticker="${esc(ticker)}"`)}${btn(icon('pin',17)+' Ver en seguimiento','position-watch',`data-ticker="${esc(ticker)}"`,'primary')}</div>`);}
export function openTrade(index){const t=S.data.closedTrades[index],result=tradeResult(t);modal(`<span class="eyebrow">OPERACIÓN CERRADA · ${esc(t.broker||'')}</span><h2>${esc(t.name||t.ticker)}</h2><div class="fact-grid">${[['Ticker',t.ticker],['Primera compra',t.buyDate?date(t.buyDate,{day:'numeric',month:'long',year:'numeric'}):'Sin indicar'],['Venta',t.sellDate?date(t.sellDate,{day:'numeric',month:'long',year:'numeric'}):'Sin indicar'],['Acciones',(S.ui.privacy?'•••':num(t.totalShares))],['Compra media',num(t.avgBuy,4)+' '+t.currency],['Venta',num(t.sellPrice,4)+' '+t.currency],['Dividendos',num(t.dividends||0,2)+' '+t.currency],['Resultado neto',money(result.net,2)],['Rentabilidad neta',pct(result.pct,2)]].map(([l,v])=>`<div><span>${l}</span><b>${esc(v)}</b></div>`).join('')}</div>${t.lots?`<h3>Lotes</h3><p class="muted">${esc(t.lots)}</p>`:''}<div class="modal-actions">${btn('Editar operación','trade-editor',`data-index="${index}"`,'primary')}</div>`);}

export function watchlist(){
 const q=norm(S.ui.watchQuery||''),state=S.market.watchlist||{};
 const mergedQuotes=mergeWatchQuotes(S.market.quotes,state.quotes);
 const all=watchRows(S.data.watchlist,mergedQuotes);
 const sortMode=S.ui.watchSort||'distance';
 const sortedAll=[...all].sort((a,b)=>{
  if(sortMode==='day')return (b.dayPct??-Infinity)-(a.dayPct??-Infinity);
  if(sortMode==='name')return (a.x.name||a.x.ticker).localeCompare(b.x.name||b.x.ticker);
  if(sortMode==='favorites')return Number(favorite('watchlist',b.x))-Number(favorite('watchlist',a.x))||(a.distPct??Infinity)-(b.distPct??Infinity);
  return Number(b.pinned)-Number(a.pinned)||(a.distPct??Infinity)-(b.distPct??Infinity)||a.i-b.i;
 });
 if(!state.refreshing||!S.ui.watchOrder||S.ui.watchOrderSort!==sortMode){S.ui.watchOrder=sortedAll.map(r=>r.x.ticker);S.ui.watchOrderSort=sortMode;}
 const rank=new Map(S.ui.watchOrder.map((ticker,i)=>[ticker,i]));
 const rows=sortedAll.filter(({x,hit})=>
  (!q||norm((x.name||'')+' '+x.ticker).includes(q))
  &&(!S.ui.watchFavorites||favorite('watchlist',x))
  &&(!S.ui.watchWithNotes||S.extras.watchNotes[x.ticker])
  &&(!S.ui.watchDiscounts||hit)
 ).sort((a,b)=>(rank.get(a.x.ticker)??Infinity)-(rank.get(b.x.ticker)??Infinity));
 const freshTimes=all.filter(r=>!r.stale&&r.updatedAt).map(r=>r.updatedAt);
 const updated=freshTimes.length?Math.max(...freshTimes):0;
 const stamp=updated?new Date(updated).toLocaleTimeString(S.ui.language==='en'?'en-GB':'es-ES',{hour:'2-digit',minute:'2-digit'}):'';
 const staleCount=all.filter(r=>r.stale||r.price==null).length;
 const prog=state.progress||{};
 const statusText=state.refreshing
  ?(prog.total?`Actualizando precios (${prog.done||0}/${prog.total})…`:'Actualizando precios…')
  :state.failed
   ?`${state.failed} sin actualizar · Último ${stamp||'—'}`
   :updated
    ?`Actualizado ${stamp}${staleCount?` · ${staleCount} sin precio`:''}`
    :'Sin precios cargados';
 const price=(v,c)=>v==null?'—':`${num(v,Math.abs(v)<10?3:2)} <small>${esc(c)}</small>`;
 const tone=v=>v==null?'muted':v<0?'negative':'positive';
 return `${guardBanner()}${pageHead('SEGUIMIENTO','Seguimiento','',btn(icon('plus',17)+' <span class="watch-add-label">Añadir compañía</span>','add-watch','aria-label="Añadir compañía"','primary'))}
 <div class="watch-summary compact-watch-summary">
  <span><b>${all.length}</b> compañías</span>
  <span><b class="positive">${all.filter(r=>r.hit).length}</b> en objetivo</span>
  <span><b>${Object.values(S.extras.watchNotes||{}).filter(Boolean).length}</b> con tesis</span>
  <span class="watch-load-status ${state.failed?'watch-status-warn':''}" role="status">${statusText}</span>
  ${btn(icon('refresh',15)+' Actualizar','refresh-watchlist',state.refreshing?'disabled':'','small ghost'+(state.refreshing?' is-spinning':''))}
 </div>
 <div class="filter-toolbar"><label class="search-field">${icon('search',18)}<input id="watchSearch" placeholder="Busca compañía o ticker…" value="${esc(S.ui.watchQuery||'')}"></label>${btn(icon('target',16)+' En objetivo','watch-filter','data-filter="discounts"',S.ui.watchDiscounts?'selected':'')}${btn(icon('star',16)+' Favoritas','watch-filter','data-filter="favorites"',S.ui.watchFavorites?'selected':'')}${btn(icon('quote',16)+' Con mi tesis','watch-filter','data-filter="notes"',S.ui.watchWithNotes?'selected':'')}<select id="watchSort" aria-label="Ordenar seguimiento">${[['distance','Más cerca del objetivo'],['day','Cambio hoy'],['favorites','Favoritas primero'],['name','Nombre A–Z']].map(([v,l])=>`<option value="${v}" ${sortMode===v?'selected':''}>${l}</option>`).join('')}</select></div>
 <section class="panel watch-table-panel"><table class="watch-table"><thead><tr><th>Compañía</th><th>Actual</th><th>Hoy</th><th>Objetivo</th><th>vs objetivo</th><th></th></tr></thead><tbody>${rows.map(({x,i,price:current,dayPct,currency,currencyMismatch,distPct,hit,stale})=>{
  const hasNote=!!S.extras.watchNotes[x.ticker];
  const proximity=distPct==null?0:hit?100:Math.max(6,Math.min(96,100-distPct));
  return `<tr class="watch-card watch-row ${hit?'target-hit':''} ${stale?'watch-stale':''}" data-action="watch-detail" data-index="${i}" tabindex="0">
   <td class="watch-company"><div class="watch-company-info"><span class="ticker-pill">${esc(x.ticker)}</span><h3 title="${esc(x.name||x.ticker)}">${esc(x.name||x.ticker)}${hasNote?`<span class="watch-note-dot" title="Tiene tesis escrita">${icon('quote',11)}</span>`:''}${stale?'<span class="watch-stale-tag" title="No se pudo actualizar en el último intento">antiguo</span>':''}</h3></div></td>
   <td class="watch-current"><span class="watch-mobile-label">Actual</span><b>${price(current,currency)}</b></td>
   <td class="watch-day ${tone(dayPct)}"><span class="watch-mobile-label">Hoy</span><b>${pct(dayPct,2)}</b></td>
   <td class="watch-objective"><span class="watch-mobile-label">Objetivo</span><b>${x.targetPrice?price(x.targetPrice,x.currency):'—'}</b></td>
   <td class="watch-distance ${hit?'positive':distPct!=null&&distPct<=25?'watch-above':distPct!=null?'negative':'muted'}"><span class="watch-mobile-label">vs objetivo</span><div class="watch-dist-wrap"><b>${currencyMismatch?`<span title="Divisa del mercado (${esc(currency)}) distinta a objetivo (${esc(x.currency)})">Divisa ≠</span>`:pct(distPct,1)}</b>${hit?'<span class="hit-pill">OBJETIVO</span>':''}${distPct!=null?`<span class="watch-prox-bar"><i style="width:${proximity}%"></i></span>`:''}</div></td>
   <td class="watch-favorite"><button class="icon-btn favorite-btn ${favorite('watchlist',x)?'on':''}" data-action="favorite" data-kind="watchlist" data-index="${i}" aria-label="Favorita: ${esc(x.name||x.ticker)}">${icon('star',17)}</button></td>
  </tr>`;
 }).join('')||`<tr><td colspan="6">${empty('Nada por aquí.','Prueba otra búsqueda o desactiva un filtro.')}</td></tr>`}</tbody></table></section>`;
}

export function openWatch(index){
 const w=S.data.watchlist[index];if(!w)return;
 const merged=mergeWatchQuotes(S.market.quotes,S.market.watchlist?.quotes);
 const q=merged[w.ticker];
 const hasPrice=Number.isFinite(q?.price)&&q.price>0;
 const dist=hasPrice&&w.targetPrice>0&&( !q.currency || q.currency===w.currency )?(q.price/w.targetPrice-1)*100:null;
 const dayPct=hasPrice&&Number.isFinite(q?.dayPct)?q.dayPct:(hasPrice&&q?.prev>0?(q.price/q.prev-1)*100:null);
 const tone=v=>v==null?'muted':v<0?'negative':'positive';
 const d=modal(`<span class="eyebrow">MI SEGUIMIENTO · ${esc(w.ticker)}</span><h2>${esc(w.name||w.ticker)}</h2>
  <div class="fact-grid watch-modal-facts">
   <div><span>Precio actual</span><b>${hasPrice?num(q.price,Math.abs(q.price)<10?3:2)+' '+esc(q.currency||w.currency):'Sin cotización'}</b></div>
   <div><span>Cambio hoy</span><b class="${tone(dayPct)}">${pct(dayPct,2)}</b></div>
   <div><span>Distancia al objetivo</span><b class="${dist!=null&&dist<=0?'positive':dist!=null&&dist<=25?'watch-above':'muted'}">${pct(dist,2)}</b></div>
   <div><span>Actualizado</span><b>${q?.updatedAt?new Date(q.updatedAt).toLocaleTimeString(S.ui.language==='en'?'en-GB':'es-ES',{hour:'2-digit',minute:'2-digit'}):'—'}${q?.stale?' (antiguo)':''}</b></div>
  </div>
  <div class="modal-actions watch-modal-top-actions">${btn(icon('edit',15)+' Editar ficha','watch-editor',`data-index="${index}"`)}${btn(icon('wallet',15)+' Comprar en cartera','watch-to-buy',`data-index="${index}"`)}</div>
  <form id="watchForm"><label class="form-field">Precio objetivo (${esc(w.currency)})<input name="target" type="number" min="0.0001" step="any" value="${w.targetPrice||''}"></label><label class="form-field">Mi tesis<textarea name="note" rows="6" placeholder="Qué me gusta, qué puede salir mal y qué tendría que pasar para cambiar de opinión…">${esc(S.extras.watchNotes[w.ticker]||'')}</textarea></label><div class="modal-actions"><button class="btn primary" type="submit">Guardar ${icon('check',17)}</button></div></form>`);
 d.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),target=f.get('target'),note=f.get('note').trim();closeModal();commit('Tesis guardada',()=>{S.data.watchlist[index].targetPrice=target?Number(target):null;S.extras.watchNotes[w.ticker]=note;});};
}
export function addWatch(){const d=modal(`<span class="eyebrow">SEGUIMIENTO</span><h2>Añadir compañía</h2><form id="addWatchForm"><div class="form-two"><label class="form-field">Ticker<input name="ticker" required maxlength="20" placeholder="BQE.V"></label><label class="form-field">Divisa<select name="currency">${WATCH_CURRENCIES.map(c=>`<option>${c}</option>`).join('')}</select></label></div><label class="form-field">Compañía<input name="name" required maxlength="160"></label><label class="form-field">Precio objetivo<input name="target" type="number" min="0.0001" step="any"></label><button class="btn primary" type="submit">Añadir a seguimiento</button></form>`);d.querySelector('form').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target),ticker=f.get('ticker').trim().toUpperCase();if(S.data.watchlist.some(w=>w.ticker===ticker)){d.querySelector('[name=ticker]').setCustomValidity('Ese ticker ya está en tu lista.');d.querySelector('[name=ticker]').reportValidity();return;}closeModal();commit('Compañía añadida ',()=>S.data.watchlist.push({ticker,name:f.get('name').trim(),currency:f.get('currency'),targetPrice:f.get('target')?+f.get('target'):null}));};}

function riskMetrics(history,rows,total,cash){
 if(!history.length)return {cagr:null,maxDd:null,vol:null,worst:null,cashPct:null};
 const sorted=[...history].sort((a,b)=>a.date.localeCompare(b.date));
 // Time-weighted return index from monthly rows for CAGR & drawdown
 let nav=100,peak=100,maxDd=0;
 for(const r of rows){nav*=1+(r.percent/100);if(nav>peak)peak=nav;const dd=(nav-peak)/peak*100;if(dd<maxDd)maxDd=dd;}
 const firstDate=new Date(sorted[0].date+'T12:00:00'),lastDate=new Date(sorted.at(-1).date+'T12:00:00');
 const years=Math.max(1/12,(lastDate-firstDate)/(365.25*86400000));
 const cagr=rows.length>=2?(Math.pow(nav/100,1/years)-1)*100:null;
 let vol=null;
 if(rows.length>=3){
  const mean=rows.reduce((s,r)=>s+r.percent,0)/rows.length;
  const variance=rows.reduce((s,r)=>s+Math.pow(r.percent-mean,2),0)/(rows.length-1);
  vol=Math.sqrt(variance)*Math.sqrt(12);
 }
 const worst=[...rows].sort((a,b)=>a.percent-b.percent)[0]||null;
 const cashPct=total>0?(cash/total)*100:null;
 return {cagr,maxDd,vol,worst,cashPct};
}

export function analytics(){
 const d=S.data,rows=monthlyRows(),best=[...rows].sort((a,b)=>b.percent-a.percent)[0];
 const total=S.market.total||0;
 const top3=[...d.holdings].sort((a,b)=>(holdingValue(b)||0)-(holdingValue(a)||0)).slice(0,3).reduce((s,h)=>s+(holdingValue(h)||0),0)/(total||1)*100;
 const fx={},sectors={};
 d.holdings.forEach(h=>{
  const v=holdingValue(h)||0;
  fx[h.currency]=(fx[h.currency]||0)+v;
  const sec=(h.sector||'Sin sector').trim()||'Sin sector';
  sectors[sec]=(sectors[sec]||0)+v;
 });
 const risk=riskMetrics(d.history,rows,total,d.cash);
 const milestones=[100000,250000,500000,1000000];
 const nextMilestone=milestones.find(m=>total<m)||milestones.at(-1);
 const prevMilestone=milestones[Math.max(0,milestones.indexOf(nextMilestone)-1)]||0;
 const msProgress=total>=1000000?100:Math.max(0,Math.min(100,(total/nextMilestone)*100));
 return `${guardBanner()}${pageHead('ANÁLISIS','Análisis','')}
 <div class="insight-strip"><div><span>Rentabilidad total</span><b class="positive">${pct(d.totalInvested?(total/d.totalInvested-1)*100:null)}</b></div><div><span>Mejor mes registrado</span><b>${best?date(best.month+'-01',{month:'short',year:'numeric'}):'—'}</b><small class="positive">${pct(best?.percent)}</small></div><div><span>Peso de las 3 mayores</span><b>${num(Number.isFinite(top3)?top3:0,1)}%</b></div><div><span>Historia disponible</span><b>${d.history.length} <small>cierres</small></b></div></div>
 <section class="panel risk-strip-panel">${sectionHead('Riesgo y métricas clave','Calculadas con retornos ponderados por tiempo (sin distorsión de aportaciones).')}
  <div class="risk-grid">
   <div><span>CAGR anualizada</span><b class="${risk.cagr>=0?'positive':'negative'}">${pct(risk.cagr,1)}</b></div>
   <div><span>Drawdown máximo</span><b class="negative">${num(risk.maxDd,1)}%</b></div>
   <div><span>Volatilidad anual</span><b>${risk.vol!=null?num(risk.vol,1)+'%':'—'}</b></div>
   <div><span>Peor mes</span><b class="negative">${risk.worst?pct(risk.worst.percent,1):'—'}</b><small>${risk.worst?date(risk.worst.month+'-01',{month:'short',year:'numeric'}):''}</small></div>
   <div><span>Liquidez (Efectivo)</span><b>${risk.cashPct!=null?num(risk.cashPct,1)+'%':'—'}</b><small>${money(d.cash)}</small></div>
  </div>
 </section>
 ${benchmarkPanel()}<section class="panel">${sectionHead('Rentabilidad mensual','Beneficio de mercado respecto al valor al empezar cada mes.')}${heatmap()}</section>
 <div class="analytics-two"><section class="panel">${sectionHead('Sectores','Distribución de tus posiciones por sector.')}<div class="currency-bars sector-bars">${Object.entries(sectors).sort((a,b)=>b[1]-a[1]).map(([sec,v],i)=>`<div><span class="sector-name">${esc(sec)}</span><i><b style="width:${total>0?v/total*100:0}%;background:${palette[i%palette.length]}"></b></i><strong>${num(total>0?v/total*100:0,1)}%</strong></div>`).join('')}</div></section><section class="panel">${sectionHead('Divisas','Por valor actual en euros.')}<div class="currency-bars">${Object.entries(fx).sort((a,b)=>b[1]-a[1]).map(([c,v],i)=>`<div><span>${c}</span><i><b style="width:${total>0?v/total*100:0}%;background:${palette[i%palette.length]}"></b></i><strong>${num(total>0?v/total*100:0,1)}%</strong></div>`).join('')}</div></section></div>
 <div class="analytics-two"><section class="panel milestones-panel">${sectionHead('Camino al objetivo',`Siguiente hito: ${money(nextMilestone)} (${num(msProgress,1)}%)`)}<div class="milestone-bar"><i style="width:${msProgress}%"></i></div><div class="milestone-steps">${milestones.map(m=>`<div class="milestone-step ${total>=m?'reached':''}"><span>${m>=1000000?'1M €':(m/1000)+'k €'}</span><b>${total>=m?icon('check',13):num(Math.min(100,total/m*100),0)+'%'}</b></div>`).join('')}</div></section><section class="panel quality-panel">${sectionHead('Fechas de los datos','')}<div class="quality-line"><span>Valor de las posiciones</span><b>${date(S.market.captured)}</b></div><div class="quality-line"><span>Último cierre del histórico</span><b>${date(d.history.at(-1)?.date)}</b></div><div class="quality-line"><span>Aportado desde ese cierre</span><b>${money(d.totalInvested-(d.history.at(-1)?.totalInvested||d.totalInvested))}</b></div><div class="quality-foot">${icon('check',16)} ${d.holdings.filter(h=>h.buyDate).length}/${d.holdings.length} posiciones con fecha de entrada</div></section></div>
 <section class="panel goal-panel">${sectionHead('Objetivo de patrimonio','',`<div class="goal-presets">${[[6,'Conservador 6%'],[10,'Mercado 10%'],[15,'Crecimiento 15%']].map(([r,l])=>btn(l,'goal-preset',`data-rate="${r}"`,S.ui.goal.rate===r?'small selected':'small ghost')).join('')}</div>`)}<div class="goal-layout"><div class="goal-controls"><label>Aportación mensual <strong id="goalMonthlyValue">${money(S.ui.goal.monthly)}</strong><input id="goalMonthly" type="range" min="0" max="5000" step="50" value="${S.ui.goal.monthly}"></label><label>Rentabilidad anual supuesta <strong id="goalRateValue">${num(S.ui.goal.rate,1)}%</strong><input id="goalRate" type="range" min="0" max="50" step="0.5" value="${S.ui.goal.rate}"></label><label>Objetivo <select id="goalTarget">${[250000,500000,1000000,2000000,5000000,10000000,20000000,50000000,100000000].map(v=>`<option value="${v}" ${v===S.ui.goal.target?'selected':''}>${money(v)}</option>`).join('')}</select></label></div><div id="goalResult"></div></div></section>
 <section class="panel table-panel">${sectionHead('Detalle mensual','Aportaciones separadas del resultado de mercado.')}<div class="table-wrap"><table class="data-table"><thead><tr><th>Mes</th><th>Valor inicial</th><th>Aportaciones netas</th><th>Beneficio de mercado</th><th>Mensual</th></tr></thead><tbody>${rows.slice(-12).reverse().map(r=>`<tr><td><b>${date(r.month+'-01',{month:'long',year:'numeric'})}</b></td><td data-label="Valor inicial">${money(r.start)}</td><td data-label="Aportaciones">${money(r.flow)}</td><td data-label="Beneficio" class="${r.pnl>=0?'positive':'negative'}">${r.pnl>0?'+':''}${money(r.pnl)}</td><td data-label="Mensual" class="${r.percent>=0?'positive':'negative'}">${pct(r.percent,2)}</td></tr>`).join('')}</tbody></table></div></section>`;
}

export function updateGoal(){const result=document.getElementById('goalResult');if(!result)return;if(!Number.isFinite(S.market.total)){result.textContent='Sin una valoración disponible';return;}const monthly=+document.getElementById('goalMonthly').value,rate=+document.getElementById('goalRate').value,target=+document.getElementById('goalTarget').value;document.getElementById('goalMonthlyValue').textContent=money(monthly);document.getElementById('goalRateValue').textContent=num(rate,1)+'%';S.ui.goal={monthly,rate,target};const {value,months,points}=projectGoal(S.market.total,monthly,rate,target);const unreachable=monthly===0&&rate===0&&target>S.market.total;const years=Math.floor(months/12),rest=months%12,contributed=S.market.total+months*monthly;const max=Math.max(target,...points),W=600,H=180,p=20;const coords=points.map((v,i)=>`${i?'L':'M'}${p+i/Math.max(1,points.length-1)*(W-2*p)},${H-p-v/max*(H-2*p)}`).join(' ');result.innerHTML=`<span class="eyebrow">CON ESTAS HIPÓTESIS</span><div class="goal-time">${unreachable?'No se alcanza':months>=1200?'Más de 100 años':years+' <small>años</small> '+(rest?rest+' <small>meses</small>':'')}</div><p>${unreachable?'Sin aportaciones ni crecimiento, el capital permanece constante.':'para alcanzar '+money(target)+' desde '+money(S.market.total)+'.'}</p><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Simulación del crecimiento con las hipótesis seleccionadas"><line x1="20" x2="580" y1="${H-p-target/max*(H-2*p)}" y2="${H-p-target/max*(H-2*p)}" stroke="var(--muted)" stroke-dasharray="4 4"/><path d="${coords}" fill="none" stroke="var(--green)" stroke-width="3" stroke-linejoin="round"/></svg><div class="goal-split"><span>Capital inicial y aportaciones <b>${money(contributed)}</b></span><span>Crecimiento simulado <b class="positive">${money(value-contributed)}</b></span></div>`;}
