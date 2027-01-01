// Zero-dependency Azerbaijani (az-AZ) voice recognition language pack.
// Improves both free browser Web Speech API (including tr-TR fallback) and Whisper-based STT output.

const W = (pattern: string) => new RegExp(`(?<![\\p{L}])${pattern}(?![\\p{L}])`, "giu");

// Common ASR mishearings from WebKit (az-AZ / tr-TR fallback) and Whisper on Azerbaijani speech.
const AZ_ASR_FIXES: Array<[RegExp, string]> = [
  // Core task & reminder imperatives (frequently misheard as past tense or Turkish)
  [W("xat[ıi]rlad[ıi]"), "xatırlat"],
  [W("xat[ıi]rlad"), "xatırlat"],
  [W("hat[ıi]rlat"), "xatırlat"],
  [W("hat[ıi]rlad[ıi]"), "xatırlat"],
  [W("tap[ıi][şs][ıi]r"), "tapşır"],
  [W("tap[ıi][şs][ıi]r[ıi][qk]"), "tapşırıq"],
  [W("taps[ıi]r[ıi][qk]"), "tapşırıq"],
  [W("taps[ıi]r"), "tapşır"],
  [W("g[öo]r[əe]vi?\\s+ata"), "tapşırıq ver"],
  // Time & calendar terms
  [W("d[əe]q[əe]q[əe]"), "dəqiqə"],
  [W("deqiqe"), "dəqiqə"],
  [W("dəqəq"), "dəqiqə"],
  [W("dəyqə"), "dəqiqə"],
  [W("deyqe"), "dəqiqə"],
  [W("bazar\\s+ert[əe]s[ıi]"), "bazar ertəsi"],
  [W("[çc][eə]r[şs][eə]mb[eə]"), "çərşənbə"],
  [W("[çc]ar[şs]amba"), "çərşənbə"],
  [W("c[uü]m[eə]"), "cümə"],
  [W("cuma"), "cümə"],
  [W("[şs][eə]mb[eə]"), "şənbə"],
  [W("birigun"), "birigün"],
  [W("biri\\s+g[uü]n"), "birigün"],
  [W("bu\\s+gun"), "bu gün"],
  [W("bug[uü]n"), "bu gün"],
  [W("her\\s+gun"), "hər gün"],
  [W("her\\s+hefte"), "hər həftə"],
  [W("her\\s+ay"), "hər ay"],
  [W("hafta\\s+i[çc]i"), "iş günləri"],
  [W("g[eə]l[eə]n\\s+h[eə]ft[eə]"), "gələn həftə"],
  // Frequent office / team nouns & Turkish (tr-TR) fallback mappings (x<-h, q<-k/g, ə<-e/a)
  [W("hesab\\s+at"), "hesabat"],
  [W("hesabad"), "hesabat"],
  [W("hesavat"), "hesabat"],
  [W("ambar"), "anbar"],
  [W("haber"), "xəbər"],
  [W("haberdar"), "xəbərdar"],
  [W("vakit"), "vaxt"],
  [W("vaht"), "vaxt"],
  [W("tekrar"), "təkrar"],
  [W("tesdiq"), "təsdiq"],
  [W("elave"), "əlavə"],
  [W("heftelik"), "həftəlik"],
  [W("gunluk"), "günlük"],
  [W("aylik"), "aylıq"],
  [W("yoxlamak"), "yoxlamaq"],
  [W("hazirlamak"), "hazırlamaq"],
  [W("gondermek"), "göndərmək"],
  [W("zeng"), "zəng"],
  [W("reyler"), "rəylər"],
  [W("sehf"), "səhv"],
  [W("mutleq"), "mütləq"],
  [W("derhal"), "dərhal"],
  [W("texire"), "təxirə"],
  [W("teqvim"), "təqvim"],
  [W("emekdas"), "əməkdaş"],
  [W("layihe"), "layihə"],
  [W("serh"), "şərh"],
  [W("tecili"), "təcili"],
  [W("vacip"), "vacib"],
  [W("muddet"), "müddət"],
  [W("teqdimat"), "təqdimat"],
  [W("musteri"), "müştəri"],
  [W("sirket"), "şirkət"],
  [W("gorus"), "görüş"],
  [W("gorusu"), "görüşü"],
  [W("gonder"), "göndər"],
  [W("yoxla"), "yoxla"],
  [W("hazirla"), "hazırla"],
  [W("bitirsin"), "bitirsin"],
  [W("qeder"), "qədər"],
  [W("evvel"), "əvvəl"],
  [W("axsam"), "axşam"],
  [W("seher"), "səhər"],
  [W("gunorta"), "günorta"],
  [W("sayimi"), "sayımı"],
  [W("siyahisi"), "siyahısı"],
];

// Spoken Azerbaijani number words mapped to integer values.
const AZ_ONES: Record<string, number> = {
  sıfır: 0, sifir: 0,
  bir: 1,
  iki: 2,
  üç: 3, uc: 3,
  dörd: 4, dord: 4,
  beş: 5, bes: 5,
  altı: 6, alti: 6,
  yeddi: 7,
  səkkiz: 8, sekkiz: 8,
  doqquz: 9,
};

const AZ_TENS: Record<string, number> = {
  on: 10,
  iyirmi: 20,
  otuz: 30,
  qırx: 40, qirx: 40,
  əlli: 50, elli: 50,
  altmış: 60, altmis: 60,
};

const AZ_ALL_NUM_WORD = [
  ...Object.keys(AZ_TENS),
  ...Object.keys(AZ_ONES),
].join("|");

function parseAzNumberPhrase(phrase: string): number | null {
  const parts = phrase
    .toLocaleLowerCase("az-AZ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length || parts.length > 2) return null;
  if (parts.length === 1) {
    if (parts[0] in AZ_TENS) return AZ_TENS[parts[0]];
    if (parts[0] in AZ_ONES) return AZ_ONES[parts[0]];
    return null;
  }
  const [a, b] = parts;
  if (a in AZ_TENS && b in AZ_ONES && AZ_ONES[b] > 0) return AZ_TENS[a] + AZ_ONES[b];
  return null;
}

// Removes pure filler hesitation sounds ("ee", "ıı", "mmm", "aaa") that pollute transcripts.
function stripFillers(s: string): string {
  return s
    .replace(/(?<![\p{L}\p{N}])(?:e{2,}|a{2,}|ı{2,}|i{2,}|m{2,}|u{2,}|ə{2,}|öh|eh+|hm+)(?![\p{L}\p{N}])/giu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Strips stray Cyrillic/CJK/Arabic artifacts only when the sentence is overwhelmingly Latin/Azerbaijani.
function stripStrayScripts(s: string): string {
  const latinCount = (s.match(/[a-zA-ZəƏöÖüÜğĞşŞçÇıİ]/g) || []).length;
  const foreignCount = (s.match(/[\u0400-\u04FF\u4E00-\u9FFF\u0600-\u06FF]/g) || []).length;
  if (latinCount >= 6 && foreignCount > 0 && foreignCount <= Math.ceil(latinCount * 0.25)) {
    return s.replace(/[\u0400-\u04FF\u4E00-\u9FFF\u0600-\u06FF]+/g, " ").replace(/\s+/g, " ").trim();
  }
  return s;
}

/** Converts common spoken Azerbaijani clock times and durations into clean digits. */
export function normalizeAzSpokenNumbers(raw: string): string {
  if (!raw) return "";
  let out = raw;

  // Valid 1-2 word AZ number: either (tens + nonzero ones) or single (tens | ones). Prevents "doqquz sıfır" greed.
  const nzOnes = Object.keys(AZ_ONES).filter((k) => AZ_ONES[k] > 0).join("|");
  const tens = Object.keys(AZ_TENS).join("|");
  const numPhrase = `((?:${tens})(?:\\s+(?:${nzOnes}))?|${AZ_ALL_NUM_WORD})`;

  // Azerbaijani half-hour idiom: "saat beşin yarısı" -> "saat 4:30", "on ikinin yarısı" -> "11:30"
  const halfBeforeRe = new RegExp(
    `\\bsaat\\s+${numPhrase}(?:['’]?n?[ıiuü]n)\\s+yar[ıi]s[ıi](?![\\p{L}])`,
    "giu",
  );
  out = out.replace(halfBeforeRe, (full, hPhrase) => {
    const h = parseAzNumberPhrase(hPhrase);
    if (h === null || h < 1 || h > 23) return full;
    const prev = h === 1 ? 0 : h - 1;
    return `saat ${prev}:30`;
  });

  // "saat on beşə beş dəqiqə qalmış" / "saat altıya on beş qalmış" -> "saat 14:55" / "saat 5:45"
  const minsToRe = new RegExp(
    `\\bsaat\\s+${numPhrase}(?:['’]?y?[əea])\\s+${numPhrase}(?:\\s+d[əe]qiq[əe])?\\s+qalm[ıi][şs](?![\\p{L}])`,
    "giu",
  );
  out = out.replace(minsToRe, (full, hPhrase, mPhrase) => {
    const h = parseAzNumberPhrase(hPhrase);
    const m = parseAzNumberPhrase(mPhrase);
    if (h === null || m === null || h < 1 || h > 23 || m < 1 || m > 59) return full;
    const total = (h * 60 - m + 1440) % 1440;
    const hh = Math.floor(total / 60);
    const mm = String(total % 60).padStart(2, "0");
    return `saat ${hh}:${mm}`;
  });

  // "saat on dörd otuzda" / "saat doqquz sıfır beşdə" / "saat üç qırx beş" -> "saat 14:30-da" / "saat 9:05-də" / "saat 3:45"
  const clockWithMin = new RegExp(
    `\\bsaat\\s+${numPhrase}\\s+(yar[ıi]m|s[ıi]f[ıi]r\\s+(?:${Object.keys(AZ_ONES).join("|")})|s[ıi]f[ıi]r\\s*s[ıi]f[ıi]r|(?:${AZ_ALL_NUM_WORD})(?:\\s+(?:${Object.keys(AZ_ONES).join("|")}))?)(?:['’-]?([dt][əea]|y?[əea]))?(?![\\p{L}\\d])`,
    "giu",
  );
  out = out.replace(clockWithMin, (full, hPhrase, mPhrase, suf) => {
    const h = parseAzNumberPhrase(hPhrase);
    if (h === null || h < 0 || h > 23) return full;
    const ml = String(mPhrase).toLocaleLowerCase("az-AZ").replace(/\s+/g, " ").trim();
    const cleanSuf = suf ? `-${suf.toLocaleLowerCase("az-AZ")}` : "";
    if (/^yar[ıi]m$/.test(ml)) return `saat ${h}:30${cleanSuf}`;
    if (/^s[ıi]f[ıi]r\s*s[ıi]f[ıi]r$/.test(ml)) return `saat ${h}:00${cleanSuf}`;
    const zeroOne = ml.match(/^s[ıi]f[ıi]r\s+(.+)$/);
    if (zeroOne) {
      const m = parseAzNumberPhrase(zeroOne[1]);
      if (m !== null && m >= 0 && m <= 9) return `saat ${h}:0${m}${cleanSuf}`;
    }
    const m = parseAzNumberPhrase(ml);
    if (m !== null && m >= 10 && m <= 59) return `saat ${h}:${m}${cleanSuf}`;
    return full;
  });

  // "saat on dörddə" / "saat on beşə" / "saat altıda" -> "saat 14:00-da"
  const clockHourOnly = new RegExp(
    `\\bsaat\\s+${numPhrase}(?:['’-]?([dt][əea]|y?[əea]))?(?![\\p{L}\\d:])`,
    "giu",
  );
  out = out.replace(clockHourOnly, (full, hPhrase, suf) => {
    const h = parseAzNumberPhrase(hPhrase);
    if (h === null || h < 1 || h > 23) return full;
    const cleanSuf = suf ? `-${suf.toLocaleLowerCase("az-AZ")}` : "";
    return `saat ${h}:00${cleanSuf}`;
  });

  // "on beş dəqiqə" / "otuz dəqiqə" / "iki saat" -> "15 dəqiqə" / "30 dəqiqə" / "2 saat"
  const durRe = new RegExp(
    `(?<![\\p{L}\\d])${numPhrase}\\s+(d[əe]qiq[əe]|d[əe]q|saat)(?![\\p{L}])`,
    "giu",
  );
  out = out.replace(durRe, (full, qPhrase, unit) => {
    const n = parseAzNumberPhrase(qPhrase);
    if (n === null || n < 1 || n > 120) return full;
    const u = /^saat/i.test(unit) ? "saat" : "dəqiqə";
    return `${n} ${u}`;
  });

  return out;
}

/** Full free Azerbaijani post-processing pipeline for Web Speech & Whisper transcripts. */
export function fixAzTranscript(raw: string): string {
  if (!raw) return "";
  let out = stripStrayScripts(raw.replace(/\s+/g, " ").trim());
  out = stripFillers(out);
  for (const [re, rep] of AZ_ASR_FIXES) {
    out = out.replace(re, rep);
  }
  out = normalizeAzSpokenNumbers(out);
  return out
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

// High-signal Azerbaijani words used to rank Web Speech API alternatives.
const AZ_SIGNAL_WORDS = new Set([
  "sabah", "bu", "gün", "birigün", "dünən", "hər", "həftə", "ay", "saat", "dəqiqə", "dəq",
  "yarım", "səhər", "günorta", "axşam", "gecə", "bazar", "ertəsi", "çərşənbə", "cümə", "şənbə",
  "xatırlat", "tapşır", "tapşırıq", "tapşırığı", "təcili", "vacib", "normal", "hesabat",
  "hesabatı", "anbar", "sayım", "sayımı", "komanda", "görüş", "iclas", "zəng", "göndər",
  "hazırla", "yoxla", "bitir", "bitirsin", "əlavə", "qədər", "əvvəl", "sonra", "et", "etsin",
  "olsun", "lazımdır", "mənə", "ona", "onlara", "üçün", "ilə", "və", "ya", "yox", "bəli",
  "qeyd", "plan", "alarm", "müştəri", "təqdimat", "siyahı", "sənəd", "ödəniş", "kassa",
]);

/** Computes a linguistic quality bonus for an Azerbaijani speech-recognition alternative. */
export function scoreAzAlternative(text: string): number {
  if (!text) return 0;
  let score = 0;
  // Genuine Azerbaijani Latin 'ə' is the strongest signal separating AZ from TR fallback drift
  if (/[əƏ]/.test(text)) score += 0.14;
  if (/[şçğöüıŞÇĞÖÜİ]/.test(text)) score += 0.04;
  const words = text
    .toLocaleLowerCase("az-AZ")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  let hits = 0;
  for (const w of words) {
    if (AZ_SIGNAL_WORDS.has(w)) hits += 1;
  }
  score += Math.min(0.24, hits * 0.06);
  // Penalize stray foreign scripts inside Latin speech
  if (/[\u0400-\u04FF\u4E00-\u9FFF\u0600-\u06FF]/.test(text)) score -= 0.25;
  return score;
}

// Rich Azerbaijani JSGF vocabulary for free browser SpeechGrammarList biasing.
export const AZ_JSGF_VOCAB = [
  "sabah", "bu gün", "birigün", "hər gün", "hər həftə", "hər ay", "gələn həftə",
  "bazar ertəsi", "çərşənbə axşamı", "çərşənbə", "cümə axşamı", "cümə", "şənbə", "bazar günü",
  "səhər", "günorta", "axşam", "saat", "yarım saat", "dəq", "dəqiqə", "əvvəl", "sonra", "qədər",
  "xatırlat", "mənə xatırlat", "tapşır", "tapşırıq", "tapşırığı", "alarm qur",
  "təcili", "vacib", "normal", "hesabat", "anbar", "sayım", "komanda", "görüş",
  "iclas", "zəng et", "göndər", "hazırla", "yoxla", "bitirsin", "müştəri", "təqdimat",
  "kassa", "ödəniş", "sənəd", "siyahı", "qeyd", "həftəlik", "gündəlik", "aylıq",
  "hər səhər", "hər axşam", "səhər tezdən", "saat yarım", "dərhal", "mütləq", "təxirə sal", "əməkdaş", "layihə",
];
