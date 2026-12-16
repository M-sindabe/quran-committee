// محرّك القياس: يحكم على الطالب بمقارنة ما أنجزه بما يُنتظر منه حتى اليوم، بأيام الدراسة الفعلية.
// الأصل في METHOD.md — أي تعديل هنا يُوثَّق هناك.
import { merge, intersect, wordsOf, ayahsOf, recInterval } from './quran.js';
import { DEFAULT_THRESHOLDS, POINTS } from './config.js';
import { fmtN } from './quran.js';

// ---------- التواريخ (نصوص YYYY-MM-DD بتوقيت الرياض) ----------
export function todayISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
}
export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function weekday(iso) { return new Date(iso + 'T00:00:00Z').getUTCDay(); } // ٠ = الأحد
export function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 864e5); }
export function eachDay(from, to, fn) { for (let d = from; d <= to; d = addDays(d, 1)) fn(d); }

export function goalWindow(goal) {
  return { start: goal.start_date, end: addDays(goal.start_date, goal.weeks * 7 - 1) };
}

// ---------- سياق الحساب ----------
// records: كل التسجيلات؛ يُبنى منها فهرس أيام انعقاد كل حلقة وفهرس تسجيلات كل طالب.
export function buildContext({ Q, records, students, goals, off_days, settings, today }) {
  const th = { ...DEFAULT_THRESHOLDS, ...(settings?.thresholds || {}) };
  const off = new Set((off_days || []).map((o) => o.day));
  const gradeDays = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set() };
  const byStudent = new Map();
  for (const r of records) {
    gradeDays[r.grade]?.add(r.rec_date);
    if (!r.student_id) continue;
    if (!byStudent.has(r.student_id)) byStudent.set(r.student_id, []);
    byStudent.get(r.student_id).push(r);
  }
  for (const list of byStudent.values()) list.sort((a, b) => (a.rec_date < b.rec_date ? -1 : a.rec_date > b.rec_date ? 1 : a.id - b.id));
  const goalBy = new Map();
  for (const g of goals || []) if (g.active) goalBy.set(g.student_id, g);
  return { Q, th, off, gradeDays, byStudent, goalBy, students, today: today || todayISO() };
}

export const recPoints = (r) =>
  (r.hifz_score || 0) + (r.mur_score || 0) + (r.listened ? POINTS.listened : 0) + (r.bag ? POINTS.bag : 0);

// ---------- هدف الطالب إلى وحدات قابلة للقياس ----------
export function goalTarget(goal, Q) {
  if (!goal) return null;
  if (goal.goal_type === 'range') {
    const iv = recInterval(Q, goal.from_s, goal.from_a, goal.to_s, goal.to_a);
    if (!iv) return null;
    const intervals = [iv];
    return { kind: 'ayah', intervals, units: wordsOf(Q, intervals), ayahs: ayahsOf(intervals) };
  }
  if (goal.goal_type === 'juz') {
    const list = (goal.juz_list || []).filter((j) => j >= 1 && j <= 30);
    if (!list.length) return null;
    const intervals = merge(list.map((j) => Q.juzRange(j)));
    return { kind: 'ayah', intervals, units: wordsOf(Q, intervals), ayahs: ayahsOf(intervals) };
  }
  if (goal.goal_type === 'pages') {
    const p = Number(goal.pages);
    if (!(p > 0)) return null;
    return { kind: 'free', units: p * Q.wpp, pages: p };
  }
  if (goal.goal_type === 'qaida') {
    const a = goal.qaida_from, b = goal.qaida_to;
    if (!a || !b || b < a) return null;
    return { kind: 'qaida', from: a, to: b, units: b - a + 1 };
  }
  return null;
}

// ---------- أيام الدراسة ----------
// يومٌ دراسي = من أيام الأسبوع المعتمدة، وليس إجازة، وانعقدت فيه الحلقة (سُجِّل فيه لطلابها شيء).
// الأيام القادمة تُحسب بالتقويم وحده لأنها لم تنعقد بعد.
function studyDays(ctx, grade, start, end, excused) {
  const { th, off, gradeDays, today } = ctx;
  const W = new Set(th.study_weekdays);
  const held = gradeDays[grade] || new Set();
  const past = [], future = [];
  eachDay(start, end, (d) => {
    if (!W.has(weekday(d)) || off.has(d)) return;
    if (d < today || (d === today && held.has(d))) {
      if (held.has(d) && !excused.has(d)) past.push(d);
    } else future.push(d);
  });
  return { past, future };
}

// ---------- تقييم الطالب ----------
export function evaluate(ctx, student) {
  const { Q, th } = ctx;
  const goal = ctx.goalBy.get(student.id);
  const recs = ctx.byStudent.get(student.id) || [];
  const base = { student, goal, recs, review: reviewStats(recs, th) };
  if (!goal) return { ...base, status: 'nogoal' };
  const target = goalTarget(goal, Q);
  if (!target || !target.units) return { ...base, status: 'nogoal', invalid: true };

  const { start, end } = goalWindow(goal);
  const upTo = ctx.today < end ? ctx.today : end;
  const inWin = recs.filter((r) => r.rec_date >= start && r.rec_date <= upTo);
  // «لا يوجد» في الحفظ = يومٌ لا يُطالَب فيه الطالب بجديد (عذرٌ مسجَّل)
  const excused = new Set(inWin.filter((r) => r.hifz_none && r.hifz_score == null).map((r) => r.rec_date));
  const { past, future } = studyDays(ctx, student.grade, start, end, excused);
  const elapsed = past.length, remaining = future.length, total = elapsed + remaining;

  // المنجز: ما سُمِّع حفظًا جديدًا بدرجةٍ مقبولة، بلا تكرار، داخل حدود الهدف
  const ok = inWin.filter((r) => (r.hifz_score ?? -1) >= th.accept_score);
  let done = 0;
  const gainByDay = new Map();
  if (target.kind === 'qaida') {
    const pages = new Set();
    for (const r of inWin) {
      if ((r.qaida_score ?? -1) < th.accept_score || !r.qaida_from_page) continue;
      const a = Math.min(r.qaida_from_page, r.qaida_to_page || r.qaida_from_page);
      const b = Math.max(r.qaida_from_page, r.qaida_to_page || r.qaida_from_page);
      let gain = 0;
      for (let p = Math.max(a, target.from); p <= Math.min(b, target.to); p++) if (!pages.has(p)) { pages.add(p); gain++; }
      gainByDay.set(r.rec_date, (gainByDay.get(r.rec_date) || 0) + gain);
    }
    done = pages.size;
  } else {
    let covered = [];
    for (const r of ok) {
      const iv = recInterval(Q, r.hifz_from_s, r.hifz_from_a, r.hifz_to_s, r.hifz_to_a);
      if (!iv) continue;
      const before = target.kind === 'ayah' ? wordsOf(Q, intersect(covered, target.intervals)) : wordsOf(Q, covered);
      covered = merge([...covered, iv]);
      const after = target.kind === 'ayah' ? wordsOf(Q, intersect(covered, target.intervals)) : wordsOf(Q, covered);
      gainByDay.set(r.rec_date, (gainByDay.get(r.rec_date) || 0) + (after - before));
    }
    done = target.kind === 'ayah' ? wordsOf(Q, intersect(covered, target.intervals)) : Math.min(wordsOf(Q, covered), target.units);
    base.covered = covered;
  }

  const A = Math.min(1, done / target.units);
  const E = total ? elapsed / total : 0;
  const gap = (A - E) * 100;

  // الإيقاع الأخير: متوسط ما يُنجز في آخر N يومًا دراسيًّا
  const win = past.slice(-th.pace_window_days);
  const recent = win.reduce((t, d) => t + (gainByDay.get(d) || 0), 0);
  const pace = win.length ? recent / win.length : 0;
  const left = Math.max(0, target.units - done);
  const required = remaining ? left / remaining : Infinity;

  const grace = elapsed < Math.max(th.grace_min_days, Math.ceil(th.grace_ratio * total));
  const ended = ctx.today > end;
  const risk = !grace && left > 0 && remaining > 0 && (pace === 0 || required > th.feasibility_factor * pace);

  let status, reason;
  if (A >= 1) { status = 'done'; reason = 'أتمّ مقدار الهدف كاملًا'; }
  else if (ended) { status = 'behind'; reason = 'انتهت مدة الهدف قبل إتمامه'; }
  else if (grace) { status = 'start'; reason = 'الأيام الأولى من الهدف؛ لا يُحكم بعد'; }
  else if (gap >= th.ahead_pp) { status = 'ahead'; reason = `يسبق المطلوب بـ${fmtN(Math.round(gap))} نقطة`; }
  else if (gap <= -th.behind_pp) { status = 'behind'; reason = `يتأخّر عن المطلوب بـ${fmtN(Math.round(-gap))} نقطة`; }
  else if (risk) { status = 'behind'; reason = 'إيقاعه الحالي لا يكفي لإتمام الهدف في موعده'; }
  else { status = 'ontrack'; reason = 'يسير على قدر المطلوب'; }

  return {
    ...base, status, reason, target, start, end, ended,
    A, E, gap, elapsed, remaining, total, done, left, pace, required, risk,
    gainByDay, past,
  };
}

// متوسط المراجعة ونسبة القبول فيها؛ تُرفع شارة إن ضعفت المراجعة
export function reviewStats(recs, th) {
  const s = recs.filter((r) => r.mur_score != null && !r.mur_none).slice(-th.pace_window_days * 2);
  if (!s.length) return { avg: null, n: 0, warn: false };
  const avg = s.reduce((t, r) => t + r.mur_score, 0) / s.length;
  return { avg, n: s.length, warn: s.length >= 3 && avg < th.accept_score };
}

// ---------- ملخّص مدة (للتقارير) ----------
export function summarize(ctx, student, from, to) {
  const { Q, th } = ctx;
  const recs = (ctx.byStudent.get(student.id) || []).filter((r) => r.rec_date >= from && r.rec_date <= to);
  const days = new Set(recs.map((r) => r.rec_date)).size;
  const held = [...(ctx.gradeDays[student.grade] || [])].filter((d) => d >= from && d <= to && !ctx.off.has(d)).length;
  const hifz = recs.filter((r) => r.hifz_score != null);
  const hifzOk = hifz.filter((r) => r.hifz_score >= th.accept_score);
  const mur = recs.filter((r) => r.mur_score != null);
  const murOk = mur.filter((r) => r.mur_score >= th.accept_score);
  let covered = [];
  for (const r of hifzOk) { const iv = recInterval(Q, r.hifz_from_s, r.hifz_from_a, r.hifz_to_s, r.hifz_to_a); if (iv) covered = merge([...covered, iv]); }
  let murCov = [];
  for (const r of murOk) { const iv = recInterval(Q, r.mur_from_s, r.mur_from_a, r.mur_to_s, r.mur_to_a); if (iv) murCov = merge([...murCov, iv]); }
  const points = recs.reduce((t, r) => t + recPoints(r), 0);
  const avg = (arr, k) => (arr.length ? arr.reduce((t, r) => t + r[k], 0) / arr.length : null);
  return {
    recs, days, held,
    hifzSessions: hifz.length, hifzOk: hifzOk.length, hifzMissed: hifz.filter((r) => r.hifz_score === 0).length,
    hifzAvg: avg(hifz, 'hifz_score'),
    newWords: wordsOf(Q, covered), newPages: wordsOf(Q, covered) / Q.wpp, newAyahs: ayahsOf(covered), covered,
    murSessions: mur.length, murOk: murOk.length, murAvg: avg(mur, 'mur_score'),
    murPages: wordsOf(Q, murCov) / Q.wpp,
    listened: recs.filter((r) => r.listened).length,
    bag: recs.filter((r) => r.bag).length,
    points, avgPoints: recs.length ? points / recs.length : null,
  };
}

export function tally(evals) {
  const t = { ahead: 0, ontrack: 0, behind: 0, start: 0, nogoal: 0 };
  for (const e of evals) t[e.status === 'done' ? 'ahead' : e.status]++;
  return t;
}
