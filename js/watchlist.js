// ============================================================
//  watchlist.js — Watchlist de stocks con precio objetivo
// ============================================================
import { PROXY_URL } from './config.js';
import { D } from './state.js';
import { saveAndSync } from './cloud.js';
import { WATCH_PRICE_TTL, normalizeWatchQuote } from './watchlist-model.js';

const F2 = v => isFinite(v) ? (Math.abs(v) < 10 ? v.toFixed(3) : v.toFixed(2)) : '—';

// Color según distancia al objetivo
// ≤ 0%: verde | 0–30%: naranja | > 30%: rojo | sin precio: muted
function _distColor(distPct, hasPrice) {
  if (!hasPrice) return 'var(--text-muted)';
  if (distPct <= 0)  return 'var(--green)';
  if (distPct <= 30) return 'var(--amber)';
  return 'var(--red)';
}

let _prices = {};
let _refreshing = false;
let _refreshPromise = null, _failed = 0, _pendingForce = false, _done = 0, _total = 0;
try {
  const cached = JSON.parse(localStorage.getItem('watch_prices_v1') || '{}');
  for (const [ticker, q] of Object.entries(cached)) {
    if (q && Number.isFinite(q.price) && q.price > 0 && Number.isFinite(q.updatedAt)) _prices[ticker] = q;
  }
} catch {}

export function getWatchlistSnapshot() {
  return {
    quotes: Object.fromEntries((D.watchlist || []).filter(w => _prices[w.ticker]).map(w => [w.ticker, { ..._prices[w.ticker] }])),
    refreshing: _refreshing,
    failed: _failed,
    progress: { done: _done, total: _total }
  };
}

function publishPrices() {
  try { localStorage.setItem('watch_prices_v1', JSON.stringify(_prices)); } catch {}
  renderWatchlist();
  document.dispatchEvent(new Event('watchlist-prices-updated'));
}

async function _pFetch(u) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 15000);
  try {
    const sep = PROXY_URL.includes('?') ? '&' : '?';
    const r = await fetch(`${PROXY_URL}${sep}url=${encodeURIComponent(u)}&_t=${Date.now()}`, { signal: controller.signal, cache: 'no-store' });
    if (!r.ok) throw new Error('Proxy:' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}

async function _fetchWatchQuote(tk) {
  const urls = [
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(tk)}?range=5d&interval=1d`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(tk)}?range=5d&interval=1d`
  ];
  let lastErr;
  for (let attempt = 0; attempt < urls.length; attempt++) {
    try {
      const d = await _pFetch(urls[attempt]);
      const quote = normalizeWatchQuote(d?.chart?.result?.[0], Date.now());
      if (!quote) throw Error('No quote');
      return quote;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise(r => setTimeout(r, 350));
    }
  }
  throw lastErr || Error('Quote failed');
}

export function refreshWatchlist({ force = false } = {}) {
  if (_refreshPromise) {
    if (force) _pendingForce = true;
    return _refreshPromise;
  }
  const now = Date.now();
  const tickers = [...new Set((D.watchlist || []).map(i => i.ticker).filter(Boolean))]
    .filter(tk => force || !_prices[tk] || _prices[tk].stale || now - _prices[tk].updatedAt > WATCH_PRICE_TTL)
    .sort((a, b) => Number(/^BRK[-.][AB]$/i.test(b)) - Number(/^BRK[-.][AB]$/i.test(a)));
  if (!tickers.length) { renderWatchlist(); return Promise.resolve(); }
  _refreshing = true; _failed = 0; _done = 0; _total = tickers.length; publishPrices();
  _refreshPromise = (async () => {
    try {
      for (let start = 0; start < tickers.length; start += 6) {
        await Promise.allSettled(tickers.slice(start, start + 6).map(async tk => {
          try {
            _prices[tk] = await _fetchWatchQuote(tk);
          } catch {
            _failed++;
            if (_prices[tk]) _prices[tk] = { ..._prices[tk], stale: true };
          } finally {
            _done++;
          }
        }));
        publishPrices();
      }
    } finally {
      _refreshing = false; _refreshPromise = null; publishPrices();
      if (_pendingForce) { _pendingForce = false; refreshWatchlist({ force: true }); }
    }
  })();
  return _refreshPromise;
}

export function renderWatchlist() {
  const items = D.watchlist || [];
  const tbody = document.getElementById('wlBody');
  const empty = document.getElementById('wlEmpty');
  if (!tbody) return;

  if (!items.length) {
    tbody.innerHTML = '';
    if (empty) empty.style.display = '';
    return;
  }
  if (empty) empty.style.display = 'none';

  tbody.innerHTML = items.map((item, i) => {
    const pd       = _prices[item.ticker];
    const hasPrice = pd && isFinite(pd.price);
    const price    = hasPrice ? pd.price : null;
    const distPct  = hasPrice && item.targetPrice > 0 ? ((price - item.targetPrice) / item.targetPrice * 100) : null;
    const hit      = hasPrice && distPct != null && distPct <= 0;
    const color    = _distColor(distPct, hasPrice);
    const displayName = item.name || item.ticker;

    return `<tr data-wl-idx="${i}" style="${hit ? 'background:rgba(34,223,138,.07);' : ''}">
      <td style="font-family:'IBM Plex Mono',monospace;font-weight:600;color:${color}">
        ${displayName}
        ${hit ? '<span style="font-size:9px;background:rgba(34,223,138,.2);color:var(--green);border-radius:4px;padding:1px 5px;margin-left:6px;letter-spacing:.5px">TARGET</span>' : ''}
        ${pd?.stale ? '<span style="font-size:9px;background:rgba(255,170,34,.18);color:var(--amber);border-radius:4px;padding:1px 5px;margin-left:6px;letter-spacing:.5px">STALE</span>' : ''}
      </td>
      <td style="font-family:'IBM Plex Mono',monospace;font-weight:600;color:${color}">
        ${distPct != null ? (distPct >= 0 ? '+' : '') + distPct.toFixed(2) + '%' : '—'}
      </td>
      <td style="font-family:'IBM Plex Mono',monospace">
        ${hasPrice ? F2(price) : '<span style="color:var(--text-muted)">—</span>'}
        <span style="font-size:10px;color:var(--text-muted)">${pd?.currency || item.currency}</span>
      </td>
      <td style="font-family:'IBM Plex Mono',monospace">
        ${item.targetPrice ? F2(item.targetPrice) : '—'}
        <span style="font-size:10px;color:var(--text-muted)">${item.currency}</span>
      </td>
      <td>
        <button class="btn btn-sm wl-del-btn" data-wl-idx="${i}"
          style="padding:2px 8px;font-size:11px;color:var(--red);border-color:rgba(255,68,102,.3)"
          title="Remove">&#x2715;</button>
      </td>
    </tr>`;
  }).join('');
}

// ── Modal de edición ─────────────────────────────────────────
function _openEditModal(idx) {
  const item = (D.watchlist || [])[idx];
  if (!item) return;
  const ov  = document.getElementById('ov');
  const mod = document.getElementById('mod');
  if (!ov || !mod) return;
  const curs = [...new Set(['USD', 'EUR', 'GBP', 'CAD', 'JPY', 'PLN', 'CHF', 'SEK', 'NOK', 'DKK', 'AUD', 'HKD', item.currency].filter(Boolean))];

  mod.innerHTML = `
    <h2 style="margin:0 0 20px;font-size:16px">Edit Watchlist Item</h2>
    <div class="fg"><label>Ticker</label>
      <input id="wlEditTicker" type="text" value="${item.ticker}" style="text-transform:uppercase">
    </div>
    <div class="fg"><label>Name</label>
      <input id="wlEditName" type="text" value="${item.name || ''}" placeholder="${item.ticker}">
    </div>
    <div class="fg"><label>Target price</label>
      <input id="wlEditTarget" type="number" value="${item.targetPrice}" step="0.001" min="0.001">
    </div>
    <div class="fg"><label>Currency</label>
      <select id="wlEditCurrency" class="input">
        ${curs.map(c => `<option value="${c}" ${item.currency === c ? 'selected' : ''}>${c}</option>`).join('')}
      </select>
    </div>
    <div style="display:flex;gap:10px;margin-top:20px">
      <button class="btn btn-g" id="wlEditSave" style="flex:1;justify-content:center">Save</button>
      <button class="btn" id="wlEditCancel" style="flex:1;justify-content:center">Cancel</button>
    </div>`;

  ov.style.display = 'flex';

  document.getElementById('wlEditCancel').addEventListener('click', () => {
    ov.style.display = 'none';
    mod.innerHTML = '';
  });

  document.getElementById('wlEditSave').addEventListener('click', () => {
    const ticker      = (document.getElementById('wlEditTicker').value || '').trim().toUpperCase();
    const name        = (document.getElementById('wlEditName').value   || '').trim();
    const targetPrice = parseFloat(document.getElementById('wlEditTarget').value);
    const currency    = document.getElementById('wlEditCurrency').value;
    if (!ticker || !isFinite(targetPrice) || targetPrice <= 0) return;
    D.watchlist[idx] = { ticker, name, targetPrice, currency };
    saveAndSync();
    ov.style.display = 'none';
    mod.innerHTML = '';
    renderWatchlist();
    refreshWatchlist({ force: true });
  });
}

export function initWatchlist() {
  // ── Formulario de añadir ─────────────────────────────────
  const form = document.getElementById('wlForm');
  if (form) {
    form.addEventListener('submit', e => {
      e.preventDefault();
      const ticker      = (document.getElementById('wlTicker').value  || '').trim().toUpperCase();
      const targetPrice = parseFloat(document.getElementById('wlTarget').value);
      const currency    = document.getElementById('wlCurrency').value || 'USD';
      const name        = (document.getElementById('wlName').value    || '').trim();
      if (!ticker || !isFinite(targetPrice) || targetPrice <= 0) return;
      if (!D.watchlist) D.watchlist = [];
      D.watchlist.push({ ticker, targetPrice, currency, name });
      saveAndSync();
      form.reset();
      document.getElementById('wlCurrency').value = 'USD';
      renderWatchlist();
      refreshWatchlist();
    });
  }

  // ── Delegación: click en fila (edit) o botón eliminar ───
  document.addEventListener('click', e => {
    // Botón eliminar
    const delBtn = e.target.closest('.wl-del-btn');
    if (delBtn) {
      e.stopPropagation();
      const idx = parseInt(delBtn.dataset.wlIdx);
      if (!D.watchlist || isNaN(idx) || idx < 0 || idx >= D.watchlist.length) return;
      D.watchlist.splice(idx, 1);
      saveAndSync();
      renderWatchlist();
      return;
    }

    // Click en fila en modo edición → abrir modal
    if (!document.body.classList.contains('edit-mode')) return;
    const row = e.target.closest('tr[data-wl-idx]');
    if (!row || !row.closest('#wlTable')) return;
    _openEditModal(parseInt(row.dataset.wlIdx));
  });
}
