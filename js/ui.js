// أدوات العرض المشتركة بين صفحات الموقع
import { STATUS, GRADES } from './config.js';
import { fmtN } from './quran.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const D = (iso) => new Date(iso + 'T12:00:00Z');
const tz = { timeZone: 'UTC' };
export const fmtDate = (iso, o = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  iso ? new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-arab', { ...o, ...tz }).format(D(iso)) : '';
export const fmtDateFull = (iso) => fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const fmtShort = (iso) => fmtDate(iso, { day: 'numeric', month: 'short' });
export const fmtHijri = (iso) =>
  iso ? new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-arab', { day: 'numeric', month: 'long', year: 'numeric', ...tz }).format(D(iso)) : '';
export const pct = (x) => fmtN(Math.round((x || 0) * 100)) + '٪';

export function pill(status, extra = '') {
  const s = STATUS[status] || STATUS.nogoal;
  return `<span class="pill ${s.cls}"><span aria-hidden="true">${s.icon}</span>${s.label}${extra}</span>`;
}

export function track(e, lg = false) {
  if (!e || e.status === 'nogoal') return `<div class="track${lg ? ' lg' : ''}" aria-hidden="true"></div>`;
  const fillCls = e.status === 'done' ? 'c-ahead' : `c-${e.status}`;
  const a = Math.max(0, Math.min(100, e.A * 100)), d = Math.max(0, Math.min(100, e.E * 100));
  return `<div class="track${lg ? ' lg' : ''}" role="img" aria-label="المنجز ${pct(e.A)} والمطلوب حتى اليوم ${pct(e.E)}">
    <div class="fill ${fillCls}" style="width:${a}%"></div>
    <div class="due" style="inset-inline-start:${d}%" data-l="المطلوب اليوم ${pct(e.E)}"></div></div>`;
}

export const gradeVar = (g) => `--gc: var(--g${g})`;
export const gradeName = (g) => GRADES[g]?.name || '';

export function toast(msg, ms = 2600) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}

export function themeToggle() {
  const root = document.documentElement;
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('qc.theme', next); } catch {}
}

// العدد والمعدود: «يوم واحد، يومان، ٣ أيام، ١١ يومًا»
export function countLabel(n, [one, two, few, many]) {
  n = Math.round(n);
  if (n === 0) return `لا ${few}`;
  if (n === 1) return `${one} واحد`;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${fmtN(n)} ${few}`;
  return `${fmtN(n)} ${many}`;
}
export const DAYS = ['يوم', 'يومان', 'أيام', 'يومًا'];
export const STUDENTS = ['طالب', 'طالبان', 'طلاب', 'طالبًا'];
export const PAGES = ['وجه', 'وجهان', 'أوجه', 'وجهًا'];
