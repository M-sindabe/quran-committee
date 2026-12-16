import { api, store } from './api.js';
import { loadQuran, describeRange, fmtN, fmt1 } from './quran.js';
import { GRADES } from './config.js';
import { buildContext, evaluate, summarize, tally, todayISO, addDays, weekday, recPoints } from './metrics.js';
import { esc, $, fmtDate, fmtDateFull, fmtShort, fmtHijri, pct, pill, track, countLabel, STUDENTS, DAYS } from './ui.js';

const HEADS = { 1: 'أ. أحمد العمري', 2: 'أ. خالد الكديوي وأ. عمر الجلاد', 3: 'أ. مروان بانافع', 4: 'أ. محمد سندابي' };
const P = new URLSearchParams(location.search);
const root = $('#report');
$('#print').onclick = () => print();

function period() {
  const t = todayISO();
  const p = P.get('period') || 'week';
  const d = P.get('d') || t;
  if (p === 'day') return { from: d, to: d, title: 'التقرير اليومي', span: fmtDateFull(d) };
  if (p === 'week') {
    const from = addDays(d, -weekday(d)), to = addDays(from, 4);
    return { from, to, title: 'التقرير الأسبوعي', span: `من ${fmtDate(from)} إلى ${fmtDate(to, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}` };
  }
  if (p === 'month') {
    const m = P.get('m') || t.slice(0, 7);
    const from = m + '-01';
    const next = new Date(from + 'T00:00:00Z'); next.setUTCMonth(next.getUTCMonth() + 1);
    const to = addDays(next.toISOString().slice(0, 10), -1);
    return { from, to, title: 'التقرير الشهري', span: fmtDate(from, { month: 'long', year: 'numeric' }) };
  }
  const from = P.get('d') || t, to = P.get('d2') || t;
  const a = from <= to ? from : to, b = from <= to ? to : from;
  const span = `من ${fmtDate(a, { day: 'numeric', month: 'long', year: 'numeric' })} إلى ${fmtDate(b, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  if (p === 'term') return { from: a, to: b, title: 'تقرير الفصل الدراسي الثاني', span };
  const name = P.get('name');
  return { from: a, to: b, title: name ? `تقرير ${name}` : 'تقرير مدةٍ محدّدة', span };
}

async function main() {
  const code = store.get();
  if (!code) { root.innerHTML = `<div class="sheet"><p>افتح التقرير من <a href="index.html">اللوحة</a> بعد الدخول برمزك.</p></div>`; return; }
  const [Q, snap] = await Promise.all([loadQuran(), api.snapshot(code)]).catch(() => [null, null]);
  if (!snap) { root.innerHTML = `<div class="sheet"><p>تعذّر جلب البيانات. تأكّد من الدخول في <a href="index.html">اللوحة</a> ثم أعد فتح التقرير.</p></div>`; return; }
  const per = period();
  const asOf = per.to < todayISO() ? per.to : todayISO();
  const ctx = buildContext({ Q, ...snap, today: asOf });
  const scope = P.get('scope') || 'all';
  const aud = P.get('aud') || 'admin';
  const active = snap.students.filter((s) => s.active);
  document.title = `${per.title} — اللجنة القرآنية`;
  const H = { Q, ctx, per, asOf, aud };
  if (scope === 'student') {
    const s = active.find((x) => x.id == P.get('id'));
    root.innerHTML = s ? studentSheet(H, s) : '<div class="sheet">لم أجد الطالب.</div>';
  } else if (scope === 'grade') {
    root.innerHTML = gradeSheet(H, +P.get('g'), active.filter((s) => s.grade == P.get('g')));
  } else {
    root.innerHTML = allSheets(H, active);
  }
}

const head = (H, subtitle) => `
  <div class="r-head"><img src="assets/riyadah-mark.svg" alt="شعار فريق ريادة">
    <div class="org"><b>اللجنة القرآنية — فريق ريادة التطوعي</b><span>المرحلة الابتدائية الأولية، حلقات تحفيظ القرآن الكريم</span></div>
    <div class="when">صدر في ${fmtDate(todayISO(), { day: 'numeric', month: 'long', year: 'numeric' })}<br>${fmtHijri(todayISO())}</div></div>
  <h1 class="r-title">${esc(H.per.title)}</h1><p class="r-sub">${subtitle} — ${H.per.span}</p><div class="r-band"></div>`;
const foot = (n) => `<div class="r-foot"><span class="verse">«خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ» <small style="font:11px var(--font);color:#6B7B90">رواه البخاري (٥٠٢٧)</small></span><span>${n ? 'صفحة ' + fmtN(n) : ''}</span></div>`;
const kpi = (v, l) => `<div class="r-kpi"><b class="num">${v}</b><span>${l}</span></div>`;
const avgTxt = (v) => (v == null ? '—' : fmt1(v));
const scoreTxt = (s) => (s == null ? '—' : s === 0 ? 'لم يسمّع' : fmtN(s));

function goalLine(Q, g) {
  if (!g) return 'لم يُحدَّد هدفٌ بعد';
  const what = g.goal_type === 'range' ? `حفظ ${describeRange(Q, g.from_s, g.from_a, g.to_s, g.to_a)}`
    : g.goal_type === 'juz' ? `اختبار ${g.juz_list.length === 1 ? 'الجزء ' + fmtN(g.juz_list[0]) : 'الأجزاء ' + g.juz_list.map(fmtN).join('، ')}`
    : g.goal_type === 'pages' ? `إتمام ${fmt1(g.pages)} وجه` : `القاعدة النورانية من ص${fmtN(g.qaida_from)} إلى ص${fmtN(g.qaida_to)}`;
  return `${g.title ? esc(g.title) + ' — ' : ''}${what} في ${countLabel(g.weeks, ['أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعًا'])}`;
}

// ---------- تقرير الطالب ----------
function studentSheet(H, s) {
  const { Q, ctx, per, aud } = H;
  const e = evaluate(ctx, s);
  const m = summarize(ctx, s, per.from, per.to);
  const parent = aud === 'parent';
  const goalBox = e.goal && e.target ? `<div class="r-goal">
      <div class="r-gtop"><div><b>${goalLine(Q, e.goal)}</b><div class="muted" style="font-size:12px">${fmtShort(e.start)} – ${fmtShort(e.end)}</div></div>${pill(e.status)}</div>
      <div style="margin-top:22px">${track(e, true)}</div>
      <div class="muted" style="font-size:12.5px">أنجز ${pct(e.A)} من هدفه، والمطلوب حتى ${fmtDate(H.asOf, { day: 'numeric', month: 'long' })} ${pct(e.E)}. ${esc(e.reason || '')}.</div></div>`
    : `<p class="r-empty">${goalLine(Q, e.goal)}.</p>`;
  const message = parent ? parentMessage(s, e, m) : '';
  const rows = m.recs.map((r) => `<tr><td>${fmtDate(r.rec_date, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
      <td>${r.hifz_from_s ? esc(describeRange(Q, r.hifz_from_s, r.hifz_from_a, r.hifz_to_s, r.hifz_to_a)) : r.qaida_from_page ? `القاعدة ص${fmtN(r.qaida_from_page)}–${fmtN(r.qaida_to_page || r.qaida_from_page)}` : r.hifz_none ? 'لا يوجد' : '—'}</td>
      <td class="c num">${scoreTxt(r.hifz_score ?? r.qaida_score)}</td>
      <td>${r.mur_from_s ? esc(describeRange(Q, r.mur_from_s, r.mur_from_a, r.mur_to_s, r.mur_to_a)) : '—'}</td><td class="c num">${scoreTxt(r.mur_score)}</td>
      <td class="c">${r.listened ? '✔' : '—'}</td><td class="c">${r.bag ? '✔' : '—'}</td><td class="c num">${fmtN(recPoints(r))}</td></tr>`).join('');
  return `<section class="sheet">${head(H, `${esc(s.name)}، حلقة ${GRADES[s.grade].name}، ${HEADS[s.grade]}`)}
    ${message}
    <div class="r-sec"><h3>الهدف</h3>${goalBox}</div>
    <div class="r-sec"><h3>حصيلة المدة</h3><div class="r-kpis">
      ${kpi(`${fmtN(m.days)}<small style="font-size:13px;color:#6B7B90"> / ${fmtN(m.held)}</small>`, 'أيام حضوره من أيام الحلقة')}
      ${kpi(fmt1(m.newPages), `وجهًا حفظًا جديدًا (${fmtN(m.newAyahs)} آية)`)}
      ${kpi(avgTxt(m.hifzAvg), 'متوسط درجة الحفظ من ٣٠')}
      ${kpi(avgTxt(m.murAvg), 'متوسط درجة المراجعة من ٣٠')}
      ${kpi(fmt1(m.murPages), 'وجهًا راجعها بنجاح')}
      ${kpi(fmtN(m.listened), 'مرةً سمع فيها الشيخ')}
      ${kpi(fmtN(m.bag), 'مرةً أحضر حقيبته')}
      ${kpi(fmtN(m.points), 'مجموع النقاط')}</div></div>
    <div class="r-sec"><h3>تفاصيل الأيام</h3>${m.recs.length ? `<table class="r-table"><thead><tr><th>اليوم</th><th>الحفظ</th><th class="c">الدرجة</th><th>المراجعة</th><th class="c">الدرجة</th><th class="c">سماع الشيخ</th><th class="c">الحقيبة</th><th class="c">النقاط</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="r-empty">لا تسجيلات في هذه المدة.</p>'}</div>
    <div class="r-sec"><h3>${parent ? 'ملاحظة المعلّم' : 'ملاحظات'}</h3><div class="r-note">${parent ? 'يسعدنا تواصلكم مع معلّم الحلقة لمتابعة ابنكم.' : ''}</div></div>
    ${foot()}</section>`;
}

function parentMessage(s, e, m) {
  const first = s.name.split(' ')[0];
  let line;
  if (e.status === 'done') line = `أتمّ ${esc(first)} مقدار هدفه كاملًا، بارك الله فيه ونفع به.`;
  else if (e.status === 'ahead') line = `${esc(first)} يسبق خطّته في الحفظ، فنسأل الله أن يثبّته ويزيده.`;
  else if (e.status === 'ontrack') line = `${esc(first)} يسير على خطّته كما ينبغي، ونرجو أن يستمرّ على هذا الإيقاع.`;
  else if (e.status === 'behind') line = `${esc(first)} يحتاج إلى مزيدٍ من المتابعة في البيت ليلحق بخطّته؛ فتكرار المقطع قبل النوم وبعد الفجر يعينه كثيرًا.`;
  else if (e.status === 'start') line = `بدأ ${esc(first)} هدفه الجديد، وسنوافيكم بتقدّمه في التقارير القادمة.`;
  else line = `حضر ${esc(first)} ${countLabel(m.days, DAYS)} في هذه المدة.`;
  return `<div class="r-msg"><b>وليَّ أمر الطالب الكريم،</b> السلام عليكم ورحمة الله وبركاته.<br>${line}</div>`;
}

// ---------- تقرير الحلقة ----------
function gradeTable(H, list) {
  const { ctx, per } = H;
  const rows = list.map((s) => {
    const e = evaluate(ctx, s), m = summarize(ctx, s, per.from, per.to);
    return { s, e, m };
  }).sort((a, b) => b.m.newPages - a.m.newPages || a.s.name.localeCompare(b.s.name, 'ar'));
  const html = `<table class="r-table"><thead><tr><th>الطالب</th><th class="c">الحضور</th><th class="c">حفظ جديد (وجه)</th><th class="c">متوسط الحفظ</th><th class="c">متوسط المراجعة</th><th class="c">سماع الشيخ</th><th class="c">النقاط</th><th class="c">الهدف</th><th>الحالة</th></tr></thead><tbody>
    ${rows.map(({ s, e, m }) => `<tr><td>${esc(s.name)}</td><td class="c num">${fmtN(m.days)}/${fmtN(m.held)}</td><td class="c num">${fmt1(m.newPages)}</td><td class="c num">${avgTxt(m.hifzAvg)}</td><td class="c num">${avgTxt(m.murAvg)}</td><td class="c num">${fmtN(m.listened)}</td><td class="c num">${fmtN(m.points)}</td><td class="c num">${e.target ? pct(e.A) : '—'}</td><td>${pill(e.status)}</td></tr>`).join('')}
    </tbody></table>`;
  return { rows, html };
}
function gradeSummary(rows) {
  const t = tally(rows.map((r) => r.e));
  const held = Math.max(0, ...rows.map((r) => r.m.held));
  const att = rows.length && held ? rows.reduce((x, r) => x + r.m.days, 0) / (rows.length * held) : 0;
  return { t, att, pages: rows.reduce((x, r) => x + r.m.newPages, 0), points: rows.reduce((x, r) => x + r.m.points, 0), held };
}
function dist(t) {
  const seg = (k, c) => (t[k] ? `<span class="${c}" style="flex:${t[k]}"></span>` : '');
  return `<div class="r-dist">${seg('ahead', 'c-ahead')}${seg('ontrack', 'c-ontrack')}${seg('behind', 'c-behind')}${seg('start', 'c-start')}${seg('nogoal', 'c-nogoal')}</div>
    <div class="legend" style="font-size:12px;margin-top:6px"><span><i class="c-ahead"></i>متقدّم ${fmtN(t.ahead)}</span><span><i class="c-ontrack"></i>مستمرّ ${fmtN(t.ontrack)}</span><span><i class="c-behind"></i>متأخّر ${fmtN(t.behind)}</span><span><i class="c-start"></i>في البداية ${fmtN(t.start)}</span><span><i class="c-nogoal"></i>بلا هدف ${fmtN(t.nogoal)}</span></div>`;
}
function gradeSheet(H, g, list) {
  const { rows, html } = gradeTable(H, list);
  const sm = gradeSummary(rows);
  const follow = rows.filter((r) => r.e.status === 'behind').slice(0, 8);
  const top = rows.filter((r) => r.m.newPages > 0).slice(0, 3);
  return `<section class="sheet">${head(H, `حلقة ${GRADES[g].name}، ${HEADS[g]}، ${countLabel(list.length, STUDENTS)}`)}
    <div class="r-sec"><div class="r-kpis">${kpi(pct(sm.att), 'نسبة الحضور')}${kpi(fmt1(sm.pages), 'وجهًا حُفظت حفظًا جديدًا')}${kpi(fmtN(sm.points), 'مجموع النقاط')}${kpi(fmtN(sm.held), 'يومًا انعقدت فيها الحلقة')}</div></div>
    <div class="r-sec"><h3>الطلاب وأهدافهم</h3>${dist(sm.t)}</div>
    <div class="r-sec r-grid2"><div><h3>الأكثر حفظًا في المدة</h3>${top.length ? `<ol class="r-list">${top.map((r) => `<li>${esc(r.s.name)} — ${fmt1(r.m.newPages)} وجه</li>`).join('')}</ol>` : '<p class="r-empty">لا حفظ جديد مسجّل.</p>'}</div>
      <div><h3>يحتاجون متابعة</h3>${follow.length ? `<ul class="r-list">${follow.map((r) => `<li>${esc(r.s.name)} — ${esc(r.e.reason)}</li>`).join('')}</ul>` : '<p class="r-empty">لا متأخّرين.</p>'}</div></div>
    <div class="r-sec"><h3>تفصيل الطلاب</h3>${html}</div>
    ${foot()}</section>`;
}
function allSheets(H, active) {
  const per = [1, 2, 3, 4].map((g) => { const list = active.filter((s) => s.grade === g); const { rows } = gradeTable(H, list); return { g, list, rows, sm: gradeSummary(rows) }; });
  const total = per.reduce((t, x) => ({ n: t.n + x.list.length, pages: t.pages + x.sm.pages, points: t.points + x.sm.points }), { n: 0, pages: 0, points: 0 });
  const allT = tally(per.flatMap((x) => x.rows.map((r) => r.e)));
  const cover = `<section class="sheet">${head(H, `اللجنة كاملة، ${countLabel(total.n, STUDENTS)} في أربع حلقات`)}
    <div class="r-sec"><div class="r-kpis k3">${kpi(fmtN(total.n), 'طالبًا')}${kpi(fmt1(total.pages), 'وجهًا حُفظت حفظًا جديدًا')}${kpi(fmtN(total.points), 'مجموع النقاط')}</div></div>
    <div class="r-sec"><h3>حال الأهداف في اللجنة</h3>${dist(allT)}</div>
    <div class="r-sec"><h3>الحلقات</h3><table class="r-table"><thead><tr><th>الحلقة</th><th>المسؤول</th><th class="c">الطلاب</th><th class="c">الحضور</th><th class="c">حفظ جديد (وجه)</th><th class="c">متقدّم</th><th class="c">مستمرّ</th><th class="c">متأخّر</th><th class="c">بلا هدف</th></tr></thead><tbody>
      ${per.map((x) => `<tr><td><b>${GRADES[x.g].name}</b></td><td>${HEADS[x.g]}</td><td class="c num">${fmtN(x.list.length)}</td><td class="c num">${pct(x.sm.att)}</td><td class="c num">${fmt1(x.sm.pages)}</td><td class="c num">${fmtN(x.sm.t.ahead)}</td><td class="c num">${fmtN(x.sm.t.ontrack)}</td><td class="c num">${fmtN(x.sm.t.behind)}</td><td class="c num">${fmtN(x.sm.t.nogoal)}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="r-sec"><h3>يحتاجون متابعة</h3>${(() => { const f = per.flatMap((x) => x.rows.filter((r) => r.e.status === 'behind')); return f.length ? `<ul class="r-list">${f.slice(0, 14).map((r) => `<li>${esc(r.s.name)} (${GRADES[r.s.grade].name}) — ${esc(r.e.reason)}</li>`).join('')}</ul>` : '<p class="r-empty">لا متأخّرين في هذه المدة.</p>'; })()}</div>
    ${foot(1)}</section>`;
  return cover + per.map((x) => gradeSheet(H, x.g, x.list)).join('');
}

main();
