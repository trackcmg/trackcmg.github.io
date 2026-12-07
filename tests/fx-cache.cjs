// Real portfolio code with isolated clocks/storage for two independent devices.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=name=>fs.readFileSync(path.join(root,'js',name),'utf8');
const source=read('portfolio.js').replace(/^import .*;\r?\n/gm,'').replace(/^export /gm,'');
const key=source.includes("getItem('trackmrp_pf_fx')")?'trackmrp_pf_fx':'pf_fx';
const start=Date.parse('2026-12-08T12:00:00Z');
function device(cached){
 let now=start,saves=0,mode='ok';const calls=[],memory=new Map(),elements={dot:{style:{}},ts:{textContent:''}};
 if(cached)memory.set(key,JSON.stringify(cached));
 class Clock extends Date{constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
 const ctx=vm.createContext({console,AbortController,Date:Clock,setTimeout,clearTimeout,locale:()=> 'en-GB',
  D:{holdings:[{ticker:'TEST',shares:2,currency:'CAD'}],cash:10,totalInvested:100,closedTrades:[],history:[{date:'2025-01-01',totalInvested:100,totalValue:100}]},
  _cloudReady:true,_authed:true,PROXY_URL:'https://example.invalid/exec',saveAndSync:()=>saves++,
  localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)},
  document:{addEventListener(){},getElementById:id=>elements[id]},
  fetch:async(url,options)=>{
   calls.push({url,options});
   if(!url.includes('latest/EUR'))return {ok:true,json:async()=>({chart:{result:[{meta:{regularMarketPrice:12,previousClose:10,currency:'CAD'},indicators:{quote:[{close:[12]}]},timestamp:[]}]}})};
   if(mode==='offline'||(mode==='secondary'&&url.includes('exchangerate-api')))throw Error('offline');
   let data={base:'EUR',date:new Date(now).toISOString().slice(0,10),rates:{USD:1.1,CAD:1.5,GBP:.8,JPY:160}};
   if(mode==='stale')data.date='2026-08-29';
   if(mode==='incomplete')delete data.rates.JPY;
   if(mode==='future')data.date='2099-01-01';
   if(mode==='base')data.base='USD';
   if(mode==='older')data.date=new Date(now-86400000).toISOString().slice(0,10);
   if(mode==='secondary')data={result:'success',base_code:'EUR',time_last_update_unix:Math.floor(now/1000),time_next_update_unix:Math.floor(now/1000)+600,rates:data.rates};
   return {ok:true,json:async()=>data};
  }
 });
 vm.runInContext(source,ctx);ctx.renderPortfolio=()=>{};ctx.rSkeletons=()=>{};ctx.renderHistory=()=>{};
 return {ctx,calls,memory,elements,get saves(){return saves;},set mode(value){mode=value;},advance:ms=>now+=ms,
  fxCalls:()=>calls.filter(x=>x.url.includes('latest/EUR'))};
}
async function fxTests(){
 const pc=device({USD:.92,CAD:.68,GBP:1.17,JPY:.006}),mobile=device({USD:.81,CAD:.61,GBP:1.12,JPY:.0058});
 assert.notEqual(pc.ctx.fxR('CAD'),mobile.ctx.fxR('CAD'),'different legacy device caches reproduce the issue');
 await Promise.all([pc.ctx.refreshPortfolio(),mobile.ctx.refreshPortfolio()]);
 assert.equal(pc.ctx.fxR('CAD'),1/1.5);assert.equal(pc.ctx.fxR('CAD'),mobile.ctx.fxR('CAD'));
 assert.equal(pc.ctx.D.history.at(-1).totalValue,26);assert.equal(pc.ctx.D.history.at(-1).totalValue,mobile.ctx.D.history.at(-1).totalValue);
 assert.equal(pc.ctx.D.history[0].totalValue,100,'earlier history is unchanged');
 assert.equal(pc.fxCalls().length,1);assert.equal(pc.fxCalls()[0].options.cache,'no-store');
 const stored=JSON.parse(pc.memory.get(key));assert.equal(stored._checkedAt,start);assert.ok(stored._asOf>0);
 await pc.ctx.fetchFx();assert.equal(pc.fxCalls().length,1,'verified hourly cache avoids unnecessary requests');
 const reopened=device(stored);await reopened.ctx.fetchFx();assert.equal(reopened.fxCalls().length,0,'recent verified cache survives reload');
 reopened.advance(3600000);await reopened.ctx.fetchFx();assert.equal(reopened.fxCalls().length,1,'hour-old cache must be checked');
 await pc.ctx.refreshPortfolio(true);assert.equal(pc.fxCalls().length,2,'manual refresh checks the network immediately');

 pc.mode='offline';pc.advance(3600000);const history=JSON.stringify(pc.ctx.D.history),saves=pc.saves;
 await pc.ctx.refreshPortfolio();assert.match(pc.elements.ts.textContent,/Parcial/);assert.equal(pc.ctx.fxR('CAD'),1/1.5);
 assert.equal(JSON.stringify(pc.ctx.D.history),history);assert.equal(pc.saves,saves,'failed FX never creates/replaces a history snapshot');
 for(const mode of ['stale','incomplete','future','base','older']){
  pc.mode=mode;assert.equal(await pc.ctx.fetchFx(true),false,mode+' data is rejected');assert.equal(pc.ctx.fxR('CAD'),1/1.5);
 }
 const expired=device({...stored,_asOf:start-10*86400000});await expired.ctx.fetchFx();assert.equal(expired.fxCalls().length,1,'recently checked ancient provider data is still stale');
 const fallback=device();fallback.mode='secondary';assert.equal(await fallback.ctx.fetchFx(),true);assert.equal(fallback.fxCalls().length,2);
 assert.equal(fallback.ctx.fxR('JPY'),1/160);fallback.advance(600000);await fallback.ctx.fetchFx();assert.equal(fallback.fxCalls().length,4,'provider publication deadline expires the cache earlier than one hour');
 const unknown=device();unknown.mode='offline';assert.equal(await unknown.ctx.fetchFx(),false);assert.equal(unknown.memory.has(key),false,'static fallback is never stored as verified');
}
async function resumeTests(){
 let now=start,cloudReads=0,refreshes=0,renders=0,resolve,authed=true,fail=false;
 const ctx=vm.createContext({Date:{now:()=>now},get _authed(){return authed;},navigator:{onLine:true},document:{visibilityState:'visible'},
  fetchDataFromCloud:()=>{cloudReads++;if(fail==='throw')throw Error('network');return fail?Promise.resolve(false):new Promise(r=>resolve=r);},
  renderAll:()=>renders++,refreshPortfolio:async()=>refreshes++});
 const app=read('app.js'),a=app.indexOf('let _resuming ='),b=app.indexOf('// ── Handlers de Google Sign-In',a);
 assert.ok(a>0&&b>a);vm.runInContext(app.slice(a,b),ctx);
 const pending=ctx._resumePortfolio();await ctx._resumePortfolio();assert.equal(cloudReads,1);assert.equal(refreshes,0);
 resolve(true);await pending;assert.equal(renders,1);assert.equal(refreshes,1);
 await ctx._resumePortfolio();assert.equal(cloudReads,1,'focus/visibility burst does not duplicate work');
 now+=6000;ctx.document.visibilityState='hidden';await ctx._resumePortfolio();assert.equal(cloudReads,1);
 ctx.document.visibilityState='visible';ctx.navigator.onLine=false;await ctx._resumePortfolio();assert.equal(cloudReads,1);
 ctx.navigator.onLine=true;authed=false;await ctx._resumePortfolio();assert.equal(cloudReads,1);
 authed=true;fail=true;await ctx._resumePortfolio();assert.equal(cloudReads,2);assert.equal(refreshes,2,'price refresh still runs after an unsuccessful cloud read');
 now+=6000;fail='throw';await ctx._resumePortfolio();assert.equal(refreshes,3,'unexpected cloud errors must not block price refresh or leave the resume lock held');
 assert.ok(app.includes("addEventListener('visibilitychange', _resumePortfolio)"));assert.ok(app.includes("addEventListener('focus', _resumePortfolio)"));
 assert.ok(app.includes("toast('Back online', 'ok'); _resumePortfolio()"));
}
(async()=>{await fxTests();await resumeTests();console.log('PASS: independent devices converge, dated hourly expiry, publication deadline, forced refresh, stale/incomplete/wrong-base rejection, offline retention, safe snapshots and deduplicated app resume.');})().catch(e=>{console.error(e);process.exitCode=1;});
