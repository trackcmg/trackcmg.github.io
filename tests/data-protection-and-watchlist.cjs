// Regression tests for partial-wipe cloud protection, unknown-key preservation,
// auto-snapshots, SW live-quote bypass, and watchlist quote merging/retries.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const strip = s => s.replace(/^import .*;\r?\n/gm, '').replace(/^export \{.*\};\r?\n/gm, '').replace(/^export /gm, '');

// 1. Storage partial-wipe rescue, unknown keys & rolling snapshots
{
  const ls = new Map();
  const D = {};
  const ctx = vm.createContext({
    console, JSON, Date, Math, Object, Array, Set, Map, Number, structuredClone,
    Event: class {},
    document: { dispatchEvent() {}, getElementById: () => null },
    localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v) },
    D,
    FALLBACK: { holdings: [], cash: 0, totalInvested: 0, closedTrades: [], history: [], gym: [], books: [], movies: [], series: [], games: [], watchlist: [] },
    isFallbackState: () => !D.holdings?.length && !D.books?.length
  });
  vm.runInContext(
    strip(read('js/artwork-model.js')) + '\n' +
    strip(read('js/life-schema.js')) + '\n' +
    strip(read('js/storage.js')) + '\n' +
    'this.api = { loadDataFromObj, buildDataObj, saveLocal, detectPartialWipe, getLocalSnapshots, getDataGuardAlert, clearDataGuardAlert };',
    ctx
  );

  const healthy = {
    schemaVersion: 2,
    trainingInitialized: true,
    holdings: [{ ticker: 'AMR', shares: 100, entryPrice: 170, currency: 'USD' }],
    cash: 100,
    totalInvested: 50000,
    closedTrades: [],
    history: [{ date: '2026-12-16', totalInvested: 50000, totalValue: 70000 }],
    gym: [{ date: '2026-12-01', weight: 75 }],
    books: [{ title: 'Book A' }, { title: 'Book B' }],
    movies: [{ title: 'Movie A' }, { title: 'Movie B' }],
    series: [{ title: 'Series A' }, { title: 'Series B' }],
    games: [{ title: 'Game A' }, { title: 'Game B' }],
    workouts: [{ id: 'w1', date: '2026-12-10', mode: 'gym', muscles: ['chest'], sets: { chest: 10 } }, { id: 'w2', date: '2026-12-12', mode: 'gym', muscles: ['back'], sets: { back: 10 } }],
    brokers: [{ name: 'IBKR', deposits: 50000, withdrawals: 0, cash: 100 }],
    watchlist: [{ ticker: 'TSLA', targetPrice: 200, currency: 'USD' }, { ticker: 'BRK-B', targetPrice: 490, currency: 'USD' }],
    futureKey: { kept: true }
  };

  ctx.api.loadDataFromObj(healthy, false);
  ctx.api.saveLocal();
  assert.equal(ctx.api.buildDataObj().futureKey.kept, true, 'unknown keys preserved');
  assert.equal(ctx.api.getLocalSnapshots().length, 1, 'initial auto snapshot recorded');

  // Simulate an old May-2026 client overwriting Drive with only the original 9 keys
  const oldClientRemote = {
    holdings: [{ ticker: 'AMR', shares: 100, entryPrice: 170, currency: 'USD' }, { ticker: 'KSPI', shares: 35, entryPrice: 90, currency: 'USD' }],
    cash: 55,
    totalInvested: 53000,
    closedTrades: [],
    history: [{ date: '2026-12-17', totalInvested: 53000, totalValue: 73000 }],
    gym: [{ date: '2026-12-01', weight: 75 }],
    books: [{ title: 'Book A' }, { title: 'Book B' }],
    movies: [{ title: 'Movie A' }, { title: 'Movie B' }],
    series: [{ title: 'Series A' }, { title: 'Series B' }]
  };

  ctx.api.loadDataFromObj(oldClientRemote, true);
  assert.equal(D.holdings.length, 2, 'newer portfolio holdings accepted from cloud');
  assert.equal(D.history.length, 2, 'history merged cleanly');
  assert.equal(D.watchlist.length, 2, 'watchlist rescued from local');
  assert.equal(D.brokers.length, 1, 'brokers rescued from local');
  assert.equal(D.games.length, 2, 'games rescued from local');
  assert.equal(D.workouts.length, 2, 'workouts rescued from local');
  assert.ok(ctx.api.getDataGuardAlert(), 'data guard alert raised');
  assert.ok(ctx.api.getLocalSnapshots().length >= 2, 'pre-cloud-rescue snapshot saved');
}

// 2. Watchlist quote merging, retry fallback, stale marking & subunit scaling
{
  const ls = new Map();
  const calls = [];
  let failFirstAttempt = true;
  const ctx = vm.createContext({
    console, JSON, Date, Math, Object, Array, Set, Map, Number, URL, AbortController, setTimeout, clearTimeout,
    Event: class {},
    D: { watchlist: [{ ticker: 'TSLA', name: 'Tesla', currency: 'USD', targetPrice: 400 }, { ticker: 'FAIL', name: 'Broken', currency: 'USD', targetPrice: 10 }] },
    PROXY_URL: 'https://script.google.com/macros/s/test/exec',
    localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, v) },
    document: { getElementById: () => null, dispatchEvent() {} },
    fetch: async (url, opts) => {
      assert.equal(opts.cache, 'no-store', 'watchlist fetch uses cache: no-store');
      const outer = new URL(url);
      assert.ok(outer.searchParams.get('_t'), 'cache buster present');
      const inner = new URL(outer.searchParams.get('url'));
      const tk = decodeURIComponent(inner.pathname.split('/').at(-1));
      calls.push({ tk, host: inner.hostname });
      if (tk === 'FAIL') throw new Error('network error');
      if (tk === 'TSLA' && failFirstAttempt) { failFirstAttempt = false; throw new Error('transient'); }
      return { ok: true, json: async () => ({ chart: { result: [{ meta: { currency: 'USD', regularMarketPrice: 380, chartPreviousClose: 390, regularMarketTime: 1798135200 } }] } }) };
    }
  });
  vm.runInContext(
    strip(read('js/watchlist-model.js')) + '\n' +
    strip(read('js/watchlist.js')) + '\n' +
    'this.api = { refreshWatchlist, getWatchlistSnapshot, normalizeWatchQuote, mergeWatchQuotes, watchRows };',
    ctx
  );

  (async () => {
    await ctx.api.refreshWatchlist({ force: true });
    const snap = ctx.api.getWatchlistSnapshot();
    assert.equal(snap.quotes.TSLA.price, 380, 'TSLA succeeded on query2 retry');
    assert.equal(snap.quotes.TSLA.stale, false);
    assert.ok(calls.some(c => c.tk === 'TSLA' && c.host === 'query2.finance.yahoo.com'), 'retried against query2');
    assert.equal(snap.failed, 1, 'FAIL counted once after retry exhaustion');

    // mergeWatchQuotes prefers fresher live portfolio quote over stale watchlist quote
    const merged = ctx.api.mergeWatchQuotes(
      { TSLA: { price: 395, prev: 390, currency: 'USD', updatedAt: 2000, stale: false } },
      { TSLA: { price: 380, prev: 390, currency: 'USD', updatedAt: 1000, stale: true } }
    );
    assert.equal(merged.TSLA.price, 395, 'fresh portfolio quote beats stale watchlist quote');

    // SW bypass check
    const sw = read('sw.js');
    assert.match(sw, /script\.google\.com[\s\S]*searchParams\.has\('url'\)[\s\S]*cache:\s*'no-store'/, 'SW bypasses cache for live quote proxy');
    console.log('PASS: partial-wipe rescue, unknown-key preservation, auto-snapshots, watchlist retry/cache-bust/merge, and SW quote bypass.');
  })().catch(e => { console.error(e); process.exitCode = 1; });
}
