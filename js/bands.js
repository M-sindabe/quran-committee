// الحدود المعتمدة لخطط الطلاب — قرّرها مسؤول اللجنة القرآنية (ديسمبر ٢٠٢٦).
// يستعملها نموذج الأهداف (ليحكم على الخطة قبل حفظها) ولوحة اللجنة (لتنبّه إلى ما خرج عنها).
import { recInterval, wordsOf, merge } from './quran.js';

export const SESSIONS_PER_WEEK = 5;

// الحفظ الجديد: أسطرٌ في الجلسة، لا يقلّ عنها ولا يزيد إلا استثناءً لطالبٍ بعينه
export const NEW_BAND = { 2: [3, 6], 3: [4, 8], 4: [5, 10] };

// المراجعة: لا تقلّ عن وجهين في الجلسة (الوجه الأيمن والأيسر)، من الثاني إلى الرابع
export const REVIEW_MIN = 2;

// الحلقة الأولى على القاعدة النورانية، فلها إرشادٌ لا حدٌّ ملزم
export const hasLimits = (grade) => grade >= 2 && grade <= 4;

const EXC = 'استثناء: ';
export const exceptionOf = (goal) => (goal?.note?.startsWith(EXC) ? goal.note.slice(EXC.length) : '');
export const exceptionNote = (reason) => (reason ? EXC + reason : null);

/** حمل الخطة في الجلسة ومقارنته بالحدّ المعتمد. يعيد null إن لم يكن للصف حدّ أو لم تكتمل الخطة. */
export function goalLoad(goal, grade, Q) {
  if (!goal || !hasLimits(grade) || !(goal.weeks >= 1)) return null;
  const sessions = goal.weeks * SESSIONS_PER_WEEK;
  let pages = 0;
  if (goal.goal_type === 'range') {
    const iv = recInterval(Q, goal.from_s, goal.from_a, goal.to_s, goal.to_a);
    pages = iv ? wordsOf(Q, [iv]) / Q.wpp : 0;
  } else if (goal.goal_type === 'pages') pages = Number(goal.pages) || 0;
  else if (goal.goal_type === 'juz') pages = wordsOf(Q, merge((goal.juz_list || []).map((j) => Q.juzRange(j)))) / Q.wpp;
  if (!pages) return null;
  if (goal.goal_type === 'juz') {
    const per = pages / sessions;
    return { kind: 'review', pages, per, min: REVIEW_MIN, verdict: per < REVIEW_MIN ? 'below' : 'ok' };
  }
  const per = (pages * 15) / sessions, band = NEW_BAND[grade];
  return { kind: 'new', pages, per, band, verdict: per < band[0] ? 'below' : per > band[1] ? 'above' : 'ok' };
}

/** متوسط ما يراجعه الطالب في الجلسة (بالأوجه) من تسجيلاته الأخيرة. */
export function reviewPages(recs, Q, last = 10) {
  const s = recs.filter((r) => r.mur_score != null && !r.mur_none && r.mur_from_s).slice(-last);
  if (!s.length) return null;
  const pages = s.map((r) => { const iv = recInterval(Q, r.mur_from_s, r.mur_from_a, r.mur_to_s, r.mur_to_a); return iv ? wordsOf(Q, [iv]) / Q.wpp : 0; });
  return { avg: pages.reduce((a, b) => a + b, 0) / pages.length, n: s.length };
}
