import { sb, api, store, onLive } from '../js/api.js';
import { loadQuran, describeRange, fmtN, fmt1 } from '../js/quran.js';
import { recPoints, todayISO } from '../js/metrics.js';
import { GRADES } from '../js/config.js';
import { esc, $, $$, fmtDateFull, fmtHijri, toast, themeToggle } from '../js/ui.js';

const Q = await loadQuran('../');
const LS = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
$('#when').textContent = `${fmtDateFull(todayISO())} — ${fmtHijri(todayISO())}`;

// ---------- صوتٌ ناعم جدًّا (منسجم مع مؤثرات ريادة: بلا موسيقى، منخفض) ----------
let soundOn = LS.get('qc.meet.snd', true), actx;
$('#snd').setAttribute('aria-pressed', soundOn);
$('#snd').onclick = () => { soundOn = !soundOn; LS.set('qc.meet.snd', soundOn); $('#snd').setAttribute('aria-pressed', soundOn); $('#snd').style.opacity = soundOn ? 1 : .45; };
$('#snd').style.opacity = soundOn ? 1 : .45;
function blip(f = 660, d = .12, v = .05) {
  if (!soundOn) return;
  try {
    actx ||= new AudioContext();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.25, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + .12);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + .15);
  } catch {}
}
$('#theme').onclick = () => { themeToggle(); $('#logo').src = document.documentElement.dataset.theme === 'dark' ? '../assets/riyadah-mark-dark.svg' : '../assets/riyadah-mark.svg'; };
if (document.documentElement.dataset.theme !== 'dark') $('#logo').src = '../assets/riyadah-mark.svg';

// ---------- التنقّل وشريط التقدّم ----------
const secs = ['flow', 'steps', 'decide', 'live', 'close'].map((id) => document.getElementById(id));
addEventListener('scroll', () => {
  const h = document.documentElement; $('#bar').style.width = (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100 + '%';
  let cur = 0; secs.forEach((s, i) => { if (s.getBoundingClientRect().top < 200) cur = i + 1; });
  $$('.m-nav a').forEach((a) => a.classList.toggle('on', +a.dataset.i === cur));
}, { passive: true });

// ======================= ١ المسار =======================
const I = {
  teacher: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7" r="3.5"/><path d="M5 20c.8-3.6 3.6-6 7-6s6.2 2.4 7 6"/></svg>',
  site: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M7 13h6M7 16h4"/></svg>',
  sheet: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M4 9h16M4 15h16M10 3v18"/></svg>',
  bridge: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7 3 12l5 5M16 7l5 5-5 5M14 4l-4 16"/></svg>',
  db: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5.5" rx="7" ry="2.8"/><path d="M5 5.5v13c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-13M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/></svg>',
  board: '<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 15l3-3 3 2 4-5"/><circle cx="17" cy="9" r="1"/></svg>',
};
const ST = [
  { k: 'teacher', name: 'المعلّم', small: 'يسجّل كعادته', who: 'معلّم الحلقة', when: 'لحظة التسميع', head: 'يختار الطالب ويسجّل حفظه ومراجعته', body: 'لا يتغيّر عليه شيء: الشاشة نفسها، والأزرار نفسها. يختار الحلقة والطالب، ثم السورة والآيات والدرجة، وسماع الشيخ والحقيبة.', data: 'أحمد علي بلال — حفظ الناس ١–٦ بدرجة ٣٠' },
  { k: 'site', name: 'موقع الحلقة', small: 'موقع أ. مروان', who: 'أ. مروان بانافع', when: 'أجزاء من الثانية', head: 'يستقبل التسجيل ويرسله إلى الحفظ', body: 'الموقع على GitHub Pages يرسل التسجيل إلى Apps Script كما يفعل اليوم. لا تعديل على واجهته.', data: 'طلب حفظ إلى Apps Script' },
  { k: 'sheet', name: 'شيت مروان', small: 'المصدر الأصلي', who: 'أ. مروان بانافع', when: 'أقل من ثانية', head: 'يُحفظ التسجيل في الشيت أولًا', body: 'الشيت يبقى المرجع الأصلي، وفيه تُحسب نقاط مسابقة الجزر كما هي. اللوحة لا تقرأ منه ولا تحتاج مشاركته.', data: 'صفٌّ جديد في ورقة التسجيلات' },
  { k: 'bridge', name: 'جسر Apps Script', small: 'سطرٌ واحد جديد', who: 'يضيفه أ. مروان', when: 'بعد الحفظ مباشرة', head: 'يرسل نسخةً من التسجيل إلى اللجنة', body: 'السطر الوحيد الجديد في شيفرة مروان: qcForward(record). يحوّل أسماء السور إلى أرقام و«لم يسمع» إلى صفر، ثم يرسل. وإن فشل الإرسال لا يتعطّل شيء.', data: 'qcForward → qc_ingest' },
  { k: 'db', name: 'قاعدة اللجنة', small: 'Supabase', who: 'اللجنة القرآنية', when: 'أقل من ثانية', head: 'تتحقّق من الرمز السري وتحفظ النسخة', body: 'لا تقبل إلا ما جاء بالرمز السري، ولا تكرّر التسجيل إذا أُرسل مرتين، ثم تبثّ إشعار «وصل جديد» بلا بيانات.', data: 'تسجيلٌ محفوظ + إشعارٌ فوري' },
  { k: 'board', name: 'لوحة اللجنة', small: 'تتحدّث فورًا', who: 'مسؤول اللجنة والضيوف', when: 'خلال ثانية', head: 'يظهر التسجيل ويُعاد حساب حال الطالب', body: 'تجلب اللوحة الجديد برمز صاحبها، فيظهر في «آخر التسجيلات»، ويتحرّك مسار هدف الطالب، وتتحدّث التنبيهات والتقارير.', data: 'أحمد علي بلال: أنجز ٢٢٪ من هدفه' },
];

const icons = ['teacher','site','sheet','bridge','db','board'];
const pos = icons.map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [210 + 170 * Math.cos(a), 210 + 170 * Math.sin(a)]; });
document.querySelector('.hero').insertAdjacentHTML('beforeend', `<div class="hero-art" aria-hidden="true"><svg viewBox="0 0 420 420">
  <circle class="pulse" cx="210" cy="210" r="120" stroke-width="1.5"/><circle class="pulse p2" cx="210" cy="210" r="120" stroke-width="1.5"/>
  <circle class="ring-l" cx="210" cy="210" r="170"/><circle class="ring-l" cx="210" cy="210" r="96" style="stroke-dasharray:2 5"/>
  <circle class="travel" r="6" fill="var(--gold)"/>
  <g class="orbit">${pos.map(([x, y], i) => `<g transform="translate(${x - 27} ${y - 27})"><g class="sat"><rect width="54" height="54" rx="16" fill="var(--surface)" stroke="${i === 5 ? 'var(--gold)' : 'var(--line-2)'}" stroke-width="1.5"/><g transform="translate(13 13) scale(1.17)" stroke="${i === 5 ? 'var(--gold)' : 'var(--teal-l)'}">${I[icons[i]].replace('<svg viewBox="0 0 24 24"', '<svg width="24" height="24" viewBox="0 0 24 24"')}</g></g></g>`).join('')}</g>
  <image href="${document.documentElement.dataset.theme === 'dark' ? '../assets/riyadah-mark-dark.svg' : '../assets/riyadah-mark.svg'}" x="150" y="155" width="120" height="110"/>
</svg></div>`);

const row = $('#flowRow');
row.innerHTML = '<div class="rail" id="rail"></div>' + ST.map((s, i) => `<button class="node${i === 5 ? ' goal' : ''}" role="listitem" data-i="${i}"><span class="ic">${I[s.k]}</span><b>${s.name}</b><small>${s.small}</small></button>`).join('');
function card(i) {
  const s = ST[i];
  $$('.node').forEach((n, j) => n.classList.toggle('sel', j === i));
  $('#stationCard').outerHTML = `<article class="station-card" id="stationCard" aria-live="polite"><div><p class="kicker" style="font-size:13px">المحطة ${fmtN(i + 1)} من ٦</p><h3>${s.head}</h3><p>${esc(s.body)}</p></div>
    <dl><dt>المسؤول</dt><dd>${s.who}</dd><dt>الزمن</dt><dd>${s.when}</dd><dt>ما يخرج منها</dt><dd>${esc(s.data)}</dd></dl></article>`;
}
row.onclick = (e) => { const b = e.target.closest('.node'); if (b) { card(+b.dataset.i); blip(520, .08, .03); } };
card(0);

let playing = false;
$('#play').onclick = async () => {
  if (playing) return; playing = true; $('#play').disabled = true;
  const nodes = $$('.node'), pk = $('#packet'), wrap = $('.flow-wrap').getBoundingClientRect();
  nodes.forEach((n) => n.classList.remove('lit', 'done'));
  const t0 = performance.now(); let raf;
  const tick = () => { $('#clock').textContent = fmt1((performance.now() - t0) / 1000 * .45); raf = requestAnimationFrame(tick); }; tick();
  const place = (n) => { const r = n.querySelector('.ic').getBoundingClientRect(); return [r.left + r.width / 2 - wrap.left, r.top - wrap.top - 46]; };
  pk.classList.add('show');
  for (let i = 0; i < nodes.length; i++) {
    const [x, y] = place(nodes[i]);
    pk.style.transform = `translate(${x - pk.offsetWidth / 2}px, ${y}px) scale(1)`;
        $('#rail').style.width = `${(i / (nodes.length - 1)) * 84}%`;
    await new Promise((r) => setTimeout(r, i ? 820 : 420));
    nodes.forEach((n, j) => n.classList.toggle('lit', j === i));
    if (i) nodes[i - 1].classList.add('done');
    card(i); blip(520 + i * 70);
    await new Promise((r) => setTimeout(r, 700));
  }
  nodes.at(-1).classList.add('done');
  cancelAnimationFrame(raf); blip(990, .2, .045);
  setTimeout(() => pk.classList.remove('show'), 900);
  playing = false; $('#play').disabled = false; $('#play').textContent = 'أعد التشغيل';
};

// ======================= ٢ الخطوات =======================
const codeBlock = (s) => `<div class="code"><button type="button" data-copy>انسخ</button><pre style="margin:0;white-space:pre-wrap">${s}</pre></div>`;
const STEPS = [
  { t: 'يضيف ملف الجسر', who: 'أ. مروان', d: 'في محرّر Apps Script يُنشئ ملفًّا جديدًا باسم <code>qc-bridge.gs</code>، ويلصق فيه محتوى الملف الجاهز. لا يُعدَّل أي ملفٍّ قائم.',
    x: `<div class="mock"><div class="bar"><i></i><i></i><i></i> Apps Script — Files</div><div class="in"><div>📄 Code.gs</div><div>📄 …</div><div style="color:var(--primary);font-weight:700">＋ qc-bridge.gs  ← جديد</div></div></div>` },
  { t: 'يحفظ الرمز السري', who: 'أ. مروان', d: 'من «إعدادات المشروع» ثم «خصائص النص البرمجي» يضيف خاصيّةً اسمها <code>QC_SECRET</code>، وقيمتها الرمز الذي يُسلَّم له يدًا بيد. لا يُكتب الرمز في الشيفرة أبدًا.',
    x: `<div class="mock"><div class="bar"><i></i><i></i><i></i> Script properties</div><div class="in"><div class="kv"><code>QC_SECRET</code><span class="muted">•••••••••••••••• (يُسلَّم في الاجتماع)</span></div></div></div>` },
  { t: 'يطابق أسماء الأعمدة', who: 'أ. مروان + أ. محمد', d: 'في رأس الملف خريطةٌ اسمها <code>QC_MAP</code>؛ يُكتب فيها اسم ورقة التسجيلات واسم كل عمود كما هو في الشيت.',
    x: codeBlock(`<span class="k">const</span> QC_MAP = {\n  sheetName: <span class="s">'التسجيلات'</span>,\n  date: <span class="s">'التاريخ'</span>,  grade: <span class="s">'الحلقة'</span>,  student: <span class="s">'الطالب'</span>,\n  hifzFromSurah: <span class="s">'…'</span>, hifzScore: <span class="s">'…'</span>, <span class="c">// وهكذا بقية الأعمدة</span>\n};`) },
  { t: 'يضيف سطر الإرسال', who: 'أ. مروان', d: 'في الدالة التي تحفظ التسجيل في الشيت، <b>بعد</b> سطر الحفظ مباشرة، يضيف سطرًا واحدًا. هذا هو التعديل الوحيد في شيفرته القائمة.',
    x: codeBlock(`sheet.appendRow(row);          <span class="c">// سطر الحفظ الموجود</span>\n<span class="k">qcForward</span>(record);            <span class="c">// ← السطر الجديد الوحيد</span>`) },
  { t: 'الحذف والتعديل', who: 'أ. مروان', d: 'إن كان في موقعه حذفٌ للتسجيل أضاف بعده <code>qcDelete(id)</code>. أما التعديل فيمرّ بـ <code>qcForward</code> نفسها، فيُحدِّث النسخة ولا يكرّرها.',
    x: codeBlock(`<span class="k">deleteRow</span>(id);  <span class="k">qcDelete</span>(id);   <span class="c">// عند الحذف</span>\n<span class="k">updateRow</span>(rec); <span class="k">qcForward</span>(rec); <span class="c">// عند التعديل: لا تكرار</span>`) },
  { t: 'يعيد نشر Apps Script', who: 'أ. مروان', d: '«نشر» ثم «إدارة عمليات النشر» ثم تعديل النشر الحالي إلى «نسخة جديدة»، فيبقى رابط موقعه كما هو ويعمل بالتعديل.',
    x: `<div class="mock"><div class="bar"><i></i><i></i><i></i> Deploy → Manage deployments</div><div class="in"><div>Version: <b>New version</b></div><div class="muted">الرابط لا يتغيّر</div></div></div>` },
  { t: 'ينقل التسجيلات السابقة', who: 'أ. مروان', d: 'يشغّل الدالة <code>qcBackfill()</code> مرةً واحدة من المحرّر، ويوافق على صلاحية الاتصال بخدمة خارجية حين تُطلب. يمكن تكرارها بلا ضرر.',
    x: codeBlock(`<span class="k">qcBackfill</span>();   <span class="c">// ▶ تشغيل — مرةً واحدة</span>\n<span class="c">// السجل: أُرسل ١٢٤٠ تسجيلًا</span>`) },
  { t: 'احتياطٌ كل عشر دقائق (اختياري)', who: 'أ. مروان', d: 'مشغّلٌ زمني يشغّل <code>qcSyncRecent()</code> كل عشر دقائق؛ فإن تعثّر إرسالٌ لحظي استُدرك وحده.',
    x: `<div class="mock"><div class="bar"><i></i><i></i><i></i> Triggers → Add trigger</div><div class="in"><div class="kv"><span>الدالة</span><code>qcSyncRecent</code></div><div class="kv"><span>النوع</span><span>Time-driven، كل ١٠ دقائق</span></div></div></div>` },
];
let stepDone = LS.get('qc.meet.steps', []), cur = 0;
function drawSteps() {
  $('#sList').innerHTML = STEPS.map((s, i) => `<li><button type="button" data-s="${i}" class="${stepDone.includes(i) ? 'ok' : ''}" ${i === cur ? 'aria-current="step"' : ''}><span class="n">${stepDone.includes(i) ? '✓' : fmtN(i + 1)}</span><span class="t">${s.t}</span></button></li>`).join('');
  const s = STEPS[cur];
  $('#sBody').outerHTML = `<div class="s-body" id="sBody"><span class="who">الخطوة ${fmtN(cur + 1)} من ٨ — ${s.who}</span><h3>${s.t}</h3><p style="margin:0;color:var(--ink-2);line-height:1.9">${s.d}</p>${s.x}
    <div class="s-nav"><label class="donebox"><input type="checkbox" id="dn" ${stepDone.includes(cur) ? 'checked' : ''}> تمّت هذه الخطوة</label>
    <span><button class="btn ghost sm" id="prev" ${cur ? '' : 'disabled'}>السابقة</button> <button class="btn sm" id="next" ${cur < 7 ? '' : 'disabled'}>التالية</button></span></div></div>`;
  const n = stepDone.length; $('#ringTxt').textContent = `${fmtN(n)} / ٨`; $('#ringFg').style.strokeDashoffset = 113.1 * (1 - n / 8);
  $('#dn').onchange = (e) => { stepDone = e.target.checked ? [...new Set([...stepDone, cur])] : stepDone.filter((x) => x !== cur); LS.set('qc.meet.steps', stepDone); if (e.target.checked) { blip(880); if (cur < 7) cur++; } drawSteps(); };
  $('#prev').onclick = () => { cur--; drawSteps(); }; $('#next').onclick = () => { cur++; drawSteps(); };
  $$('[data-copy]').forEach((b) => (b.onclick = () => navigator.clipboard?.writeText(b.nextElementSibling.innerText).then(() => toast('نُسخت الشيفرة'))));
}
$('#sList').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { cur = +b.dataset.s; drawSteps(); } };
drawSteps();

// ======================= ٣ القرارات =======================
const DEC = [
  { id: 'save', q: 'أين تُحفظ التسجيلات في شيفرة الموقع؟', why: 'نحتاج اسم الدالة التي تكتب في الشيت، لنضع سطر الإرسال بعدها.', mini: 'doPost(e) → saveRecord(data) → sheet.appendRow(row)',
    o: [['دالة واحدة للحفظ', 'يُضاف السطر بعدها مرةً واحدة', true], ['أكثر من دالة (تسجيل وسريع)', 'يُضاف السطر بعد كلٍّ منها'], ['نفتح الشيفرة معًا الآن', 'نحدّد المكان في الاجتماع']] },
  { id: 'surah', q: 'كيف تُحفظ السورة في الشيت؟', why: 'الجسر يفهم الاسم والرقم، والتحقّق بصفٍّ حقيقي أسلم.',
    o: [['باسمها', 'مثل: البروج', true], ['برقمها', 'مثل: ٨٥'], ['السورة والآيات في خانةٍ واحدة', 'نضبط الخريطة لتفصلهما']] },
  { id: 'id', q: 'هل لكل تسجيلٍ معرّفٌ فريد؟', why: 'به يُعرف التسجيل إذا عُدّل أو حُذف، فلا يتكرّر في اللوحة.',
    o: [['نعم، عمود معرّف', 'الأفضل', true], ['لا، نعتمد التاريخ والحلقة والطالب', 'يكفي ما دام للطالب تسجيلٌ واحد في اليوم'], ['نضيف عمود معرّف الآن', 'تغييرٌ صغير في الشيت']] },
  { id: 'qaida', q: 'القاعدة النورانية لحلقة أولى', why: 'نموذج أولى اليوم سورةٌ وآية، وأولى تقرأ القاعدة.',
    o: [['حقلان لأولى: من صفحة وإلى صفحة', 'بالدرجات نفسها', true], ['تبقى أولى على النموذج الحالي', 'تُتابَع بالحضور والدرجات فقط'], ['نؤجّلها أسبوعًا', '']] },
  { id: 'names', q: 'قائمة طلاب رابع', why: 'في موقع الحلقة ٢٥ اسمًا، والمعتمد عند اللجنة ٢٣. والاسم المختلف إملاءً يُنشئ طالبًا جديدًا في اللوحة.',
    o: [['نعتمد قائمة اللجنة ونحذف الاسمين', '', true], ['الأسماء الـ٢٥ صحيحة', 'تُحدَّث قائمة اللجنة'], ['نراجعها بالأسماء الآن', '']] },
  { id: 'twenty', q: 'درجة ٢٠ في نموذج الحفظ', why: 'اللوحة لا تحتسب الحفظ نحو الهدف إلا بـ٢٥ فأكثر.',
    o: [['تبقى، وتعني «يُعيد»', 'تُسجَّل ولا تُحتسب', true], ['تُحذف من النموذج', 'يبقى ٣٠ و٢٥ و«لم يسمع»'], ['تُحتسب كـ٢٥', 'لا يُنصح به']] },
  { id: 'rule', q: 'معيار التسميع تحت خانة الدرجة', why: 'الخطأ (تلقين الآية) خطآن والثالث يُعيد، والتنبيه تنبيهان والثالث يُعيد.',
    o: [['يُعرض للمعلّم تحت الخانة', 'سطرٌ واحد صغير', true], ['يكفي أن يعرفه المعلّمون', ''], ['يُعرض في صفحةٍ مستقلة', '']] },
];
let dec = LS.get('qc.meet.dec', {});
function drawDec() {
  $('#decks').innerHTML = DEC.map((d, i) => `<article class="deck ${dec[d.id] != null ? 'set' : ''}"><span class="muted small">القرار ${fmtN(i + 1)}</span><div class="q">${d.q}</div><p class="why">${d.why}</p>${d.mini ? `<div class="mini mono">${esc(d.mini)}</div>` : ''}
    <div class="opts">${d.o.map(([t, s, rec], j) => `<button type="button" class="opt${rec ? ' rec' : ''}" data-d="${d.id}" data-j="${j}" aria-pressed="${dec[d.id] === j}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`).join('')}</div></article>`).join('');
  const n = Object.keys(dec).length;
  $('#summary').innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h3 style="margin:0;font:700 18px var(--display)">ما حُسم: ${fmtN(n)} من ٧</h3><button class="btn sm" id="copyDec" ${n ? '' : 'disabled'}>انسخ القرارات لواتساب</button></div>
    ${n ? `<ol>${DEC.filter((d) => dec[d.id] != null).map((d) => `<li>${d.q.replace('؟', '')}: <b>${d.o[dec[d.id]][0]}</b></li>`).join('')}</ol>` : '<p class="muted" style="margin:0">اختر جوابًا في أي بطاقة ليظهر هنا.</p>'}`;
  const cp = $('#copyDec'); if (cp) cp.onclick = () => {
    const txt = ['*قرارات اجتماع ربط موقع الحلقة بلوحة اللجنة* 📌', '', ...DEC.filter((d) => dec[d.id] != null).map((d, i) => `${i + 1}. ${d.q.replace('؟', '')}: ${d.o[dec[d.id]][0]}`), '', 'اللجنة القرآنية — فريق ريادة التطوعي 💙'].join('\n');
    navigator.clipboard?.writeText(txt).then(() => toast('نُسخت القرارات'));
  };
}
$('#decks').onclick = (e) => { const b = e.target.closest('.opt'); if (!b) return; dec[b.dataset.d] = +b.dataset.j; LS.set('qc.meet.dec', dec); blip(760, .08, .035); drawDec(); };
drawDec();

// ======================= ٤ التجربة الحيّة =======================
const CHECKS = [
  ['arrive', 'وصل التسجيل خلال ثوانٍ', 'وعلامة «مباشر» خضراء', true],
  ['range', 'السورة والآيات كما أُدخلت', 'تحوّلت أسماء السور إلى مواضعها الصحيحة', true],
  ['score', 'الدرجة صحيحة', '«لم يسمع» صفر، و«لا يوجد» عذرٌ لا يُحسب', true],
  ['points', 'سماع الشيخ والحقيبة في النقاط', '٢٠ و١٠ كما في موقع الحلقة', true],
  ['dup', 'التعديل يُحدِّث ولا يكرّر', 'عدّل التسجيل نفسه في موقع الحلقة', false],
  ['del', 'الحذف يُزيل التسجيل', 'إن كان في الموقع حذف', false],
  ['back', 'نُقلت التسجيلات السابقة', 'عددها في اللوحة يطابق صفوف الشيت', false],
  ['clean', 'حُذفت تسجيلات التجربة', 'من الموقعين', false],
];
let ck = LS.get('qc.meet.ck', {});
function drawChecks(hit) {
  $('#checks').innerHTML = CHECKS.map(([k, t, s, auto]) => `<li class="${hit === k ? 'auto-hit' : ''}"><label><input type="checkbox" data-k="${k}" ${ck[k] ? 'checked' : ''}><span><b>${t}</b>${auto ? ' <span class="badge-warn">تلقائي</span>' : ''}<small>${s}</small></span></label></li>`).join('');
}
$('#checks').onchange = (e) => { ck[e.target.dataset.k] = e.target.checked; LS.set('qc.meet.ck', ck); };
const autoCheck = (k) => { if (ck[k]) return; ck[k] = true; LS.set('qc.meet.ck', ck); drawChecks(k); blip(990, .14, .04); };
drawChecks();

let code = store.get(), since = null, offset = 0, seen = new Set(), unsub = null;
function liveState(on, who = '') {
  const d = $('#liveDot'); d.classList.toggle('on', on); d.lastElementChild.textContent = on ? 'مباشر' : 'غير متصل';
  $('#liveWho').textContent = who;
}
async function connect() {
  try {
    const me = code && (await api.whoami(code));
    if (!me || !['admin', 'viewer'].includes(me.role)) { $('#gateMini').hidden = false; liveState(false); return; }
    $('#gateMini').hidden = true;
    const snap = await api.snapshot(code);
    offset = Date.parse(snap.server_time) - Date.now();
    since = snap.server_time; snap.records.forEach((r) => seen.add(r.id));
    liveState(false, `متصل باسم: ${me.label}`);
    unsub?.(); unsub = onLive(pull, (st) => liveState(st === 'SUBSCRIBED', `متصل باسم: ${me.label}`));
  } catch { $('#gateMini').hidden = false; liveState(false); }
}
async function pull() {
  const snap = await api.snapshot(code, since); since = snap.server_time; offset = Date.parse(snap.server_time) - Date.now();
  for (const r of snap.records) { const isNew = !seen.has(r.id); seen.add(r.id); show(r, isNew); }
}
function show(r, isNew) {
  const lat = Math.max(0, (Date.now() + offset - Date.parse(r.updated_at)) / 1000);
  $('#lat').textContent = `${fmt1(lat)} ث`;
  const ul = $('#liveFeed'); $('.empty-row', ul)?.remove();
  const id = `r-${r.id}`; const exists = document.getElementById(id);
  const html = `<li id="${id}" class="new"><b>${esc(r.student_name)}</b><span class="score">${fmtN(recPoints(r))} نقطة</span>
    <span class="meta">${GRADES[r.grade].name}، ${r.hifz_from_s ? 'حفظ ' + esc(describeRange(Q, r.hifz_from_s, r.hifz_from_a, r.hifz_to_s, r.hifz_to_a)) : 'بلا حفظ'} — الدرجة ${r.hifz_score == null ? (r.hifz_none ? 'لا يوجد' : '—') : r.hifz_score === 0 ? 'لم يسمع' : fmtN(r.hifz_score)}، سماع الشيخ ${r.listened ? 'نعم' : 'لا'}، الحقيبة ${r.bag ? 'نعم' : 'لا'}${isNew ? '' : ' — <b>حُدِّث دون تكرار</b>'}</span></li>`;
  if (exists) exists.outerHTML = html; else ul.insertAdjacentHTML('afterbegin', html);
  blip(isNew ? 784 : 660);
  if (lat < 15) autoCheck('arrive');
  if (r.hifz_from_s && r.hifz_to_s) autoCheck('range');
  if (r.hifz_score != null || r.hifz_none) autoCheck('score');
  if (r.listened != null || r.bag != null) autoCheck('points');
  if (!isNew) autoCheck('dup');
}
$('#admGo').onclick = () => { code = $('#adm').value.trim().toUpperCase(); store.set(code); connect(); };
connect();

// تجربة ذاتية: الصفحة ترسل كما يرسل الجسر (الرمز لا يُحفظ)
let testId = null;
async function fire(again) {
  const secret = $('#sec').value.trim(); if (!secret) { toast('اكتب الرمز السري للجسر'); return; }
  testId = again && testId ? testId : 'MEET-TEST-' + Date.now();
  const rec = { id: testId, date: todayISO(), grade: 4, student: 'أحمد علي بلال', hifz_from_s: 114, hifz_from_a: 1, hifz_to_s: 114, hifz_to_a: 6, hifz_score: again ? 25 : 30, mur_from_s: 113, mur_from_a: 1, mur_to_s: 113, mur_to_a: 5, mur_score: 25, listened: true, bag: true, teacher: 'تجربة الاجتماع' };
  const { error } = await sb.rpc('qc_ingest', { p_secret: secret, p_recs: [rec] });
  if (error) { toast(/unauthorized/.test(error.message) ? 'الرمز السري غير صحيح' : 'تعذّر الإرسال'); return; }
  toast(again ? 'أُرسل التسجيل نفسه مرةً ثانية' : 'أُرسل؛ راقب وصوله'); $('#fireAgain').disabled = false; $('#wipe').disabled = false;
}
$('#fire').onclick = () => fire(false);
$('#fireAgain').onclick = () => fire(true);
$('#wipe').onclick = async () => {
  const { error } = await sb.rpc('qc_ingest_delete', { p_secret: $('#sec').value.trim(), p_source_id: testId });
  if (error) { toast('تعذّر الحذف'); return; }
  $$('#liveFeed li').forEach((li) => { if (li.textContent.includes('أحمد علي بلال')) li.remove(); });
  autoCheck('del'); autoCheck('clean'); toast('حُذف تسجيل التجربة'); $('#wipe').disabled = true; $('#fireAgain').disabled = true;
};
