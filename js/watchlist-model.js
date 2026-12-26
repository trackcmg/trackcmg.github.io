export const WATCH_PRICE_TTL=10*60*1000;
const SUBUNIT_CURRENCIES={GBp:'GBP',GBX:'GBP',GBx:'GBP',ILA:'ILS',ILX:'ILS',ZAc:'ZAR'};
export function normalizeWatchQuote(result,updatedAt){
 const m=result?.meta;if(!m)return null;
 const mapped=SUBUNIT_CURRENCIES[m.currency],scale=mapped?100:1;
 let rawPrice=m.regularMarketPrice;
 if(!Number.isFinite(rawPrice)||rawPrice<=0){
  const closes=(result.indicators?.quote?.[0]?.close||[]).filter(v=>Number.isFinite(v)&&v>0);
  if(closes.length)rawPrice=closes[closes.length-1];
 }
 const price=rawPrice/scale;
 const rawPrev=Number.isFinite(m.chartPreviousClose)&&m.chartPreviousClose>0?m.chartPreviousClose:m.previousClose;
 const prev=Number.isFinite(rawPrev)&&rawPrev>0?rawPrev/scale:null;
 if(!Number.isFinite(price)||price<=0)return null;
 const dayPct=prev>0?(price/prev-1)*100:null;
 const marketTime=Number.isFinite(m.regularMarketTime)&&m.regularMarketTime>0?m.regularMarketTime*1000:null;
 return {price,prev,dayPct,currency:mapped||m.currency,updatedAt,marketTime,stale:false};
}
export function mergeWatchQuotes(portfolioQuotes={},watchQuotes={}){
 const merged={};
 const keys=new Set([...Object.keys(portfolioQuotes||{}),...Object.keys(watchQuotes||{})]);
 for(const tk of keys){
  const pq=portfolioQuotes?.[tk],wq=watchQuotes?.[tk];
  const pOk=Number.isFinite(pq?.price)&&pq.price>0,wOk=Number.isFinite(wq?.price)&&wq.price>0;
  if(pOk&&wOk){
   const pTime=pq.updatedAt||0,wTime=wq.updatedAt||0;
   merged[tk]=(!pq.stale&&(wq.stale||pTime>wTime))?pq:wq;
  }else if(wOk)merged[tk]=wq;
  else if(pOk)merged[tk]=pq;
 }
 return merged;
}
export function watchRows(items,quotes){
 return items.map((x,i)=>{
  const q=quotes[x.ticker],hasPrice=Number.isFinite(q?.price)&&q.price>0,compatible=!q?.currency||q.currency===x.currency;
  const price=hasPrice?q.price:null,distPct=hasPrice&&compatible&&Number.isFinite(x.targetPrice)&&x.targetPrice>0?(price/x.targetPrice-1)*100:null;
  const dayPct=hasPrice&&Number.isFinite(q?.dayPct)?q.dayPct:(hasPrice&&Number.isFinite(q?.prev)&&q.prev>0?(price/q.prev-1)*100:null);
  return {x,i,price,prev:Number.isFinite(q?.prev)?q.prev:null,dayPct,currency:q?.currency||x.currency,currencyMismatch:hasPrice&&!compatible,distPct,hit:distPct!=null&&distPct<=0,stale:!!q?.stale,pinned:/berkshire/i.test(x.name||'')||/^BRK[-.][AB]$/i.test(x.ticker),updatedAt:q?.updatedAt||null,marketTime:q?.marketTime||null};
 }).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||(a.distPct??Infinity)-(b.distPct??Infinity)||a.i-b.i);
}
