import { icon, tgPlay } from './tg-icons.js';
import { api, store, onLive } from './api.js';
import { loadQuran, describeRange, fmtN, fmt1 } from './quran.js';
import { GRADES, STATUS, DEFAULT_THRESHOLDS } from './config.js';
import { goalLoad, exceptionOf, reviewPages, REVIEW_MIN, hasLimits } from './bands.js';
import { buildContext, evaluate, tally, todayISO, recPoints, addDays, goalWindow } from './metrics.js';
import { esc, $, $$, fmtDate, fmtDateFull, fmtShort, fmtHijri, pct, pill, track, gradeVar, toast, themeToggle, countLabel, DAYS, STUDENTS, PAGES } from './ui.js';

const HEADS = { 1: 'أ. أحمد العمري', 2: 'أ. خالد الكديوي وأ. عمر الجلاد', 3: 'أ. مروان بانافع', 4: 'أ. محمد سندابي' };
const S = { code: store.get(), me: null, data: null, Q: null, ctx: null, ev: new Map(), since: null, live: false, seen: new Set(), fresh: new Set() };
const app = $('#app');

// ======================= التحميل والبثّ =======================
async function boot() {
  S.Q = await loadQuran();
  if (!S.code) return gate();
  try {
    S.me = await api.whoami(S.code);
    if (!S.me || !['admin', 'viewer', 'supervisor'].includes(S.me.role)) {
      if (S.me?.role === 'teacher') { location.href = 'goals.html'; return; }
      store.clear(); return gate('الرمز غير صحيح أو أُلغي.');
    }
  } catch (e) { return gate('تعذّر الاتصال بقاعدة البيانات. تحقّق من الشبكة ثم أعد المحاولة.'); }
  shell();
  await refresh(true);
  onLive(() => refresh(false), (st) => { S.live = st === 'SUBSCRIBED'; liveBadge(); });
  setInterval(() => refresh(false), 90_000);           // احتياطٌ لو انقطع البثّ
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(false); });
  addEventListener('hashchange', route);
}

let busy = false, again = false;
async function refresh(full) {
  if (busy) { again = true; return; }
  busy = true;
  try {
    const snap = await api.snapshot(S.code, full ? null : S.since);
    if (full || !S.data) {
      S.data = snap;
      snap.records.forEach((r) => S.seen.add(r.id));
    } else {
      const byId = new Map(S.data.records.map((r) => [r.id, r]));
      S.fresh = new Set();
      for (const r of snap.records) { if (!S.seen.has(r.id)) { S.fresh.add(r.id); S.seen.add(r.id); } byId.set(r.id, r); }
      S.data = { ...snap, records: [...byId.values()] };
    }
    S.since = snap.server_time;
    S.ctx = buildContext({ Q: S.Q, ...S.data, today: todayISO() });
    S.ev = new Map(S.data.students.filter((s) => s.active).map((s) => [s.id, evaluate(S.ctx, s)]));
    route();
    if (!full && S.fresh.size) toast(`وصل ${countLabel(S.fresh.size, ['تسجيل', 'تسجيلان', 'تسجيلات', 'تسجيلًا'])} جديد`);
  } catch (e) {
    if (e.unauthorized) { store.clear(); return gate('انتهت صلاحية الرمز.'); }
    console.warn(e);
  } finally { busy = false; if (again) { again = false; refresh(false); } }
}

// ======================= الدخول =======================
function gate(msg = '') {
  app.innerHTML = `<div class="gate"><form class="card" id="gf">
    <img src="assets/riyadah-mark.svg" alt="شعار فريق ريادة" class="only-light">
    <h1>لوحة اللجنة القرآنية</h1>
    <p class="muted" style="margin:0 0 18px">المرحلة الابتدائية الأولية — اكتب رمز الدخول الذي وصلك.</p>
    <div class="field"><label for="code">رمز الدخول</label>
      <input id="code" class="input code-input" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required minlength="6"></div>
    <p class="err" id="gerr">${esc(msg)}</p>
    <button class="btn" style="width:100%">ادخل</button></form></div>`;
  const img = $('.gate img'); if (document.documentElement.dataset.theme === 'dark') img.src = 'assets/riyadah-mark-dark.svg';
  $('#code').focus();
  $('#gf').onsubmit = async (ev) => {
    ev.preventDefault();
    const code = $('#code').value.trim().toUpperCase();
    $('#gerr').textContent = 'جارٍ التحقّق…';
    try {
      const me = await api.whoami(code);
      if (!me) { $('#gerr').textContent = 'الرمز غير صحيح.'; return; }
      store.set(code); S.code = code;
      if (me.role === 'teacher') { location.href = 'goals.html'; return; }
      boot();
    } catch { $('#gerr').textContent = 'تعذّر الاتصال. أعد المحاولة.'; }
  };
}

// ======================= الإطار =======================
function shell() {
  const admin = S.me.role === 'admin';
  app.innerHTML = `<header class="top"><div class="top-in">
    <a class="brand" href="#/" aria-label="الرئيسية"><img id="logo" src="assets/riyadah-mark.svg" alt=""><span><b>اللجنة القرآنية</b><small>فريق ريادة التطوعي</small></span></a>
    <nav class="nav" aria-label="الأقسام">
      <a href="#/">الرئيسية</a>${[1, 2, 3, 4].map((g) => `<a href="#/grade/${g}">${GRADES[g].name}</a>`).join('')}
      <a href="#/alerts">التنبيهات</a><a href="#/reports">التقارير</a>${admin ? '<a href="#/settings">الإعدادات</a>' : ''}${S.me.role === 'supervisor' && S.me.grade ? `<a href="ahdaf/?h=${S.me.grade}">أهداف حلقتي</a>` : ''}
    </nav>
    <div class="tools"><span class="live" id="live"><i></i><span>متصل</span></span>
      <button class="icon-btn" id="theme" title="الوضع الداكن والفاتح" aria-label="بدّل الوضع الداكن والفاتح">${icon('theme', { size: 18, sw: 2 })}</button>
      <button class="icon-btn" id="out" title="خروج" aria-label="خروج">${icon('out', { size: 18, sw: 2 })}</button></div>
  </div></header><main id="view"><div class="skel" style="height:240px"></div></main>`;
  $('#theme').onclick = () => { themeToggle(); logo(); tgPlay($('#theme svg'), 'switch'); };
  $('#out').onclick = () => { store.clear(); location.hash = ''; location.reload(); };
  logo(); liveBadge();
}
const logo = () => { const l = $('#logo'); if (l) l.src = document.documentElement.dataset.theme === 'dark' ? 'assets/riyadah-mark-dark.svg' : 'assets/riyadah-mark.svg'; };
function liveBadge() {
  const el = $('#live'); if (!el) return;
  el.classList.toggle('on', S.live);
  el.lastElementChild.textContent = S.live ? 'مباشر' : 'يتحدّث دوريًّا';
  $$('.live-mini').forEach((m) => { m.classList.toggle('on', S.live); m.lastChild.textContent = S.live ? 'تتحدّث مباشرة' : 'تتحدّث دوريًّا'; });
}

function route() {
  if (!S.data) return;
  const h = location.hash.replace(/^#\/?/, '');
  const [p, a] = h.split('?')[0].split('/');
  $$('.nav a').forEach((x) => x.removeAttribute('aria-current'));
  const cur = $$('.nav a').find((x) => x.getAttribute('href') === '#/' + (p ? `${p}${a && p === 'grade' ? '/' + a : ''}` : ''));
  if (cur) cur.setAttribute('aria-current', 'page');
  const view = $('#view');
  const keepScroll = view.dataset.route === h;
  const y = scrollY;
  view.dataset.route = h;
  if (p === 'grade' && GRADES[a]) view.innerHTML = gradePage(+a);
  else if (p === 'student') view.innerHTML = studentPage(+a);
  else if (p === 'alerts') view.innerHTML = alertsPage();
  else if (p === 'reports') { view.innerHTML = reportsPage(); wireReports(); }
  else if (p === 'settings' && S.me.role === 'admin') { view.innerHTML = settingsPage(); wireSettings(); }
  else view.innerHTML = homePage();
  wireCommon();
  animateIn(view, !keepScroll);
  if (keepScroll) scrollTo(0, y); else scrollTo(0, 0);
}

const evals = (g) => [...S.ev.values()].filter((e) => !g || e.student.grade === g);
const studentsOf = (g) => S.data.students.filter((s) => s.active && s.grade === g);
const today = () => S.ctx.today;

function goalText(e) {
  const g = e.goal; if (!g) return 'لم يُحدَّد له هدف بعد';
  const Q = S.Q;
  const dur = `${countLabel(g.weeks, ['أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعًا'])}`;
  let what = '';
  if (g.goal_type === 'range') what = `حفظ ${describeRange(Q, g.from_s, g.from_a, g.to_s, g.to_a)}`;
  else if (g.goal_type === 'juz') what = `اختبار ${g.juz_list.length === 1 ? 'الجزء ' + fmtN(g.juz_list[0]) : 'الأجزاء ' + g.juz_list.map(fmtN).join('، ')}`;
  else if (g.goal_type === 'pages') what = `إتمام ${countLabel(g.pages, PAGES)}`;
  else if (g.goal_type === 'qaida') what = `القاعدة النورانية من ص${fmtN(g.qaida_from)} إلى ص${fmtN(g.qaida_to)}`;
  return `${g.title ? esc(g.title) + ' — ' : ''}${what} في ${dur}`;
}

function unitsText(e, n) {
  if (e.target?.kind === 'qaida') return countLabel(n, ['صفحة', 'صفحتان', 'صفحات', 'صفحةً']);
  return `${fmt1(n / S.Q.wpp)} وجه`;
}

// ======================= الرئيسية =======================
function homePage() {
  const all = evals();
  const t = tally(all);
  const todayRecs = S.data.records.filter((r) => r.rec_date === today());
  const todayN = new Set(todayRecs.map((r) => r.student_id)).size;
  const cards = [1, 2, 3, 4].map((g) => {
    const es = evals(g), tt = tally(es);
    const rec = new Set(todayRecs.filter((r) => r.grade === g).map((r) => r.student_id)).size;
    return `<a class="card grade-card rise" href="#/grade/${g}" style="${gradeVar(g)}">
      <div class="gc-top"><div><h3>حلقة ${GRADES[g].name}</h3><span class="sub">${HEADS[g]}</span></div>${donut(tt, es.length)}</div>
      <div class="gc-today">${rec ? `<b class="num" data-count="${rec}">${fmtN(rec)}</b><span>من ${fmtN(es.length)} سُجّلوا اليوم</span>` : `<span class="muted">لم يُسجَّل اليوم بعد</span>`}</div>
      <ul class="gc-legend">
        <li><i class="c-ahead"></i>متقدّم<b class="num">${fz(tt.ahead)}</b></li>
        <li><i class="c-ontrack"></i>مستمرّ<b class="num">${fz(tt.ontrack)}</b></li>
        <li><i class="c-behind"></i>متأخّر<b class="num">${fz(tt.behind)}</b></li>
        <li><i class="c-nogoal"></i>بلا هدف<b class="num">${fz(tt.nogoal + tt.start)}</b></li>
      </ul></a>`;
  }).join('');
  const alerts = alertList().slice(0, 7);
  const kpi = (n, l, cls = '') => `<div class="hk ${cls}"><b class="num" data-count="${n}">${fz(n)}</b><span>${l}</span></div>`;
  return `<section class="home-hero rise">
      <div class="hh-text"><p class="hh-date">${fmtDateFull(today())} — ${fmtHijri(today())}</p>
        <h1>لوحة اللجنة القرآنية</h1>
        <p class="hh-sub">المرحلة الابتدائية الأولية، أربع حلقات من الأول إلى الرابع.</p></div>
      <div class="hh-kpis">${kpi(all.length, 'طالبًا')}${kpi(todayN, 'سُجّلوا اليوم')}${kpi(t.ahead, 'متقدّمون', 'k-ahead')}${kpi(t.behind, 'متأخّرون', 'k-behind')}</div>
      <img class="hh-mark" src="assets/riyadah-mark-dark.svg" alt="" aria-hidden="true">
    </section>
    <section class="grid g4" aria-label="الحلقات" style="margin-top:18px">${cards}</section>
    <div class="split" style="margin-top:16px">
      <section class="card rise"><div class="sec-head"><h2>يحتاجون متابعة</h2><a href="#/alerts">كل التنبيهات</a></div>
        ${alerts.length ? alerts.map(alertRow).join('') : emptyState('check', 'لا تنبيهات الآن', 'الطلاب الذين لهم أهداف يسيرون على قدر المطلوب.')}</section>
      <section class="card rise"><div class="sec-head"><h2>آخر التسجيلات</h2><span class="live-mini ${S.live ? 'on' : ''}"><i></i>${S.live ? 'تتحدّث مباشرة' : 'تتحدّث دوريًّا'}</span></div>${feed(S.data.records)}</section>
    </div>`;
}

// حلقة توزيع الحالات: كل قوسٍ بقدر عدده، والرقم في الوسط = من لهم هدف
// الصفر في الأرقام المشرقية نقطةٌ تُلتبس بالعلامة في الأحجام الصغيرة، فيُكتب «—»
const fz = (n) => (n ? fmtN(n) : '—');

function donut(tt, n) {
  const R = 26, C = 2 * Math.PI * R, parts = [['ahead', 'var(--ahead)'], ['ontrack', 'var(--ontrack)'], ['behind', 'var(--behind)'], ['start', 'var(--start)']];
  let off = 0; const goals = n - tt.nogoal;
  const arcs = parts.map(([k, col]) => { const v = tt[k] / (n || 1) * C; const s = v > 0 ? `<circle r="${R}" cx="32" cy="32" fill="none" stroke="${col}" stroke-width="7" stroke-dasharray="${Math.max(0, v - 2)} ${C}" stroke-dashoffset="${-off}"/>` : ''; off += v; return s; }).join('');
  return `<svg class="donut" viewBox="0 0 64 64" role="img" aria-label="${fmtN(goals)} من ${fmtN(n)} لهم أهداف"><circle r="${R}" cx="32" cy="32" fill="none" stroke="var(--surface-2)" stroke-width="7"/><g transform="rotate(-90 32 32)">${arcs}</g>
    <text x="32" y="30" text-anchor="middle" class="d-n">${fz(goals)}</text><text x="32" y="43" text-anchor="middle" class="d-l">بهدف</text></svg>`;
}

function emptyState(ic, title, body) {
  return `<div class="empty">${icon(ic, { sw: 1.6, cls: 'e-ic' })}<b>${title}</b>${body}</div>`;
}

function feed(records, n = 12) {
  const list = [...records].sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || '') || b.id - a.id).slice(0, n);
  if (!list.length) return emptyState('inbox', 'لم يصل تسجيلٌ بعد', 'تظهر هنا تسجيلات المعلّمين لحظة إرسالها من موقع الحلقة.');
  return `<ul class="feed">${list.map((r) => `<li class="${S.fresh.has(r.id) ? 'new' : ''}" style="${gradeVar(r.grade)}"><span class="av" aria-hidden="true">${esc(r.student_name.trim()[0] || '')}</span>
    <a href="#/student/${r.student_id}"><b>${esc(r.student_name)}</b></a><span class="score">${fmtN(recPoints(r))} نقطة</span>
    <span class="meta">${GRADES[r.grade].name}، ${fmtShort(r.rec_date)}${r.hifz_from_s ? '، حفظ ' + esc(describeRange(S.Q, r.hifz_from_s, r.hifz_from_a, r.hifz_to_s, r.hifz_to_a)) + ` (${scoreTxt(r.hifz_score)})` : r.hifz_score === 0 ? '، لم يسمّع الحفظ' : ''}</span></li>`).join('')}</ul>`;
}
const scoreTxt = (s) => (s == null ? '—' : s === 0 ? 'لم يسمّع' : fmtN(s));

// ======================= صفحة الحلقة =======================
function gradePage(g) {
  const es = evals(g);
  const t = tally(es);
  const order = { behind: 0, start: 2, ontrack: 3, ahead: 4, done: 5, nogoal: 1 };
  es.sort((a, b) => order[a.status] - order[b.status] || (a.gap ?? 0) - (b.gap ?? 0) || a.student.name.localeCompare(b.student.name, 'ar'));
  const chips = [['all', 'الكل', es.length], ['behind', 'متأخّر', t.behind], ['ontrack', 'مستمرّ', t.ontrack], ['ahead', 'متقدّم', t.ahead], ['nogoal', 'بلا هدف', t.nogoal]]
    .map(([k, l, n], i) => `<button class="chip" data-f="${k}" aria-pressed="${i === 0}">${l} <span class="num">${fmtN(n)}</span></button>`).join('');
  return `<div class="page-head" style="${gradeVar(g)}"><div><h1><span class="dot" style="width:14px;height:14px;margin-inline-end:8px"></span>حلقة ${GRADES[g].name}</h1>
      <p>${HEADS[g]} — ${countLabel(es.length, STUDENTS)}</p></div>
      <a class="btn ghost" href="#/reports?scope=grade&g=${g}">تقرير الحلقة</a></div>
    <section class="card"><div class="filters">${chips}<input class="search" type="search" placeholder="ابحث باسم الطالب" aria-label="ابحث باسم الطالب"></div>
      <div class="rows" id="rows"><div class="row row-head"><span>الطالب</span><span class="tr">مسار الهدف (العلامة القائمة = المطلوب حتى اليوم)</span><span style="text-align:center">المنجز</span><span>الحالة</span></div>
      ${es.map(rowHtml).join('')}</div></section>`;
}
function rowHtml(e) {
  const st = e.status === 'done' ? 'ahead' : e.status;
  return `<a class="row" href="#/student/${e.student.id}" data-st="${st}" data-name="${esc(e.student.name)}">
    <span class="nm">${esc(e.student.name)}<small>${e.goal ? goalText(e) : 'بلا هدف'}</small></span>
    <span class="tr">${track(e)}</span>
    <span class="pct num">${e.goal && e.target ? pct(e.A) : '—'}</span>
    <span>${pill(e.status)}${e.review?.warn ? ' <span class="badge-warn" title="متوسط مراجعته دون الدرجة المقبولة">مراجعة ضعيفة</span>' : ''}</span></a>`;
}

// ======================= صفحة الطالب =======================
function studentPage(id) {
  const e = S.ev.get(id);
  if (!e) return `<div class="empty"><b>لم أجد هذا الطالب</b><a href="#/">العودة إلى الرئيسية</a></div>`;
  const s = e.student, g = s.grade;
  const recs = [...e.recs].reverse();
  const k = (v, l) => `<div class="kpi"><b class="num">${v}</b><span>${l}</span></div>`;
  let kpis = '';
  if (e.target) {
    const paceTxt = e.target.kind === 'qaida' ? `${fmt1(e.pace)} صفحة` : `${fmt1(e.pace / S.Q.wpp * 15)} سطر`;
    const reqTxt = !isFinite(e.required) ? '—' : e.target.kind === 'qaida' ? `${fmt1(e.required)} صفحة` : `${fmt1(e.required / S.Q.wpp * 15)} سطر`;
    kpis = `<div class="kpis" style="margin-top:22px">
      ${k(unitsText(e, e.done), `أنجز من ${unitsText(e, e.target.units)}`)}
      ${k(pct(e.E), 'المطلوب حتى اليوم')}
      ${k(fmtN(e.remaining), 'يومًا دراسيًّا باقية')}
      ${k(reqTxt, `يلزمه يوميًّا — وإيقاعه ${paceTxt}`)}</div>`;
  }
  const rv = e.review;
  return `<div style="${gradeVar(g)}">
    <p style="margin:0 0 10px"><a href="#/grade/${g}">→ حلقة ${GRADES[g].name}</a></p>
    <section class="card">
      <div class="hero-student"><div class="avatar" aria-hidden="true">${esc(s.name.trim()[0] || '؟')}</div>
        <div><h1 style="margin:0;font:900 30px/1.2 var(--display)">${esc(s.name)}</h1>
          <div class="muted">الصف ${GRADES[g].full.replace('الصف ', '')}، ${HEADS[g]}</div>
          <div style="margin-top:6px">${goalText(e)}${e.goal ? ` <span class="muted">(${fmtShort(e.start)} – ${fmtShort(e.end)})</span>` : ''}</div>
          ${(() => { const po = planOut(e), rs = reviewShort(e); return (po ? `<div class="plan-warn">${po.exc ? 'خطةٌ مستثناة من الحدّ' : 'خطةٌ خارج الحدّ المعتمد'}: ${esc(po.txt)}</div>` : '') + (rs ? `<div class="plan-warn">يراجع نحو ${fmt1(rs.avg)} وجه في الجلسة، والحدّ وجهان على الأقل</div>` : ''); })()}</div>
        <div style="display:grid;gap:8px;justify-items:end">${pill(e.status)}<span class="muted" style="font-size:14px">${esc(e.reason || '')}</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:end">
            <a class="btn sm" href="report.html?scope=student&id=${s.id}&period=week&d=${today()}&aud=parent" target="_blank" rel="noopener">تقرير ولي الأمر</a>
            ${S.me.role === 'admin' || (S.me.role === 'supervisor' && S.me.grade === g) ? `<a class="btn sm ghost" href="goals.html?student=${s.id}">${e.goal ? 'عدّل الهدف' : 'ضع هدفًا'}</a>` : ''}</div></div></div>
      ${e.goal && e.target ? `<div style="margin-top:42px">${track(e, true)}</div>${kpis}` : ''}
    </section>
    ${e.goal && e.target ? `<section class="card" style="margin-top:16px"><h2>المنجز والمطلوب يومًا بيوم</h2>${progressChart(e)}
      <div class="legend" style="margin-top:8px"><span><i style="background:var(--primary)"></i>ما أنجزه</span><span><i style="background:var(--ink-3)"></i>المطلوب على الخطة</span></div></section>` : ''}
    <div class="grid g3" style="margin-top:16px">
      <div class="card"><h2>المراجعة</h2><p style="margin:0">${rv.avg == null ? 'لا مراجعة مسجّلة بعد.' : `متوسط درجته <b class="num">${fmt1(rv.avg)}</b> من ٣٠ في آخر ${countLabel(rv.n, ['تسميع', 'تسميعين', 'تسميعات', 'تسميعًا'])}.`}</p>
        ${rv.warn ? '<p class="badge-warn" style="margin-top:10px">المراجعة دون الدرجة المقبولة؛ تحتاج عناية</p>' : ''}</div>
      <div class="card"><h2>سماع الشيخ</h2><p style="margin:0"><b class="num">${fmtN(e.recs.filter((r) => r.listened).length)}</b> من ${countLabel(e.recs.length, ['يوم', 'يومين', 'أيام', 'يومًا'])} مسجّلة.</p></div>
      <div class="card"><h2>النقاط</h2><p style="margin:0">مجموعه <b class="num">${fmtN(e.recs.reduce((t, r) => t + recPoints(r), 0))}</b> نقطة، ومتوسطه في اليوم <b class="num">${e.recs.length ? fmt1(e.recs.reduce((t, r) => t + recPoints(r), 0) / e.recs.length) : '—'}</b>.</p></div>
    </div>
    <section class="card" style="margin-top:16px"><h2>سجلّ التسميع</h2>
      ${recs.length ? `<div class="table-wrap"><table class="log"><thead><tr><th>اليوم</th><th>الحفظ</th><th>الدرجة</th><th>المراجعة</th><th>الدرجة</th><th>سماع الشيخ</th><th>الحقيبة</th><th>النقاط</th></tr></thead><tbody>
      ${recs.map((r) => `<tr><td>${fmtDate(r.rec_date, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
        <td>${r.hifz_from_s ? esc(describeRange(S.Q, r.hifz_from_s, r.hifz_from_a, r.hifz_to_s, r.hifz_to_a)) : r.qaida_from_page ? `القاعدة ص${fmtN(r.qaida_from_page)}–${fmtN(r.qaida_to_page || r.qaida_from_page)}` : r.hifz_none ? '<span class="muted">لا يوجد</span>' : '—'}</td>
        <td class="num">${scoreTxt(r.hifz_score ?? r.qaida_score)}</td>
        <td>${r.mur_from_s ? esc(describeRange(S.Q, r.mur_from_s, r.mur_from_a, r.mur_to_s, r.mur_to_a)) : '—'}</td><td class="num">${scoreTxt(r.mur_score)}</td>
        <td>${r.listened ? 'نعم' : r.listened === false ? 'لا' : '—'}</td><td>${r.bag ? 'نعم' : r.bag === false ? 'لا' : '—'}</td><td class="num">${fmtN(recPoints(r))}</td></tr>`).join('')}
      </tbody></table></div>` : `<div class="empty"><b>لا تسجيلات بعد</b>ستظهر هنا حين يسجّل له معلّمه في موقع الحلقة.</div>`}
    </section></div>`;
}

// خطّان: التراكم الفعلي، والمطلوب الخطّي على أيام الدراسة (المحور الأفقي = أيام الدراسة)
function progressChart(e) {
  const days = [...e.past];
  const W = 760, H = 220, P = { l: 16, r: 44, t: 14, b: 28 };
  const total = Math.max(e.total, 1), n = total;
  const x = (i) => W - P.r - (i / n) * (W - P.l - P.r);      // من اليمين إلى اليسار
  const y = (v) => H - P.b - v * (H - P.t - P.b);
  let acc = 0;
  const pts = [[x(0), y(0)]];
  days.forEach((d, i) => { acc += e.gainByDay.get(d) || 0; pts.push([x(i + 1), y(Math.min(1, acc / e.target.units))]); });
  const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const grid = [0, .25, .5, .75, 1].map((v) => `<line class="grid-l" x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${W - P.r + 6}" y="${y(v) + 4}">${pct(v)}</text>`).join('');
  const last = pts[pts.length - 1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="المنجز ${pct(e.A)} والمطلوب ${pct(e.E)} بعد ${fmtN(e.elapsed)} يومًا دراسيًّا">
    ${grid}<line x1="${x(0)}" y1="${y(0)}" x2="${x(n)}" y2="${y(1)}" stroke="var(--ink-3)" stroke-width="2" stroke-dasharray="5 6"/>
    <path d="${path}" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${last[0]}" cy="${last[1]}" r="5" fill="var(--primary)" stroke="var(--surface)" stroke-width="2"/>
    <text x="${x(0)}" y="${H - 8}" text-anchor="start">${fmtShort(e.start)}</text><text x="${x(n)}" y="${H - 8}" text-anchor="end">${fmtShort(e.end)}</text></svg>`;
}

// ======================= التنبيهات =======================
// خطةٌ خارج الحدود المعتمدة، ومراجعةٌ دون وجهين
function planOut(e) {
  const L = e.goal && goalLoad(e.goal, e.student.grade, S.Q);
  if (!L || L.verdict === 'ok') return null;
  const exc = exceptionOf(e.goal);
  const txt = L.kind === 'review' ? `خطة مراجعته ${fmt1(L.per)} وجه في الجلسة، والحدّ وجهان على الأقل`
    : `خطته ${fmt1(L.per)} سطرًا في الجلسة، والحدّ ${fmtN(L.band[0])}–${fmtN(L.band[1])}`;
  return { L, exc, txt: exc ? `${txt} (استثناء: ${exc})` : txt };
}
function reviewShort(e) {
  if (!hasLimits(e.student.grade)) return null;
  const r = reviewPages(e.recs, S.Q);
  return r && r.n >= 3 && r.avg < REVIEW_MIN ? r : null;
}
function alertList() {
  const out = [];
  for (const e of S.ev.values()) {
    const po = planOut(e);
    if (e.status === 'behind') out.push({ e, w: 0 + (e.gap ?? -100) / 100, why: e.reason + (e.risk && !e.reason.includes('إيقاع') ? '، وإيقاعه لا يكفي للحاق' : '') + (po ? `؛ ${po.txt}، فأعِدها إلى الحدّ` : '') });
    else if (e.review?.warn) out.push({ e, w: 1, why: `متوسط مراجعته ${fmt1(e.review.avg)} من ٣٠` });
  }
  return out.sort((a, b) => a.w - b.w);
}
function alertRow({ e, why }) {
  return `<a class="alert-item" href="#/student/${e.student.id}" style="${gradeVar(e.student.grade)}"><span class="dot"></span>
    <span><b>${esc(e.student.name)}</b> <span class="muted">· ${GRADES[e.student.grade].name}</span><div class="why">${esc(why)}</div></span>${pill(e.status)}</a>`;
}
function alertsPage() {
  const behind = [...S.ev.values()].filter((e) => e.status === 'behind').sort((a, b) => (a.gap ?? -999) - (b.gap ?? -999));
  const review = [...S.ev.values()].filter((e) => e.review?.warn);
  const short = [...S.ev.values()].map((e) => [e, reviewShort(e)]).filter(([, r]) => r);
  const outPlans = [...S.ev.values()].map((e) => [e, planOut(e)]).filter(([, p]) => p).sort((a, b) => (a[0].status === 'behind' ? -1 : 0) - (b[0].status === 'behind' ? -1 : 0));
  const nogoal = [1, 2, 3, 4].map((g) => [g, evals(g).filter((e) => e.status === 'nogoal').length]).filter(([, n]) => n);
  // غياب: لم يُسجَّل له في آخر ثلاثة أيام انعقدت فيها حلقته
  const absent = [...S.ev.values()].filter((e) => {
    const held = [...(S.ctx.gradeDays[e.student.grade] || [])].sort().slice(-3);
    if (held.length < 3) return false;
    const mine = new Set(e.recs.map((r) => r.rec_date));
    return held.every((d) => !mine.has(d));
  });
  const block = (title, list, render, empty) => `<section class="card"><h2>${title} <span class="muted num" style="font:500 15px var(--font)">${fz(list.length)}</span></h2>
    ${list.length ? list.map(render).join('') : `<p class="muted" style="margin:0">${empty}</p>`}</section>`;
  return `<div class="page-head"><div><h1>التنبيهات</h1><p>تُحسب لحظةَ وصول كل تسجيل، على المعايير المعتمدة في الإعدادات.</p></div></div>
    <div class="grid g2">
      ${block('متأخّرون عن أهدافهم', behind, (e) => { const po = planOut(e); return alertRow({ e, why: e.reason + (po ? `؛ ${po.txt}، فأعِدها إلى الحدّ` : '') }); }, 'لا متأخّرين الآن.')}
      ${block('خططٌ خارج الحدود المعتمدة', outPlans, ([e, p]) => alertRow({ e, why: p.txt }), 'كل الخطط ضمن الحدود.')}
      ${block('مراجعةٌ دون وجهين', short, ([e, r]) => alertRow({ e, why: `يراجع نحو ${fmt1(r.avg)} وجه في الجلسة (متوسط آخر ${fmtN(r.n)} تسجيلات)، والحدّ وجهان على الأقل` }), 'المراجعة في حدّها عند الجميع.')}
      ${block('ضعفٌ في المراجعة', review, (e) => alertRow({ e, why: `متوسط مراجعته ${fmt1(e.review.avg)} من ٣٠` }), 'المراجعة على ما يُرام.')}
      ${block('غابوا عن آخر ثلاثة أيام', absent, (e) => alertRow({ e, why: 'لم يُسجَّل له شيء في آخر ثلاثة أيام انعقدت فيها حلقته' }), 'لا غياب متصل.')}
      <section class="card"><h2>طلاب بلا هدف</h2>${nogoal.length ? nogoal.map(([g, n]) => `<p style="margin:0 0 6px"><a href="#/grade/${g}">حلقة ${GRADES[g].name}</a>: ${countLabel(n, STUDENTS)} — يضع أهدافهم ${HEADS[g]} من <a href="goals.html">نموذج الأهداف</a>.</p>`).join('') : '<p class="muted" style="margin:0">لكل طالبٍ هدف.</p>'}</section>
    </div>`;
}

// ======================= التقارير =======================
function reportsPage() {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const opts = (g) => studentsOf(g).map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  return `<div class="page-head"><div><h1>التقارير</h1><p>اختر النطاق والمدة، فيُفتح التقرير مصمّمًا في صفحةٍ مستقلة، تحفظه PDF أو تطبعه.</p></div></div>
  <form class="card" id="rf" style="display:grid;gap:18px;max-width:820px">
    <div class="field"><label>لمن التقرير؟</label><div class="seg" data-name="aud">
      <button type="button" data-v="admin" aria-pressed="true">الإدارة</button><button type="button" data-v="parent" aria-pressed="false">وليّ الأمر</button></div></div>
    <div class="field"><label>النطاق</label><div class="seg" data-name="scope">
      <button type="button" data-v="all" aria-pressed="${q.get('scope') !== 'grade'}">اللجنة كاملة</button>
      <button type="button" data-v="grade" aria-pressed="${q.get('scope') === 'grade'}">حلقة</button>
      <button type="button" data-v="student" aria-pressed="false">طالب</button></div></div>
    <div class="grid g2" id="scopeFields">
      <div class="field" data-for="grade student"><label for="rg">الحلقة</label><select id="rg" class="input">${[1, 2, 3, 4].map((g) => `<option value="${g}" ${q.get('g') == g ? 'selected' : ''}>حلقة ${GRADES[g].name}</option>`).join('')}</select></div>
      <div class="field" data-for="student"><label for="rs">الطالب</label><select id="rs" class="input">${opts(+(q.get('g') || 1))}</select></div>
    </div>
    <div class="field"><label>المدة</label><div class="seg" data-name="period">
      <button type="button" data-v="day" aria-pressed="false">يومي</button><button type="button" data-v="week" aria-pressed="true">أسبوعي</button>
      <button type="button" data-v="month" aria-pressed="false">شهري</button><button type="button" data-v="range" aria-pressed="false">مدة تحدّدها</button>
      <button type="button" data-v="term" aria-pressed="false">الفصل كاملًا</button></div></div>
    <div class="grid g2" id="dateFields"></div>
    <div class="note" id="rtitle"></div>
    <div><button class="btn" id="go">افتح التقرير</button></div>
  </form>`;
}
function wireReports() {
  const f = $('#rf');
  const val = (n) => $(`.seg[data-name="${n}"] [aria-pressed="true"]`, f).dataset.v;
  $$('.seg', f).forEach((seg) => seg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', x === b));
    if (seg.dataset.name === 'aud' && b.dataset.v === 'parent') $('[data-name="scope"] [data-v="student"]', f).click();
    sync();
  }));
  $('#rg').onchange = () => { $('#rs').innerHTML = studentsOf(+$('#rg').value).map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join(''); sync(); };
  $('#rs').onchange = sync;
  const term = S.data.settings?.term || {};
  function dates() {
    const p = val('period'), t = today();
    const box = $('#dateFields');
    const cur = box.dataset.p;
    if (cur === p) return;
    box.dataset.p = p;
    const month = t.slice(0, 7);
    box.innerHTML = {
      day: `<div class="field"><label for="d1">اليوم</label><input id="d1" type="date" class="input" value="${t}" max="${t}"></div>`,
      week: `<div class="field"><label for="d1">أيّ يومٍ من الأسبوع المطلوب</label><input id="d1" type="date" class="input" value="${t}"></div>`,
      month: `<div class="field"><label for="m1">الشهر</label><input id="m1" type="month" class="input" value="${month}"></div>`,
      range: `<div class="field"><label for="d1">من</label><input id="d1" type="date" class="input" value="${addDays(t, -13)}"></div><div class="field"><label for="d2">إلى</label><input id="d2" type="date" class="input" value="${t}"></div>
              <div class="field" style="grid-column:1/-1"><label for="nm">اسم المدة (اختياري)</label><input id="nm" class="input" placeholder="مثل: أسبوعا التمهيد، أو فترة ما قبل الاختبارات"></div>`,
      term: `<div class="field"><label for="d1">بداية الفصل</label><input id="d1" type="date" class="input" value="${term.start || ''}"></div><div class="field"><label for="d2">نهايته</label><input id="d2" type="date" class="input" value="${term.end || t}"></div>`,
    }[p];
    $$('input', box).forEach((i) => (i.oninput = sync));
  }
  function params() {
    const p = val('period'); const scope = val('scope');
    const u = new URLSearchParams({ scope, period: p, aud: val('aud') });
    if (scope !== 'all') u.set('g', $('#rg').value);
    if (scope === 'student') u.set('id', $('#rs').value);
    if (p === 'month') u.set('m', $('#m1').value); else u.set('d', $('#d1').value);
    if ($('#d2')) u.set('d2', $('#d2').value);
    if ($('#nm')?.value) u.set('name', $('#nm').value);
    return u;
  }
  function sync() {
    dates();
    const scope = val('scope');
    $$('#scopeFields [data-for]').forEach((el) => (el.hidden = !el.dataset.for.split(' ').includes(scope)));
    const u = params();
    $('#rtitle').textContent = 'سيُفتح: ' + reportTitlePreview(u);
  }
  f.onsubmit = (ev) => { ev.preventDefault(); window.open('report.html?' + params().toString(), '_blank', 'noopener'); };
  sync();
}
function reportTitlePreview(u) {
  const per = { day: 'التقرير اليومي', week: 'التقرير الأسبوعي', month: 'التقرير الشهري', range: u.get('name') ? `تقرير «${u.get('name')}»` : 'تقرير المدة المحدّدة', term: 'تقرير الفصل الدراسي' }[u.get('period')];
  const sc = u.get('scope') === 'all' ? 'للجنة كاملة' : u.get('scope') === 'grade' ? `لحلقة ${GRADES[u.get('g')].name}` : `للطالب ${S.data.students.find((s) => s.id == u.get('id'))?.name || ''}`;
  return `${per} ${sc}${u.get('aud') === 'parent' ? '، موجّهٌ إلى وليّ الأمر' : ''}`;
}

// ======================= الإعدادات (المدير) =======================
function settingsPage() {
  const th = { ...DEFAULT_THRESHOLDS, ...(S.data.settings?.thresholds || {}) };
  const term = S.data.settings?.term || {};
  const wd = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  return `<div class="page-head"><div><h1>الإعدادات</h1><p>معايير القياس والإجازات ورموز الدخول. كل تغيير يُعاد به حساب الطلاب فورًا.</p></div>
    <a class="btn ghost" href="goals.html">نموذج الأهداف</a></div>
  <div class="grid g2">
    <form class="card" id="thf" style="display:grid;gap:14px"><h2>معايير الحكم على الطالب</h2>
      <div class="grid g2">
        <div class="field"><label for="t1">يُعدّ متقدّمًا إذا سبق المطلوب بـ (نقطة مئوية)</label><input id="t1" type="number" min="1" max="50" class="input" value="${th.ahead_pp}"></div>
        <div class="field"><label for="t2">ويُعدّ متأخّرًا إذا تأخّر عنه بـ</label><input id="t2" type="number" min="1" max="50" class="input" value="${th.behind_pp}"></div>
        <div class="field"><label for="t3">أقلّ درجة يُحتسب بها التسميع</label><select id="t3" class="input">${[20, 25, 30].map((v) => `<option ${v == th.accept_score ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"><label for="t4">مهلة البداية (أقلّ عدد من الأيام)</label><input id="t4" type="number" min="0" max="20" class="input" value="${th.grace_min_days}"></div>
        <div class="field"><label for="t5">إنذار «خطر عدم الإنجاز» إذا زاد المطلوب على إيقاعه بـ (ضعفًا)</label><input id="t5" type="number" step="0.1" min="1" max="5" class="input" value="${th.feasibility_factor}"></div>
        <div class="field"><label for="t6">الإيقاع يُقاس على آخر (يومًا دراسيًّا)</label><input id="t6" type="number" min="3" max="30" class="input" value="${th.pace_window_days}"></div>
      </div>
      <div class="field"><label>أيام انعقاد الحلقات</label><div class="seg" id="wd">${wd.map((n, i) => `<button type="button" data-v="${i}" aria-pressed="${th.study_weekdays.includes(i)}">${n}</button>`).join('')}</div></div>
      <div><button class="btn">احفظ المعايير</button></div></form>
    <div style="display:grid;gap:16px">
      <form class="card" id="tmf" style="display:grid;gap:12px"><h2>الفصل الدراسي</h2>
        <div class="grid g2"><div class="field"><label for="ts">البداية</label><input id="ts" type="date" class="input" value="${term.start || ''}"></div>
        <div class="field"><label for="te">النهاية</label><input id="te" type="date" class="input" value="${term.end || ''}"></div></div>
        <div><button class="btn">احفظ</button></div></form>
      <form class="card" id="off" style="display:grid;gap:12px"><h2>الإجازات وأيام التوقّف</h2>
        <p class="muted" style="margin:0">لا تُحسب على الطالب. الأيام التي لم تنعقد فيها الحلقة أصلًا تُستثنى تلقائيًّا.</p>
        <div class="grid g2"><div class="field"><label for="o1">من</label><input id="o1" type="date" class="input"></div><div class="field"><label for="o2">إلى</label><input id="o2" type="date" class="input"></div></div>
        <div class="field"><label for="o3">السبب</label><input id="o3" class="input" placeholder="مثل: إجازة منتصف الفصل"></div>
        <div><button class="btn">أضف</button></div>
        <div id="offList">${offList()}</div></form>
    </div>
  </div>
  <section class="card" style="margin-top:16px"><h2>رموز الدخول</h2>
    <p class="muted" style="margin-top:0">الضيوف يرون اللوحة ولا يعدّلون، والحدّ عشرة. ومسؤولو الحلقات يدخلون نموذج الأهداف لحلقتهم وحدها. الرمز يظهر مرةً واحدة عند إنشائه.</p>
    <div id="codes"><div class="skel" style="height:80px"></div></div>
    <form id="addv" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><input id="vlabel" class="input" style="max-width:280px" placeholder="اسم الضيف، مثل: مدير المجمع" required><button class="btn">أنشئ رمز ضيف</button></form>
  </section>
  <section class="card" style="margin-top:16px"><h2>الطلاب</h2>
    <form id="adds" style="display:flex;gap:8px;flex-wrap:wrap"><input id="sname" class="input" style="max-width:280px" placeholder="اسم الطالب" required>
      <select id="sgrade" class="input" style="max-width:140px">${[1, 2, 3, 4].map((g) => `<option value="${g}">${GRADES[g].name}</option>`).join('')}</select><button class="btn">أضف طالبًا</button></form>
    <p class="muted" style="font-size:14px">يُضاف الطالب تلقائيًّا أيضًا إذا سجّله المعلّم في موقع الحلقة باسمٍ جديد.</p>
    <details><summary>إخفاء طالبٍ انتقل أو انقطع</summary><div style="columns:3 220px;margin-top:10px">${S.data.students.map((s) => `<label style="display:block;break-inside:avoid"><input type="checkbox" data-sid="${s.id}" ${s.active ? 'checked' : ''}> ${esc(s.name)} <span class="muted">(${GRADES[s.grade].name})</span></label>`).join('')}</div></details>
  </section>`;
}
function offList() {
  const o = S.data.off_days || [];
  if (!o.length) return '<p class="muted" style="margin:0">لا إجازات مسجّلة.</p>';
  return `<div class="legend">${o.map((x) => `<span class="pill st-start">${fmtShort(x.day)}${x.label ? '، ' + esc(x.label) : ''} <button type="button" data-rm="${x.day}" aria-label="احذف" style="border:0;background:none;cursor:pointer">✕</button></span>`).join('')}</div>`;
}
async function wireSettings() {
  const A = (action, data) => api.admin(S.code, action, data);
  $('#wd').onclick = (ev) => { const b = ev.target.closest('button'); if (b) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); };
  $('#thf').onsubmit = async (ev) => {
    ev.preventDefault();
    const value = { ahead_pp: +$('#t1').value, behind_pp: +$('#t2').value, accept_score: +$('#t3').value, grace_min_days: +$('#t4').value, grace_ratio: DEFAULT_THRESHOLDS.grace_ratio,
      feasibility_factor: +$('#t5').value, pace_window_days: +$('#t6').value, study_weekdays: $$('#wd [aria-pressed="true"]').map((b) => +b.dataset.v) };
    await A('set_setting', { key: 'thresholds', value }); toast('حُفظت المعايير'); refresh(true);
  };
  $('#tmf').onsubmit = async (ev) => { ev.preventDefault(); await A('set_setting', { key: 'term', value: { name: 'الفصل الدراسي الثاني', start: $('#ts').value || null, end: $('#te').value || null } }); toast('حُفظ الفصل'); refresh(true); };
  const saveOff = async (days) => { await A('set_offdays', { days }); toast('حُفظت الإجازات'); await refresh(true); };
  $('#off').onsubmit = async (ev) => {
    ev.preventDefault();
    const a = $('#o1').value, b = $('#o2').value || a; if (!a) return;
    const days = [...(S.data.off_days || [])];
    for (let d = a; d <= b; d = addDays(d, 1)) days.push({ day: d, label: $('#o3').value });
    saveOff(days);
  };
  $('#offList').onclick = (ev) => { const b = ev.target.closest('[data-rm]'); if (b) saveOff((S.data.off_days || []).filter((x) => x.day !== b.dataset.rm)); };
  $('#adds').onsubmit = async (ev) => { ev.preventDefault(); await A('student_add', { name: $('#sname').value.trim(), grade: +$('#sgrade').value }); toast('أُضيف الطالب'); refresh(true); };
  $$('[data-sid]').forEach((c) => (c.onchange = async () => { await A('student_active', { id: +c.dataset.sid, active: c.checked }); toast(c.checked ? 'أُعيد الطالب' : 'أُخفي الطالب'); refresh(true); }));
  const roleName = { admin: 'المدير', viewer: 'ضيف', teacher: 'مسؤول حلقة', supervisor: 'مشرف ومعلّم' };
  async function codes() {
    const list = await A('list_codes');
    $('#codes').innerHTML = `<div class="table-wrap"><table class="log"><thead><tr><th>الاسم</th><th>الصلاحية</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${list.map((c) => `<tr><td>${esc(c.label)}</td><td>${roleName[c.role]}</td><td>${c.active ? 'فعّال' : '<span class="muted">ملغى</span>'}</td>
      <td style="text-align:end">${c.role === 'admin' ? '' : `<button class="btn sm ghost" data-reset="${c.id}">رمزٌ جديد</button> ${c.active ? `<button class="btn sm ghost" data-revoke="${c.id}">ألغِ</button>` : ''}`}</td></tr>`).join('')}</tbody></table></div>`;
    $$('[data-reset]').forEach((b) => (b.onclick = async () => { const r = await A('reset_code', { id: +b.dataset.reset }); showCode(r.code); codes(); }));
    $$('[data-revoke]').forEach((b) => (b.onclick = async () => { await A('revoke_code', { id: +b.dataset.revoke }); toast('أُلغي الرمز'); codes(); }));
  }
  function showCode(code) {
    const d = document.createElement('div');
    d.className = 'note'; d.style.marginTop = '10px';
    d.innerHTML = `الرمز الجديد: <b style="font-size:20px;letter-spacing:.2em;direction:ltr;display:inline-block">${esc(code)}</b> — انسخه الآن، فلن يظهر مرةً أخرى. <button class="btn sm ghost" type="button">انسخ</button>`;
    d.querySelector('button').onclick = () => navigator.clipboard?.writeText(code).then(() => toast('نُسخ الرمز'));
    $('#codes').after(d);
  }
  $('#addv').onsubmit = async (ev) => {
    ev.preventDefault();
    try { const r = await A('add_viewer', { label: $('#vlabel').value.trim() }); showCode(r.code); $('#vlabel').value = ''; codes(); }
    catch (e) { toast(/viewer_limit/.test(e.message) ? 'بلغتَ الحدّ: عشرة ضيوف. ألغِ رمزًا قديمًا أولًا.' : 'تعذّر إنشاء الرمز'); }
  };
  codes();
}

// ======================= مشترك =======================
// لحظةٌ واحدة منسّقة: ظهورٌ متدرّج للبطاقات وعدٌّ للأرقام عند فتح الصفحة، لا عند كل تحديث
function animateIn(view, entering) {
  if (!entering || matchMedia('(prefers-reduced-motion: reduce)').matches) { $$('.rise', view).forEach((el) => el.classList.add('in')); return; }
  $$('.rise', view).forEach((el, i) => setTimeout(() => el.classList.add('in'), 40 + i * 55));
  $$('[data-count]', view).forEach((el) => {
    const to = +el.dataset.count; if (!to) return; const t0 = performance.now(), d = 700;
    const step = (t) => { const p = Math.min(1, (t - t0) / d); el.textContent = fmtN(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

function wireCommon() {
  const rows = $('#rows'); if (!rows) return;
  let f = 'all', q = '';
  const apply = () => $$('.row[data-st]', rows).forEach((r) => { r.hidden = (f !== 'all' && r.dataset.st !== f) || (q && !r.dataset.name.includes(q)); });
  $$('.chip').forEach((c) => (c.onclick = () => { $$('.chip').forEach((x) => x.setAttribute('aria-pressed', x === c)); f = c.dataset.f; apply(); }));
  const s = $('.search'); if (s) s.oninput = () => { q = s.value.trim(); apply(); };
}

boot();
