import { lifeDefaults } from './life-schema.js';
// ============================================================
//  storage.js — Operaciones con localStorage y datos D
// ============================================================
import { FALLBACK } from './config.js';
import { D, isFallbackState } from './state.js';

const CORE_KEYS = new Set([
  'schemaVersion', 'dashboardExtras', 'trainingInitialized', 'preferences',
  'workouts', 'activities', 'holdings', 'cash', 'totalInvested',
  'closedTrades', 'history', 'gym', 'books', 'movies', 'series',
  'games', 'brokers', 'watchlist'
]);
const GUARDED_LISTS = ['watchlist', 'brokers', 'games', 'workouts', 'books', 'movies', 'series', 'holdings', 'closedTrades'];
const SNAPSHOT_KEY = 'db_data_snapshots_v1';
const MAX_SNAPSHOTS = 5;
const MIN_SNAPSHOT_GAP_MS = 10 * 60 * 1000;

let _extraFields = {};
let _dataGuardAlert = null;
let _lastSnapshotAt = 0;

export function getDataGuardAlert() { return _dataGuardAlert; }
export function clearDataGuardAlert() { _dataGuardAlert = null; }

// Convierte el campo dividends de array legacy a número
export function _migrateDivs(arr) {
  if (!arr) return arr;
  arr.forEach(item => {
    if (Array.isArray(item.dividends)) {
      let total = 0;
      item.dividends.forEach(d => {
        total += (d.perShare || 0)
          * (d.shares || item.shares || item.totalShares || 0)
          * (1 - (d.withholdingPct || 0));
      });
      item.dividends = Math.round(total * 100) / 100;
    }
    if (item.dividends === undefined) item.dividends = 0;
  });
  return arr;
}

// Fusiona historial local y remoto evitando duplicados por fecha
export function _mergeHistory(local, remote) {
  if (!local || !local.length) return remote || [];
  if (!remote || !remote.length) return local || [];
  const map = {};
  local.forEach(h => { map[h.date] = h; });
  remote.forEach(h => {
    if (!map[h.date]) {
      map[h.date] = h;
    } else if (h.totalValue && h.totalValue !== map[h.date].totalValue) {
      map[h.date] = {
        date: h.date,
        totalInvested: h.totalInvested || map[h.date].totalInvested,
        totalValue: h.totalValue || map[h.date].totalValue
      };
    }
  });
  return Object.values(map).sort((a, b) => a.date.localeCompare(b.date));
}

export function dataCounts(obj) {
  const counts = {};
  for (const k of [...GUARDED_LISTS, 'history', 'gym']) {
    counts[k] = Array.isArray(obj?.[k]) ? obj[k].length : 0;
  }
  return counts;
}

export function detectPartialWipe(localObj, remoteObj) {
  if (!localObj || !remoteObj) return { wiped: [], missing: [] };
  const missing = [];
  const wiped = [];
  const oldSchema = remoteObj.schemaVersion == null
    || (localObj.trainingInitialized === true && remoteObj.trainingInitialized === false);
  for (const k of ['watchlist', 'brokers', 'games', 'workouts']) {
    const localLen = Array.isArray(localObj[k]) ? localObj[k].length : 0;
    if (!localLen) continue;
    if (remoteObj[k] === undefined) {
      missing.push(k);
    } else if (Array.isArray(remoteObj[k]) && remoteObj[k].length === 0) {
      wiped.push(k);
    }
  }
  for (const k of ['books', 'movies', 'series', 'holdings', 'closedTrades']) {
    const localLen = Array.isArray(localObj[k]) ? localObj[k].length : 0;
    if (localLen >= 2 && Array.isArray(remoteObj[k]) && remoteObj[k].length === 0) {
      wiped.push(k);
    }
  }
  // Treat as a regression if an older schema omitted keys, or if 2+ populated collections vanished simultaneously.
  const suspicious = missing.length > 0 || (oldSchema && wiped.length > 0) || wiped.length >= 2;
  return { suspicious, missing, wiped: suspicious ? [...new Set([...missing, ...wiped])] : [] };
}

export function recordLocalSnapshot(reason = 'auto', dataObj = null) {
  if (typeof localStorage === 'undefined') return false;
  try {
    const snapshotData = dataObj || buildDataObj();
    if (!snapshotData || (!snapshotData.holdings?.length && !snapshotData.books?.length && !snapshotData.history?.length)) return false;
    const now = Date.now();
    if (reason === 'auto' && now - _lastSnapshotAt < MIN_SNAPSHOT_GAP_MS) return false;
    const list = getLocalSnapshots();
    const counts = dataCounts(snapshotData);
    const sig = JSON.stringify({ counts, cash: snapshotData.cash, inv: snapshotData.totalInvested, last: snapshotData.history?.at?.(-1)?.date });
    if (reason === 'auto' && list[0]?.sig === sig) { _lastSnapshotAt = now; return false; }
    const entry = { id: `${now}-${Math.random().toString(36).slice(2, 7)}`, at: new Date(now).toISOString(), reason, counts, sig, data: snapshotData };
    const next = [entry, ...list].slice(0, MAX_SNAPSHOTS);
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
    _lastSnapshotAt = now;
    return true;
  } catch (_) {
    // Quota pressure: drop oldest snapshots and retry once with 2 entries.
    try {
      const list = getLocalSnapshots().slice(0, 1);
      const snapshotData = dataObj || buildDataObj();
      const entry = { id: String(Date.now()), at: new Date().toISOString(), reason, counts: dataCounts(snapshotData), data: snapshotData };
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify([entry, ...list]));
      return true;
    } catch (_) { return false; }
  }
}

export function getLocalSnapshots() {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(s => s && s.data && typeof s.data === 'object') : [];
  } catch (_) { return []; }
}

// Hidrata el objeto D desde un objeto fuente (localStorage o GAS)
export function loadDataFromObj(obj, merge) {
  if (!obj || typeof obj !== 'object') return;
  let rescued = [];
  if (merge) {
    const check = detectPartialWipe(D, obj);
    if (check.suspicious && check.wiped.length) {
      recordLocalSnapshot('pre-cloud-rescue');
      rescued = check.wiped;
      _dataGuardAlert = {
        at: new Date().toISOString(),
        fields: rescued,
        message: `Se protegieron localmente (${rescued.join(', ')}) porque la copia remota venía incompleta.`
      };
    }
  }
  const keepLocal = field => merge && rescued.includes(field) && Array.isArray(D[field]) && D[field].length > 0;

  // Preserve any unknown future keys so older builds never strip them.
  const extras = {};
  for (const [k, v] of Object.entries(obj)) {
    if (!CORE_KEYS.has(k)) extras[k] = v;
  }
  _extraFields = merge ? { ..._extraFields, ...extras } : extras;

  D.holdings      = keepLocal('holdings') ? D.holdings : _migrateDivs(obj.holdings || FALLBACK.holdings);
  D.cash          = obj.cash ?? FALLBACK.cash;
  D.totalInvested = obj.totalInvested ?? FALLBACK.totalInvested;
  D.closedTrades  = keepLocal('closedTrades') ? D.closedTrades : _migrateDivs(obj.closedTrades || FALLBACK.closedTrades);
  if (merge) D.history = _mergeHistory(D.history, obj.history || []);
  else       D.history = obj.history || FALLBACK.history || [];
  D.gym       = obj.gym       || FALLBACK.gym;
  D.books     = keepLocal('books') ? D.books : (obj.books || FALLBACK.books);
  D.movies    = keepLocal('movies') ? D.movies : (obj.movies || FALLBACK.movies);
  D.series    = keepLocal('series') ? D.series : (obj.series || FALLBACK.series);
  D.games     = keepLocal('games') ? D.games : (obj.games ?? D.games ?? []);
  D.watchlist = keepLocal('watchlist') ? D.watchlist : (obj.watchlist ?? (merge ? D.watchlist : undefined) ?? FALLBACK.watchlist);
  D.brokers   = keepLocal('brokers') ? D.brokers : (obj.brokers ?? D.brokers ?? []);
  const lifeObj = keepLocal('workouts')
    ? { ...obj, workouts: D.workouts, trainingInitialized: D.trainingInitialized || obj.trainingInitialized }
    : obj;
  Object.assign(D, lifeDefaults(lifeObj, D));
  document.dispatchEvent(new Event('data-loaded'));
}

// Serializa D a un objeto plano para guardar/enviar
export function buildDataObj() {
  return {
    ..._extraFields,
    ...lifeDefaults(D),
    holdings:      D.holdings,
    cash:          D.cash,
    totalInvested: D.totalInvested,
    closedTrades:  D.closedTrades,
    history:       D.history,
    gym:           D.gym,
    books:         D.books,
    movies:        D.movies,
    series:        D.series,
    games:         D.games || [],
    brokers:       D.brokers || [],
    watchlist:     D.watchlist
  };
}

// Carga datos: localStorage → FALLBACK
export function loadData() {
  try {
    const s = localStorage.getItem('db_data');
    if (s) { loadDataFromObj(JSON.parse(s)); return; }
  } catch (e) {
    console.warn('loadData: error leyendo localStorage', e);
  }
  loadDataFromObj(FALLBACK);
}

// Guarda el estado actual en localStorage
export function saveLocal() {
  // GUARD: si D está vacío (FALLBACK) y ya hay un snapshot bueno en
  // localStorage, NO sobreescribir. Protege contra cold-start después
  // de borrar caché donde D se inicializa a FALLBACK antes de que el
  // cloud responda — sin este guard, ese FALLBACK se persistiría y
  // se perdería el último estado conocido.
  if (isFallbackState()) {
    try {
      const existing = localStorage.getItem('db_data');
      if (existing && existing !== '{}') {
        console.warn('[storage] saveLocal abortado: D vacío y db_data ya tiene contenido. Se preserva localStorage.');
        return;
      }
    } catch (_) { /* lectura puede fallar en modo privado */ }
  }
  try {
    const obj = buildDataObj();
    localStorage.setItem('db_data', JSON.stringify(obj));
    recordLocalSnapshot('auto', obj);
  } catch (e) {
    console.warn('saveLocal: error escribiendo localStorage', e);
  }
}

// Actualiza el indicador visual de sincronización en el header
export function updateSyncStatus(state) {
  const el = document.getElementById('syncStatus');
  if (!el) return;
  el.dataset.syncState = state;
  if (state === 'ok') {
    el.dataset.syncedAt = new Date().toISOString();
    el.textContent = 'Synced';
    el.style.color = 'var(--green)';
    el.style.borderColor = 'rgba(34,223,138,.3)';
  } else if (state === 'local') {
    el.textContent = 'Local';
    el.style.color = 'var(--text-dim)';
    el.style.borderColor = 'var(--border)';
  } else if (state === 'err') {
    el.textContent = 'Sync error';
    el.style.color = 'var(--amber)';
    el.style.borderColor = 'rgba(255,170,34,.3)';
  } else {
    el.textContent = '';
    el.style.borderColor = 'var(--border)';
  }
}
