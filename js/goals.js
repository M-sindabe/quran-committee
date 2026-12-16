import { api, store } from './api.js';
import { loadQuran, recInterval, wordsOf, merge, fmtN, fmt1 } from './quran.js';
import { GRADES } from './config.js';
import { todayISO, addDays } from './metrics.js';
import { esc, $, $$, toast, countLabel, themeToggle } from './ui.js';
import { icon, tgPlay } from './tg-icons.js';

// نطاق مقترح للبدء (أسطر جديدة في الجلسة) — يُعاير بعد أول تقريرين. الأصل في METHOD.md
const BAND = { 2: [3, 6], 3: [4, 8], 4: [5, 10] };
const SESSIONS_PER_WEEK = 5;
const app = $('#app');
// النسخة المستقلّة (مجلد ahdaf/): لكل حلقةٍ رابطها ورمزها، ولا صلة لها بلوحة اللجنة
const SOLO = document.body.dataset.solo === '1';
const BASE = SOLO ? '../' : '';
const HEADS = { 1: 'أ. أحمد العمري', 2: 'أ. خالد الكديوي', 3: 'أ. مروان بانافع', 4: 'أ. محمد سندابي' };
const qs = new URLSearchParams(location.search);
let H = SOLO ? +qs.get('h') || 0 : 0;
const K = () => `qc.ahdaf.${H}`;
const codeStore = SOLO
  ? { get: () => { try { return localStorage.getItem(K()) || ''; } catch { return ''; } }, set: (v) => { try { localStorage.setItem(K(), v); } catch {} }, clear: () => { try { localStorage.removeItem(K()); } catch {} } }
  : store;
let Q, me, students = [], goals = new Map(), code = '';
const want = qs.get('student');
const mark = () => `${BASE}assets/riyadah-mark${document.documentElement.dataset.theme === 'dark' ? '-dark' : ''}.svg`;

async function boot() {
  Q ||= await loadQuran(BASE);
  if (SOLO && !GRADES[H]) return picker();
  code = codeStore.get();
  if (!code) return gate();
  try {
    const d = await api.formLoad(code);
    if (SOLO && d.me.role === 'teacher' && d.me.grade !== H) {
      codeStore.clear();
      return gate(`هذا الرمز لحلقة ${GRADES[d.me.grade].name}، لا لحلقة ${GRADES[H].name}.`, d.me.grade);
    }
    me = d.me;
    students = SOLO ? d.students.filter((s) => s.grade === H) : d.students;
    goals = new Map(d.goals.map((g) => [g.student_id, g]));
    render();
  } catch (e) { if (e.unauthorized) { codeStore.clear(); return gate('هذا الرمز لا يفتح نموذج الأهداف.'); } gate('تعذّر الاتصال. أعد المحاولة.'); }
}

// اختيار الحلقة: أربع بطاقات، ولكلٍّ رابطٌ ثابت يحفظه معلّمها
function picker() {
  document.title = 'نموذج أهداف الطلاب — اللجنة القرآنية';
  app.innerHTML = `<div class="gate"><div class="pick">
    <img src="${mark()}" alt="شعار فريق ريادة">
    <h1>نموذج أهداف الطلاب</h1><p class="muted">اختر حلقتك، ثم اكتب رمزك. لا يرى كل معلّمٍ إلا طلاب حلقته.</p>
    <div class="pick-grid">${[1, 2, 3, 4].map((g) => `<a class="pick-card" href="?h=${g}" style="--gc: var(--g${g})">
      <span class="pc-n">${GRADES[g].name}</span><b>حلقة ${GRADES[g].name}</b><small>${HEADS[g]}</small></a>`).join('')}</div></div></div>`;
}

function gate(msg = '', other = 0) {
  const head = SOLO ? `<span class="pc-n" style="--gc: var(--g${H})">${GRADES[H].name}</span><h1>أهداف حلقة ${GRADES[H].name}</h1>
    <p class="muted" style="margin:0 0 18px">${HEADS[H]}، اكتب الرمز الذي أرسله إليك مسؤول اللجنة.</p>`
    : `<h1>نموذج أهداف الطلاب</h1><p class="muted" style="margin:0 0 18px">اكتب الرمز الذي أرسله إليك مسؤول اللجنة.</p>`;
  const extra = SOLO ? `<p class="muted" style="margin:14px 0 0;font-size:14px;text-align:center">${other ? `<a href="?h=${other}">افتح حلقة ${GRADES[other].name}</a>، أو ` : ''}<a href="./">اختر حلقةً أخرى</a></p>` : '';
  app.innerHTML = `<div class="gate"><form class="card" id="gf"><img src="${mark()}" alt="شعار فريق ريادة">
    ${head}
    <div class="field"><label for="code">الرمز</label><input id="code" class="input code-input" required minlength="6" autocapitalize="characters" spellcheck="false"></div>
    <p class="err">${esc(msg)}</p><button class="btn" style="width:100%">ادخل</button>${extra}</form></div>`;
  $('#code').focus();
  $('#gf').onsubmit = (ev) => { ev.preventDefault(); codeStore.set($('#code').value.trim().toUpperCase()); boot(); };
}

const surahOpts = (sel) => Q.surahs.map((s, i) => `<option value="${i + 1}" ${sel == i + 1 ? 'selected' : ''}>${fmtN(i + 1)}. ${s.n}</option>`).join('');

function render() {
  const admin = me.role === 'admin';
  let list = students;
  if (want) list = students.filter((s) => s.id == want);
  const grades = [...new Set(list.map((s) => s.grade))].sort();
  const g = SOLO ? H : me.grade;
  if (SOLO) document.title = `أهداف حلقة ${GRADES[g].name} — اللجنة القرآنية`;
  const tools = SOLO ? `<div class="gtools"><button class="icon-btn" id="theme" title="الوضع الداكن والفاتح" aria-label="بدّل الوضع">${icon('theme', { size: 18, sw: 2 })}</button>
      <button class="icon-btn" id="out" title="خروج" aria-label="خروج">${icon('out', { size: 18, sw: 2 })}</button></div>` : '';
  app.innerHTML = `<div class="gwrap"${SOLO ? ` style="--gc: var(--g${g})"` : ''}>
    <div class="ghead${SOLO ? ' solo' : ''}"><img src="${mark()}" alt=""><div><h1>أهداف ${g ? 'حلقة ' + GRADES[g].name : 'الطلاب'}</h1>
      <div class="muted">${SOLO ? `${HEADS[g]}، ${countLabel(list.length, ['طالب', 'طالبان', 'طلاب', 'طالبًا'])}` : esc(me.label)}${admin && !SOLO ? '، <a href="index.html">العودة إلى اللوحة</a>' : ''}</div></div>${tools}</div>
    ${guide(g)}
    ${list.length > 1 ? bulk(g) : ''}
    ${grades.map((gr) => `${grades.length > 1 ? `<h2 style="margin:26px 0 10px">حلقة ${GRADES[gr].name}</h2>` : '<div style="height:18px"></div>'}
      <div style="display:grid;gap:10px">${list.filter((s) => s.grade === gr).map(rowHtml).join('')}</div>`).join('')}
  </div>
  <div class="savebar"><span id="dirtyN" class="muted">لم تُعدَّل أهداف بعد</span><button class="btn" id="save" disabled>احفظ الأهداف</button></div>`;
  $$('.srow').forEach(wireRow);
  $('#save').onclick = save;
  if ($('#bulk')) wireBulk();
  if (SOLO) {
    $('#theme').onclick = () => { themeToggle(); tgPlay($('#theme svg'), 'switch'); $('.ghead img').src = mark(); };
    $('#out').onclick = () => { codeStore.clear(); location.href = './'; };
  }
}

function guide(g) {
  const band = BAND[g];
  return `<section class="guide">
    <div class="card"><h2>قبل أن تضع الهدف</h2>
      <ul><li>الهدف مقدارٌ يُحفظ في مدة: مثل «من الناس إلى النبأ في ستة أسابيع»، أو «أربعة أوجه في أسبوعين».</li>
      <li>اجعله <b>واقعيًّا</b> على قدر الطالب: لا يكون مرهقًا فيتأخّر، ولا يسيرًا فيتراخى. يظهر لك تحت كل هدفٍ تقديرُ ما يلزمه في الجلسة.</li>
      <li>يُحتسب الحفظ إذا كانت درجته ٢٥ فأكثر، وما دونها يُعاد.</li>
      <li>تبدأ المدة من تاريخ البداية، وتُستثنى منها الإجازات تلقائيًّا.</li></ul></div>
    <div class="card"><h2>معيار التسميع</h2>
      <div class="band"><b>الخطأ</b><span>أن تلقّن الطالبَ الآية: يُسمح بخطأين، والثالث يُعيد.</span>
      <b>التنبيه</b><span>أن تنبّهه إلى خطئه فيتذكّر ويصحّح دون تلقين: يُسمح بتنبيهين، والثالث يُعيد.</span></div>
      ${band ? `<hr class="sep"><p style="margin:0;font-size:14.5px">مقدارٌ مقترح للبدء في حلقة ${GRADES[g].name}: <b>${fmtN(band[0])} إلى ${fmtN(band[1])} أسطر</b> جديدة في الجلسة، أي نحو ${fmt1(band[0] * 5 / 15)}–${fmt1(band[1] * 5 / 15)} وجه في الأسبوع. مقرّر المدرسة في <a href="https://moe.gov.sa/ar/education/generaleducation/Documents/GeneralPlanQur.pdf" target="_blank" rel="noopener">خطة وزارة التعليم</a> حدٌّ أدنى، والحلقة تزيد عليه.</p>`
      : g === 1 ? `<hr class="sep"><p style="margin:0;font-size:14.5px">حلقة أولى تقرأ <b>القاعدة النورانية</b>: الهدف عدد صفحاتٍ منها في مدة، ويُحتسب الدرس إذا أتقنه الطالب بدرجة ٢٥ فأكثر.</p>` : ''}
    </div></section>`;
}

function bulk(g) {
  return `<section class="card" id="bulk" style="margin-top:16px;display:grid;gap:12px"><h2 style="margin:0">هدفٌ واحد للحلقة كلّها</h2>
    <p class="muted" style="margin:0">املأه مرةً واحدة ثم طبّقه، وعدّل بعدها من يختلف عن زملائه.</p>
    ${fieldsHtml({ grade: g }, 'b')}
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn ghost" type="button" id="applyEmpty">طبّقه على من لا هدف له</button><button class="btn ghost" type="button" id="applyAll">طبّقه على الجميع</button></div></section>`;
}

function fieldsHtml(s, k, goal = null) {
  const t = goal?.goal_type || (s.grade === 1 ? 'qaida' : 'range');
  const start = goal?.start_date || todayISO();
  const types = s.grade === 1 ? [['qaida', 'القاعدة النورانية'], ['range', 'مقطع من سورة إلى سورة']]
    : [['range', 'مقطع من سورة إلى سورة'], ['pages', 'عدد أوجه'], ['juz', 'اختبار أجزاء']];
  const juz = new Set(goal?.juz_list || []);
  return `<div class="field"><label>نوع الهدف</label><div class="seg" data-k="type">${types.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${v === t}">${l}</button>`).join('')}</div></div>
    <div class="fields" data-show="range" ${t !== 'range' ? 'hidden' : ''}>
      <div class="field"><label>من سورة</label><select class="input" data-k="from_s">${surahOpts(goal?.from_s || 114)}</select></div>
      <div class="field"><label>من آية</label><input class="input" type="number" min="1" data-k="from_a" value="${goal?.from_a || 1}"></div>
      <div class="field"><label>إلى سورة</label><select class="input" data-k="to_s">${surahOpts(goal?.to_s || 78)}</select></div>
      <div class="field"><label>إلى آية</label><input class="input" type="number" min="1" data-k="to_a" value="${goal?.to_a || ''}" placeholder="آخر السورة"></div></div>
    <div class="fields" data-show="pages" ${t !== 'pages' ? 'hidden' : ''}><div class="field"><label>عدد الأوجه</label><input class="input" type="number" min="0.5" step="0.5" data-k="pages" value="${goal?.pages || ''}"></div></div>
    <div class="field" data-show="juz" ${t !== 'juz' ? 'hidden' : ''}><label>الأجزاء التي سيُختبر فيها</label><div class="juz" data-k="juz">${Array.from({ length: 30 }, (_, i) => 30 - i).map((j) => `<button type="button" data-v="${j}" aria-pressed="${juz.has(j)}">${fmtN(j)}</button>`).join('')}</div></div>
    <div class="fields" data-show="qaida" ${t !== 'qaida' ? 'hidden' : ''}>
      <div class="field"><label>من صفحة</label><input class="input" type="number" min="1" data-k="qaida_from" value="${goal?.qaida_from || 1}"></div>
      <div class="field"><label>إلى صفحة</label><input class="input" type="number" min="1" data-k="qaida_to" value="${goal?.qaida_to || ''}"></div></div>
    <div class="fields">
      <div class="field"><label>تاريخ البداية</label><input class="input" type="date" data-k="start_date" value="${start}"></div>
      <div class="field"><label>المدة (بالأسابيع)</label><input class="input" type="number" min="1" max="40" data-k="weeks" value="${goal?.weeks || 4}"></div>
      <div class="field span2"><label>اسمٌ قصير للهدف (اختياري)</label><input class="input" data-k="title" value="${esc(goal?.title || '')}" placeholder="مثل: إتمام جزء عمّ"></div></div>
    <div class="est" data-k="est"></div>`;
}

function rowHtml(s) {
  const g = goals.get(s.id);
  return `<article class="srow" data-id="${s.id}" data-grade="${s.grade}"><div class="who"><b>${esc(s.name)}</b><span class="muted" style="font-size:13px">${g ? `هدفه الحالي محفوظ — ${g.set_by ? 'وضعه ' + esc(g.set_by.split('—')[0]) : ''}` : 'لا هدف له بعد'}</span></div>
    ${fieldsHtml(s, s.id, g)}</article>`;
}

function read(el) {
  const v = (k) => $(`[data-k="${k}"]`, el);
  const type = $('[data-k="type"] [aria-pressed="true"]', el).dataset.v;
  const out = { goal_type: type, start_date: v('start_date').value, weeks: +v('weeks').value || 0, title: v('title').value.trim() || null };
  if (type === 'range') { out.from_s = +v('from_s').value; out.from_a = +v('from_a').value || 1; out.to_s = +v('to_s').value; out.to_a = +v('to_a').value || Q.ayahs(out.to_s); }
  if (type === 'pages') out.pages = +v('pages').value || 0;
  if (type === 'juz') out.juz_list = $$('[data-k="juz"] [aria-pressed="true"]', el).map((b) => +b.dataset.v);
  if (type === 'qaida') { out.qaida_from = +v('qaida_from').value || 1; out.qaida_to = +v('qaida_to').value || 0; }
  return out;
}

// تقدير الحمل في الجلسة، ومقارنته بالنطاق المقترح للصف
function estimate(el, grade) {
  const g = read(el), box = $('[data-k="est"]', el);
  const sessions = g.weeks * SESSIONS_PER_WEEK;
  let pages = 0, err = '';
  if (g.goal_type === 'range') {
    if (g.from_a > Q.ayahs(g.from_s) || g.to_a > Q.ayahs(g.to_s)) err = 'رقم الآية أكبر من آيات السورة';
    else pages = wordsOf(Q, [recInterval(Q, g.from_s, g.from_a, g.to_s, g.to_a)]) / Q.wpp;
  } else if (g.goal_type === 'pages') pages = g.pages;
  else if (g.goal_type === 'juz') pages = wordsOf(Q, merge(g.juz_list.map((j) => Q.juzRange(j)))) / Q.wpp;
  else if (g.goal_type === 'qaida') {
    const n = g.qaida_to - g.qaida_from + 1;
    box.innerHTML = n > 0 && sessions ? `${countLabel(n, ['صفحة', 'صفحتان', 'صفحات', 'صفحةً'])} من القاعدة، نحو ${fmt1(n / sessions)} صفحة في الجلسة` : '<span class="muted">حدّد الصفحات والمدة</span>';
    return;
  }
  if (err) { box.innerHTML = `<span style="color:var(--behind)">${err}</span>`; return; }
  if (!pages || !sessions) { box.innerHTML = '<span class="muted">أكمل المقدار والمدة ليظهر التقدير</span>'; return; }
  const lines = (pages * 15) / sessions;
  const band = BAND[grade];
  let lvl = '';
  if (band) lvl = lines < band[0] ? '<span class="lvl low">أخفّ من المقترح</span>' : lines > band[1] ? '<span class="lvl high">أثقل من المقترح؛ تأكّد من واقعيته</span>' : '<span class="lvl ok">مناسب</span>';
  box.innerHTML = `≈ ${fmt1(pages)} وجه في ${countLabel(g.weeks, ['أسبوع', 'أسبوعان', 'أسابيع', 'أسبوعًا'])}، نحو <b>${fmt1(lines)}</b> سطرًا جديدًا في الجلسة ${lvl}
    <span class="muted">· ينتهي ${new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-arab', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(addDays(g.start_date || todayISO(), g.weeks * 7 - 1) + 'T12:00:00Z'))}</span>`;
}

function wireRow(el) {
  const grade = +el.dataset.grade;
  const mark = () => { el.classList.add('dirty'); updateDirty(); estimate(el, grade); };
  $('[data-k="type"]', el).onclick = (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    $$('[data-k="type"] button', el).forEach((x) => x.setAttribute('aria-pressed', x === b));
    $$('[data-show]', el).forEach((x) => (x.hidden = x.dataset.show !== b.dataset.v));
    mark();
  };
  $('[data-k="juz"]', el).onclick = (ev) => { const b = ev.target.closest('button'); if (!b) return; b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); mark(); };
  $$('input, select', el).forEach((i) => i.addEventListener('input', mark));
  $('[data-k="from_s"]', el).addEventListener('change', () => { $('[data-k="from_a"]', el).max = Q.ayahs(+$('[data-k="from_s"]', el).value); });
  $('[data-k="to_s"]', el).addEventListener('change', () => { $('[data-k="to_a"]', el).placeholder = `آخرها ${fmtN(Q.ayahs(+$('[data-k="to_s"]', el).value))}`; });
  estimate(el, grade);
}

function wireBulk() {
  const b = $('#bulk');
  const grade = (SOLO ? H : me.grade) || 4;
  $('[data-k="type"]', b).onclick = (ev) => {
    const x = ev.target.closest('button'); if (!x) return;
    $$('[data-k="type"] button', b).forEach((y) => y.setAttribute('aria-pressed', y === x));
    $$('[data-show]', b).forEach((y) => (y.hidden = y.dataset.show !== x.dataset.v));
    estimate(b, grade);
  };
  $('[data-k="juz"]', b).onclick = (ev) => { const x = ev.target.closest('button'); if (!x) return; x.setAttribute('aria-pressed', x.getAttribute('aria-pressed') !== 'true'); estimate(b, grade); };
  $$('input, select', b).forEach((i) => i.addEventListener('input', () => estimate(b, grade)));
  estimate(b, grade);
  const apply = (onlyEmpty) => {
    const tpl = read(b); let n = 0;
    $$('.srow').forEach((el) => {
      if (onlyEmpty && goals.has(+el.dataset.id)) return;
      $$('[data-k="type"] button', el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === tpl.goal_type));
      $$('[data-show]', el).forEach((x) => (x.hidden = x.dataset.show !== tpl.goal_type));
      for (const k of ['from_s', 'from_a', 'to_s', 'to_a', 'pages', 'qaida_from', 'qaida_to', 'start_date', 'weeks', 'title']) {
        const f = $(`[data-k="${k}"]`, el); if (f && tpl[k] != null) f.value = tpl[k];
      }
      $$('[data-k="juz"] button', el).forEach((x) => x.setAttribute('aria-pressed', (tpl.juz_list || []).includes(+x.dataset.v)));
      el.classList.add('dirty'); estimate(el, +el.dataset.grade); n++;
    });
    updateDirty(); toast(`طُبّق على ${countLabel(n, ['طالب', 'طالبين', 'طلاب', 'طالبًا'])}`);
  };
  $('#applyEmpty').onclick = () => apply(true);
  $('#applyAll').onclick = () => apply(false);
}

function updateDirty() {
  const n = $$('.srow.dirty').length;
  $('#dirtyN').textContent = n ? `عُدّلت أهداف ${countLabel(n, ['طالب', 'طالبين', 'طلاب', 'طالبًا'])}` : 'لم تُعدَّل أهداف بعد';
  $('#save').disabled = !n;
}

function valid(g) {
  if (!g.start_date || !(g.weeks >= 1)) return 'حدّد البداية والمدة';
  if (g.goal_type === 'range' && (g.from_a > Q.ayahs(g.from_s) || g.to_a > Q.ayahs(g.to_s))) return 'رقم آيةٍ غير صحيح';
  if (g.goal_type === 'pages' && !(g.pages > 0)) return 'اكتب عدد الأوجه';
  if (g.goal_type === 'juz' && !g.juz_list.length) return 'اختر جزءًا واحدًا على الأقل';
  if (g.goal_type === 'qaida' && !(g.qaida_to >= g.qaida_from)) return 'صفحة النهاية قبل البداية';
  return '';
}

async function save() {
  const rows = $$('.srow.dirty');
  const payload = [];
  for (const el of rows) {
    const g = read(el), err = valid(g);
    if (err) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); toast(`${$('.who b', el).textContent}: ${err}`); return; }
    payload.push({ ...g, student_id: +el.dataset.id });
  }
  $('#save').disabled = true; $('#save').textContent = 'جارٍ الحفظ…';
  try {
    const r = await api.formSave(code, payload);
    toast(`حُفظت أهداف ${countLabel(r.saved, ['طالب', 'طالبين', 'طلاب', 'طالبًا'])}، وصلت إلى لوحة اللجنة`);
    const d = await api.formLoad(code); goals = new Map(d.goals.map((g) => [g.student_id, g]));
    rows.forEach((el) => el.classList.remove('dirty'));
    $$('.srow').forEach((el) => { const g = goals.get(+el.dataset.id); $('.who span', el).textContent = g ? 'هدفه الحالي محفوظ' : 'لا هدف له بعد'; });
  } catch (e) { toast('تعذّر الحفظ. أعد المحاولة.'); }
  finally { $('#save').textContent = 'احفظ الأهداف'; updateDirty(); }
}

boot();
