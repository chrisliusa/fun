/* Shared helpers: money, dates, hashing, HTML escaping. Works in the browser and in Node. */
(function (root) {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function money(cents, opts) {
    if (cents === null || cents === undefined || Number.isNaN(cents)) return '—';
    const o = opts || {};
    const neg = cents < 0;
    const abs = Math.abs(Math.round(cents));
    const dollars = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const c = String(abs % 100).padStart(2, '0');
    const body = '$' + dollars + (o.noCents ? '' : '.' + c);
    if (neg) return o.parens ? '(' + body + ')' : '\u2212' + body;
    return (o.sign && cents > 0 ? '+' : '') + body;
  }

  // Ambrook-style compact totals: $1.78k, $164.60k, $1.07M
  function moneyShort(cents) {
    if (cents === null || cents === undefined) return '—';
    const neg = cents < 0;
    const v = Math.abs(cents) / 100;
    let s;
    if (v >= 1e6) s = '$' + (v / 1e6).toFixed(2) + 'M';
    else if (v >= 1e3) s = '$' + (v / 1e3).toFixed(2) + 'k';
    else s = '$' + v.toFixed(2);
    return (neg ? '\u2212' : '') + s;
  }

  function parseMoney(text) {
    if (text === null || text === undefined) return null;
    const t = String(text).trim().replace(/\u2212/g, '-').replace(/[$,\s]/g, '');
    if (!t) return null;
    const neg = /^\(.*\)$/.test(t) || t.startsWith('-');
    const n = Number(t.replace(/[()\-]/g, ''));
    if (!Number.isFinite(n)) return null;
    return (neg ? -1 : 1) * Math.round(n * 100);
  }

  // ---- ISO dates (YYYY-MM-DD), all arithmetic in UTC days
  function toMs(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }
  function fromMs(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }
  function addDays(iso, n) {
    return fromMs(toMs(iso) + n * 86400000);
  }
  function daysBetween(a, b) {
    return Math.round((toMs(b) - toMs(a)) / 86400000);
  }
  function cmp(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
  }
  function fmtDate(iso, style) {
    if (!iso) return 'no date';
    const [y, m, d] = iso.split('-').map(Number);
    if (style === 'long') return MONTHS_LONG[m - 1] + ' ' + d + ', ' + y;
    if (style === 'short') return MONTHS[m - 1] + ' ' + d;
    if (style === 'numeric') return m + '/' + d + '/' + y;
    return MONTHS[m - 1] + ' ' + d + ', ' + y;
  }

  // FNV-1a over a stable JSON string: short, deterministic ids for proposal versions and apply keys.
  function stableStringify(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
  }
  function hash(value) {
    const s = typeof value === 'string' ? value : stableStringify(value);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many || one + 's');
  }

  function last4(s) {
    const digits = String(s || '').replace(/\D/g, '');
    return digits.slice(-4);
  }

  function clone(v) {
    return v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  }

  const U = { money, moneyShort, parseMoney, toMs, fromMs, addDays, daysBetween, cmp, fmtDate, hash, stableStringify, esc, plural, last4, clone };
  root.U = U;
  if (typeof module !== 'undefined') module.exports = U;
})(typeof window !== 'undefined' ? window : globalThis);
