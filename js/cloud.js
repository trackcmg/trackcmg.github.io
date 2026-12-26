// ============================================================
//  cloud.js — Backend vía Apps Script (Drive)
//
//  Lectura y escritura de un único fichero JSON en Drive,
//  a través de un Apps Script publicado como Web App.
//  Cada request incluye el id_token de Google; el GAS valida
//  firma + allowlist y responde 'unauthorized' si no procede.
// ============================================================
import { PROXY_URL } from './config.js';
import { toast } from './utils.js';
import { loadDataFromObj, buildDataObj, saveLocal, updateSyncStatus, dataCounts, getDataGuardAlert } from './storage.js';
import { getSessionToken, onUnauthorizedFromServer } from './auth.js';
import { isFallbackState } from './state.js';
export { updateSyncStatus };

const GUARD_KEY = 'db_cloud_guard_v1';
let _lastKnownCounts = null;
try {
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem(GUARD_KEY);
    if (saved) _lastKnownCounts = JSON.parse(saved);
  }
} catch (_) {}

function _rememberCounts(obj) {
  if (typeof dataCounts !== 'function') return;
  const counts = dataCounts(obj);
  _lastKnownCounts = counts;
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(GUARD_KEY, JSON.stringify(counts)); } catch (_) {}
}

function _isSuspiciousDrop(nextObj) {
  if (!_lastKnownCounts || typeof dataCounts !== 'function') return [];
  const next = dataCounts(nextObj);
  const dropped = [];
  for (const k of ['watchlist', 'brokers', 'games', 'workouts', 'books', 'movies', 'series', 'holdings']) {
    const prevCount = _lastKnownCounts[k] || 0;
    const minPrev = k === 'brokers' ? 1 : 2;
    if (prevCount >= minPrev && next[k] === 0) dropped.push(k);
  }
  return dropped.length >= 2 ? dropped : [];
}

// ── ¿Es vacío/fallback este payload remoto? ─────────────────
// Útil para detectar respuestas de cloud que sobreescribirían
// datos buenos locales con FALLBACK.
function _payloadIsEmpty(j) {
  if (!j) return true;
  const noHoldings = !j.holdings || !Array.isArray(j.holdings) || j.holdings.length === 0;
  const noCash     = !j.cash;
  const noInvested = !j.totalInvested;
  const noClosed   = !j.closedTrades || !Array.isArray(j.closedTrades) || j.closedTrades.length === 0;
  return noHoldings && noCash && noInvested && noClosed && !j.trainingInitialized && !['history','gym','books','movies','series','watchlist','games','workouts','brokers'].some(k => Array.isArray(j[k]) && j[k].length);
}

export let _cloudReady = false;
let cloudReading = false;

async function _loadFromGAS() {
  if (!PROXY_URL) { console.warn('[GAS] PROXY_URL no configurada.'); updateSyncStatus('local'); return false; }
  const token = getSessionToken();
  if (!token) { updateSyncStatus('local'); return false; }
  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 20000);
    const url = PROXY_URL + '?action=getData&session_token=' + encodeURIComponent(token) + '&t=' + Date.now();
    const res = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    if (!text || text === '{}' || text === 'No URL' || text === 'Blocked') {
      updateSyncStatus('local'); return false;
    }
    let j;
    try { j = JSON.parse(text); } catch { updateSyncStatus('local'); return false; }
    if (j && j.error === 'unauthorized') {
      onUnauthorizedFromServer();
      toast('Sesión caducada', 'err');
      updateSyncStatus('local');
      return false;
    }
    if (j && j.holdings) {
      // GUARD: si el cloud está vacío pero local tiene datos buenos,
      // NO aplicar — protege contra contagio cuando otra sesión nukeó cloud.
      if (_payloadIsEmpty(j) && !isFallbackState()) {
        console.warn('[cloud] _loadFromGAS: cloud vacío, local con datos. Se ignora payload remoto para no sobreescribir.');
        toast('Cloud vacío — manteniendo datos locales', 'err');
        updateSyncStatus('local');
        return false;
      }
      loadDataFromObj(j, true);
      saveLocal();
      const current = buildDataObj();
      _rememberCounts(current);
      _cloudReady = true;
      if (typeof getDataGuardAlert === 'function' && getDataGuardAlert()) {
        toast('Protección activa: se conservaron datos locales frente a una copia remota incompleta', 'err');
        updateSyncStatus('local');
      } else {
        updateSyncStatus('ok');
      }
      return true;
    }
    return false;
  } catch (e) {
    console.warn('[GAS] _loadFromGAS:', e.message);
    updateSyncStatus(e.name === 'AbortError' ? 'local' : 'err');
    return false;
  }
}

async function _saveToGAS(options = {}) {
  if (!PROXY_URL) { updateSyncStatus('local'); return false; }
  const token = getSessionToken();
  if (!token) { updateSyncStatus('local'); return false; }
  // GUARD: nunca subir D vacío al cloud. Protege contra la race condition
  // donde un cold-start con localStorage limpio dispara un saveAndSync
  // antes de que fetchDataFromCloud termine, sobreescribiendo cloud con
  // FALLBACK y borrando todos los datos del usuario.
  if (isFallbackState()) {
    console.warn('[cloud] _saveToGAS abortado: D está en estado FALLBACK. No se sobreescribe cloud.');
    return false;
  }
  const dataObj = buildDataObj();
  if (!options?.force) {
    const dropped = _isSuspiciousDrop(dataObj);
    if (dropped.length) {
      console.warn('[cloud] _saveToGAS bloqueado por caída simultánea en:', dropped);
      toast('Sincronización bloqueada para proteger tus datos (' + dropped.join(', ') + ')', 'err');
      updateSyncStatus('err');
      return false;
    }
  }
  try {
    const payload = JSON.stringify({ session_token: token, data: JSON.stringify(dataObj) });
    const res = await fetch(PROXY_URL, {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain' }, body: payload
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const text = await res.text();
    let j = null;
    try { j = JSON.parse(text); } catch {}
    if (!j) { const m = text.match(/\{[^]*\}/); if (m) { try { j = JSON.parse(m[0]); } catch {} } }
    if (j && j.error === 'unauthorized') {
      onUnauthorizedFromServer();
      toast('Sesión caducada', 'err');
      updateSyncStatus('local');
      return false;
    }
    if (j && j.error) {
      console.warn('[GAS] save error:', j.error);
      toast('Sync: ' + j.error, 'err');
      updateSyncStatus('err');
      return false;
    }
    _rememberCounts(dataObj);
    toast('Synced', 'ok'); updateSyncStatus('ok'); return true;
  } catch (e) {
    console.warn('[GAS] _saveToGAS:', e.message);
    toast('Sync failed', 'err'); updateSyncStatus('err'); return false;
  }
}

export async function fetchDataFromCloud() {
  cloudReading = true; document.dispatchEvent(new Event('sync-state-changed'));
  try { return await _loadFromGAS(); } finally { cloudReading = false; document.dispatchEvent(new Event('sync-state-changed')); }
}

let pendingCloudWrites = 0;
let cloudWriteSequence = 0;
let unconfirmedCloudChanges = false;
// Used only by the app updater: never reload across an in-flight/failed save.
export function getCloudStatus() { return { ready: _cloudReady, loading: cloudReading, saving: pendingCloudWrites > 0, pending: unconfirmedCloudChanges }; }
export function hasPendingCloudChanges() { return pendingCloudWrites > 0 || unconfirmedCloudChanges; }
export async function pushDataToCloud(options = {}) {
  const sequence = ++cloudWriteSequence;
  pendingCloudWrites++;
  unconfirmedCloudChanges = true;
  document.dispatchEvent(new Event('sync-state-changed'));
  try {
    const ok = await _saveToGAS(options);
    if (ok && pendingCloudWrites === 1 && sequence === cloudWriteSequence) unconfirmedCloudChanges = false;
    return ok;
  } finally { pendingCloudWrites--; document.dispatchEvent(new Event('sync-state-changed')); }
}

// Guarda localmente y envia a la nube
export async function saveAndSync(options = {}) {
  // GUARD adicional (defensa en profundidad): incluso saveLocal se bloquea
  // si D es FALLBACK y ya hay un db_data poblado en localStorage.
  if (isFallbackState()) {
    console.warn('[cloud] saveAndSync abortado: D vacío. No se toca ni local ni cloud.');
    return false;
  }
  saveLocal();
  return await pushDataToCloud(options);
}
