// Translation without a key: Google's public web endpoint (not an official API: no contract, it may slow down or refuse).
// TRANSLATE_URL: another address with the same answers, or "off" to use only the connected AI.
const URL_ = process.env.TRANSLATE_URL || 'https://translate.googleapis.com/translate_a/t';
const PART = 4000, REST_MS = 60_000;   // characters in one request; how long a service that refused is left alone
let restUntil = 0;

export const freeOn = () => URL_ !== 'off' && Date.now() >= restUntil;

/** texts in order, in groups of at most `max` characters */
export function parts(texts, max = PART) {
  const out = [];
  let size = 0;
  for (const t of texts) {
    if (!out.length || size + t.length > max) { out.push([]); size = 0; }
    out.at(-1).push(t); size += t.length;
  }
  return out;
}
/** [["text","detected language"], …] -> texts; what is already in `lang` stays word for word, null where nothing usable came */
export function readAnswer(answer, texts, lang) {
  if (!Array.isArray(answer) || answer.length !== texts.length) throw new Error('unexpected answer of the translator');
  return texts.map((t, i) => {
    const [raw, from] = Array.isArray(answer[i]) ? answer[i] : [answer[i]], text = typeof raw === 'string' ? raw.replace(/\u200b/g, '') : '';
    return from === lang ? t : text.trim() ? text.trim().slice(0, 4000) : null;
  });
}
/** A short text is often taken for a language nobody here writes ("Süd al" for German or Friulian): those are asked again as Azerbaijani.
    `spoken`: languages of the people in the company. English is believed from two words on ("Anbar", "Bank"). */
export const misread = (text, from, spoken = []) => typeof from === 'string' && !['az', 'tr', 'ru', ...spoken].includes(from)
  && (from !== 'en' || text.trim().split(/\s+/).length < 2);

// Azerbaijani and Turkish are often taken for each other, and then "sabah" (tomorrow) becomes "morning". Words that only one of them has decide.
const word = list => new RegExp(`(?<!\\p{L})(?:${list})`, 'u');
const AZ = word('iclas|anbar|sosial|hesabat|yoxla|tapşır|faktura|layih|dizayn|sayt[ıa]|avtomobil|üçün|yox(?!\\p{L})|çox(?!\\p{L})|xahiş|qiym|sifariş|kassa|axşam|sorğu|çatdır|raport|xatırla|bazar ert'), AZ_TIME = /\d-(?:da|dan|a|ya)(?!\p{L})/u;
const TR = word('yarın|toplantı|müşteri|için(?!\\p{L})|ile(?!\\p{L})|değil|yok(?!\\p{L})|çok(?!\\p{L})|fatura|rapor(?!t)|gönder|ödeme|akşam|sipariş|şirket|proje|belge|kontrol et|hatırla');
export const written = text => {
  const t = text.toLocaleLowerCase('tr'), az = t.includes('ə') || AZ.test(t) || AZ_TIME.test(t), tr = TR.test(t) || /\d['’](?:da|de|te|ta|a|e|ye|ya)(?!\p{L})/u.test(t);
  return az === tr ? null : az ? 'az' : 'tr';
};
/** the language to ask again in, or null when the service guessed well enough */
export function origin(text, from, spoken = []) {
  const sure = ['az', 'tr'].includes(from) || misread(text, from, spoken) ? written(text) : null;
  if (sure) return sure === from ? null : sure;
  return misread(text, from, spoken) ? 'az' : null;
}
const NOUN = /(?:^|\s)(?:yemek|ekmek|kaymak|çakmak|parmak|ırmak|yemək|çörək|barmaq)$/iu;
/** "Hesabat hazırla" is a request: "Rapor hazırla", not "Rapor hazırlamak" */
export const asRequest = (text, out, lang) => (lang === 'tr' || lang === 'az') && out && !/m[aeə][kq][.!]?$/iu.test(text.trim()) && !NOUN.test(out) && /\p{L}{2}m[aeə][kq]$/u.test(out) ? out.replace(/m[aeə][kq]$/u, '') : out;

async function send(texts, from, lang) {
  const r = await fetch(`${URL_}?client=gtx&sl=${from}&tl=${lang}&format=text`, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000), body: new URLSearchParams(texts.map(t => ['q', t])),
  });
  if (!r.ok) throw new Error('translator answered ' + r.status);
  return r.json();
}
/** Same order as `texts`; null for what could not be translated. Throws only when nothing at all came back. */
export async function translateFree(texts, lang, spoken = []) {
  const out = [];
  for (const part of parts(texts)) {
    try {
      const answer = await send(part, 'auto', lang), done = readAnswer(answer, part, lang);
      const real = part.map((t, i) => origin(t, answer[i]?.[1], spoken));
      for (const from of ['az', 'tr']) {
        const again = real.flatMap((r, i) => (r === from ? [i] : []));
        if (!again.length) continue;
        const list = again.map(i => part[i]), better = lang === from ? list : readAnswer(await send(list, from, lang), list, lang);
        again.forEach((i, k) => { done[i] = better[k] ?? done[i]; });
      }
      out.push(...done.map((d, i) => (d === part[i] ? d : asRequest(part[i], d, lang))));
    } catch (e) {
      restUntil = Date.now() + REST_MS;
      if (!out.some(Boolean)) throw e;
      break;
    }
  }
  return texts.map((_, i) => out[i] ?? null);
}
