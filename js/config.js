// إعدادات الاتصال بقاعدة البيانات — المفتاح العام آمن للنشر، فالجداول مقفلة ولا يُوصل إليها إلا برمز دخول.
export const SUPABASE_URL = 'https://encvbenitqtndipsihtb.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_TRfCKG1JVCh96SVeijZGjQ_XYuYYMAh';
export const LIVE_TOPIC = 'qc-live';

export const GRADES = {
  1: { name: 'أولى', full: 'الصف الأول', key: 'g1' },
  2: { name: 'ثاني', full: 'الصف الثاني', key: 'g2' },
  3: { name: 'ثالث', full: 'الصف الثالث', key: 'g3' },
  4: { name: 'رابع', full: 'الصف الرابع', key: 'g4' },
};

export const STATUS = {
  ahead:  { label: 'متقدّم',   icon: '★', cls: 'st-ahead' },
  ontrack:{ label: 'مستمرّ',   icon: '●', cls: 'st-ontrack' },
  behind: { label: 'متأخّر',   icon: '▼', cls: 'st-behind' },
  done:   { label: 'أتمّ الهدف', icon: '✔', cls: 'st-ahead' },
  start:  { label: 'في البداية', icon: '◌', cls: 'st-start' },
  nogoal: { label: 'بلا هدف',  icon: '–', cls: 'st-none' },
};

export const DEFAULT_THRESHOLDS = {
  ahead_pp: 10, behind_pp: 10, grace_ratio: 0.2, grace_min_days: 3,
  accept_score: 25, feasibility_factor: 1.5, pace_window_days: 10,
  study_weekdays: [0, 1, 2, 3, 4],
};

export const POINTS = { listened: 20, bag: 10 };
