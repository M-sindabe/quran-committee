/**
 * جسر «موقع الحلقة» ← «لوحة اللجنة القرآنية»
 * يُضاف هذا الملف إلى مشروع Apps Script الخاص بموقع مروان (ملفٌّ جديد بجانب Code.gs).
 *
 * الإعداد مرةً واحدة:
 *  1) من «إعدادات المشروع» ← «خصائص النص البرمجي» أضف خاصيّة اسمها QC_SECRET وقيمتها الرمز السري الذي يرسله لك محمد سندابي.
 *  2) في الدالة التي تحفظ التسجيل في الشيت، بعد سطر الحفظ مباشرة، أضف:  qcForward(record);
 *     حيث record هو الكائن الذي حُفظ (أو صفّه في الشيت بعد تحويله بـ qcFromRow).
 *  3) شغّل qcBackfill() مرةً واحدة يدويًّا لنقل التسجيلات السابقة.
 *  4) (اختياري) إذا كان الموقع يحذف تسجيلًا، فاستدعِ qcDelete(id) بعد الحذف.
 *
 * لا يغيّر هذا الجسر شيئًا في شيت مروان ولا في موقعه؛ يرسل نسخةً فقط.
 */

const QC_URL = 'https://encvbenitqtndipsihtb.supabase.co/rest/v1/rpc/';
const QC_KEY = 'sb_publishable_TRfCKG1JVCh96SVeijZGjQ_XYuYYMAh';

/** عدّل هذه الخريطة لتطابق أسماء أعمدة الشيت أو حقول الكائن في موقعك. */
const QC_MAP = {
  sheetName: 'التسجيلات',      // اسم ورقة التسجيلات
  id: 'id',                      // معرّف التسجيل الفريد (إن لم يوجد يُصنع من التاريخ والطالب)
  date: 'date',                  // التاريخ
  grade: 'grade',                // الحلقة: أولى/ثاني/ثالث/رابع أو 1..4
  student: 'student',            // اسم الطالب كما في القائمة
  hifzFromSurah: 'hifz_from_s', hifzFromAyah: 'hifz_from_a', hifzToSurah: 'hifz_to_s', hifzToAyah: 'hifz_to_a',
  hifzScore: 'hifz_score',       // 30 / 25 / 20 / «لم يسمع» / «لا يوجد»
  murFromSurah: 'mur_from_s', murFromAyah: 'mur_from_a', murToSurah: 'mur_to_s', murToAyah: 'mur_to_a',
  murScore: 'mur_score',
  listened: 'listened',          // سماع الشيخ: نعم/لا
  bag: 'bag',                    // إحضار الحقيبة: نعم/لا
  teacher: 'teacher',
};

const QC_GRADES = { 'أولى': 1, 'اولى': 1, 'ثاني': 2, 'ثانية': 2, 'ثالث': 3, 'ثالثة': 3, 'رابع': 4, 'رابعة': 4 };
const QC_SURAHS = ['الفاتحة','البقرة','آل عمران','النساء','المائدة','الأنعام','الأعراف','الأنفال','التوبة','يونس','هود','يوسف','الرعد','إبراهيم','الحجر','النحل','الإسراء','الكهف','مريم','طه','الأنبياء','الحج','المؤمنون','النور','الفرقان','الشعراء','النمل','القصص','العنكبوت','الروم','لقمان','السجدة','الأحزاب','سبأ','فاطر','يس','الصافات','ص','الزمر','غافر','فصلت','الشورى','الزخرف','الدخان','الجاثية','الأحقاف','محمد','الفتح','الحجرات','ق','الذاريات','الطور','النجم','القمر','الرحمن','الواقعة','الحديد','المجادلة','الحشر','الممتحنة','الصف','الجمعة','المنافقون','التغابن','الطلاق','التحريم','الملك','القلم','الحاقة','المعارج','نوح','الجن','المزمل','المدثر','القيامة','الإنسان','المرسلات','النبأ','النازعات','عبس','التكوير','الانفطار','المطففين','الانشقاق','البروج','الطارق','الأعلى','الغاشية','الفجر','البلد','الشمس','الليل','الضحى','الشرح','التين','العلق','القدر','البينة','الزلزلة','العاديات','القارعة','التكاثر','العصر','الهمزة','الفيل','قريش','الماعون','الكوثر','الكافرون','النصر','المسد','الإخلاص','الفلق','الناس'];

function qcNorm_(s) { return String(s || '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^سوره\s*/, '').replace(/\s+/g, ' ').trim(); }
function qcSurah_(v) {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (n >= 1 && n <= 114) return n;
  const k = qcNorm_(v);
  const i = QC_SURAHS.findIndex((s) => qcNorm_(s) === k);
  return i >= 0 ? i + 1 : null;
}
function qcNum_(v) { if (v === '' || v == null) return null; const n = Number(String(v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))); return isNaN(n) ? null : n; }
function qcBool_(v) { if (v === '' || v == null) return null; return v === true || /^(نعم|true|1|✅|yes)/i.test(String(v)); }
function qcScore_(v) {
  if (v === '' || v == null) return { score: null, none: false };
  const s = String(v);
  if (/لا يوجد|➖/.test(s)) return { score: null, none: true };
  if (/لم يسمع|❌/.test(s)) return { score: 0, none: false };
  const n = qcNum_(s); return { score: [0, 20, 25, 30].indexOf(n) >= 0 ? n : null, none: false };
}
function qcDate_(v) {
  const d = v instanceof Date ? v : new Date(v);
  return Utilities.formatDate(d, 'Asia/Riyadh', 'yyyy-MM-dd');
}

/** يحوّل تسجيلًا من موقعك إلى صيغة اللوحة */
function qcFromRecord(r) {
  const M = QC_MAP, g = r[M.grade];
  const grade = QC_GRADES[String(g).replace('حلقة', '').trim()] || qcNum_(g);
  const h = qcScore_(r[M.hifzScore]), m = qcScore_(r[M.murScore]);
  const date = qcDate_(r[M.date]);
  return {
    id: String(r[M.id] || (date + '|' + grade + '|' + r[M.student])),
    date: date, grade: grade, student: String(r[M.student] || '').trim(),
    hifz_from_s: qcSurah_(r[M.hifzFromSurah]), hifz_from_a: qcNum_(r[M.hifzFromAyah]),
    hifz_to_s: qcSurah_(r[M.hifzToSurah]) || qcSurah_(r[M.hifzFromSurah]), hifz_to_a: qcNum_(r[M.hifzToAyah]),
    hifz_score: h.score, hifz_none: h.none,
    mur_from_s: qcSurah_(r[M.murFromSurah]), mur_from_a: qcNum_(r[M.murFromAyah]),
    mur_to_s: qcSurah_(r[M.murToSurah]) || qcSurah_(r[M.murFromSurah]), mur_to_a: qcNum_(r[M.murToAyah]),
    mur_score: m.score, mur_none: m.none,
    listened: qcBool_(r[M.listened]), bag: qcBool_(r[M.bag]), teacher: r[M.teacher] || null,
  };
}

/** صفّ من الشيت (مع صفّ العناوين) إلى كائن */
function qcFromRow(headers, row) { const o = {}; headers.forEach((h, i) => (o[String(h).trim()] = row[i])); return qcFromRecord(o); }

function qcCall_(fn, body) {
  const res = UrlFetchApp.fetch(QC_URL + fn, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: QC_KEY, Authorization: 'Bearer ' + QC_KEY },
    payload: JSON.stringify(body),
  });
  if (res.getResponseCode() >= 300) console.warn('QC ' + fn + ' ' + res.getResponseCode() + ' ' + res.getContentText());
  return res.getResponseCode() < 300;
}
function qcSecret_() { return PropertiesService.getScriptProperties().getProperty('QC_SECRET'); }

/** يُستدعى بعد حفظ كل تسجيل. لا يرمي خطأً أبدًا حتى لا يتعطّل حفظ موقعك. */
function qcForward(record) {
  try {
    const rec = qcFromRecord(record);
    qcCall_('qc_ingest', { p_secret: qcSecret_(), p_recs: [rec] });
  } catch (e) { console.warn('qcForward: ' + e); }
}

function qcDelete(id) { try { qcCall_('qc_ingest_delete', { p_secret: qcSecret_(), p_source_id: String(id) }); } catch (e) { console.warn(e); } }

/** نقلٌ أوّل لكل التسجيلات السابقة (يُشغَّل يدويًّا مرةً واحدة، ويمكن تكراره بلا ضرر) */
function qcBackfill() {
  const sh = SpreadsheetApp.getActive().getSheetByName(QC_MAP.sheetName);
  const values = sh.getDataRange().getValues();
  const headers = values.shift();
  const recs = values.filter((r) => r.join('') !== '').map((r) => qcFromRow(headers, r));
  for (let i = 0; i < recs.length; i += 200) qcCall_('qc_ingest', { p_secret: qcSecret_(), p_recs: recs.slice(i, i + 200) });
  console.log('أُرسل ' + recs.length + ' تسجيلًا');
}

/** مزامنةٌ احتياطية: اجعلها مشغّلًا زمنيًّا كل ١٠ دقائق إن شئت (Triggers ← Time-driven) */
function qcSyncRecent() {
  const sh = SpreadsheetApp.getActive().getSheetByName(QC_MAP.sheetName);
  const values = sh.getDataRange().getValues();
  const headers = values.shift();
  const since = qcDate_(new Date(Date.now() - 3 * 864e5));
  const recs = values.filter((r) => r.join('') !== '').map((r) => qcFromRow(headers, r)).filter((r) => r.date >= since);
  if (recs.length) qcCall_('qc_ingest', { p_secret: qcSecret_(), p_recs: recs });
}
