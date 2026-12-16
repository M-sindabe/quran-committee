// بيانات المصحف (رواية حفص، مصحف المدينة ٦٠٤ صفحات): عدد كلمات كل آية وصفحتها، وبدايات الأجزاء.
let Q = null;

export async function loadQuran(base = '') {
  if (Q) return Q;
  const res = await fetch(base + 'data/quran-meta.json');
  const d = await res.json();
  const start = [0];           // start[s] = الرقم العام لأول آية في السورة s
  const words = [0];           // words[g] = كلمات الآية ذات الرقم العام g
  const page = [0];
  let g = 1;
  d.surahs.forEach((s, i) => {
    start[i + 1] = g;
    s.w.forEach((w, k) => { words[g] = w; page[g] = s.p[k]; g++; });
  });
  const total = g - 1;
  const cum = new Float64Array(total + 1);
  for (let i = 1; i <= total; i++) cum[i] = cum[i - 1] + words[i];
  Q = {
    surahs: d.surahs, juz: d.juz, wpp: d.wordsPerPage, start, words, page, total, cum,
    name: (s) => d.surahs[s - 1]?.n ?? '',
    ayahs: (s) => d.surahs[s - 1]?.w.length ?? 0,
    gid: (s, a) => start[s] + a - 1,
    wordsIn: (lo, hi) => (hi < lo ? 0 : cum[hi] - cum[lo - 1]),
    juzRange: (j) => [d.juz[j - 1], j < 30 ? d.juz[j] - 1 : total],
    // يحوّل الرقم العام إلى [سورة، آية]
    locate: (gid) => {
      let lo = 1, hi = 114;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (start[m] <= gid) lo = m; else hi = m - 1; }
      return [lo, gid - start[lo] + 1];
    },
  };
  return Q;
}

// ---------- مجموعات المقاطع (فترات مدموجة من الأرقام العامة) ----------
export function merge(intervals) {
  const a = intervals.filter(Boolean).map(([x, y]) => (x <= y ? [x, y] : [y, x])).sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const iv of a) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1] + 1) last[1] = Math.max(last[1], iv[1]);
    else out.push([iv[0], iv[1]]);
  }
  return out;
}

export function intersect(a, b) {
  const out = []; let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    const lo = Math.max(a[i][0], b[j][0]), hi = Math.min(a[i][1], b[j][1]);
    if (lo <= hi) out.push([lo, hi]);
    if (a[i][1] < b[j][1]) i++; else j++;
  }
  return out;
}

export function wordsOf(Q, intervals) { return intervals.reduce((t, [lo, hi]) => t + Q.wordsIn(lo, hi), 0); }
export function ayahsOf(intervals) { return intervals.reduce((t, [lo, hi]) => t + hi - lo + 1, 0); }

// مقطع تسجيل (من سورة/آية إلى سورة/آية) إلى فترة عامة؛ يقبل الاتجاهين.
export function recInterval(Q, fs, fa, ts, ta) {
  if (!fs || !ts) return null;
  fa = fa || 1; ta = ta || Q.ayahs(ts);
  if (fs > 114 || ts > 114 || fa > Q.ayahs(fs) || ta > Q.ayahs(ts)) return null;
  const x = Q.gid(fs, fa), y = Q.gid(ts, ta);
  return x <= y ? [x, y] : [y, x];
}

export function describeRange(Q, fs, fa, ts, ta) {
  if (!fs) return '';
  const same = fs === ts;
  const a = `${Q.name(fs)} ${fmtN(fa || 1)}`;
  const b = same ? fmtN(ta || Q.ayahs(ts)) : `${Q.name(ts)} ${fmtN(ta || Q.ayahs(ts))}`;
  return `${a} – ${b}`;
}

const NF = new Intl.NumberFormat('ar-SA');
const NF1 = new Intl.NumberFormat('ar-SA', { maximumFractionDigits: 1 });
export const fmtN = (n) => NF.format(n);
export const fmt1 = (n) => NF1.format(n);
