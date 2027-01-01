// Text → speech for Leyla's replies. Uses Microsoft Edge's online neural voices: free, no key, but unofficial
// (it can change or be limited without notice) and the reply text leaves the server.
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

// A voice of the language itself wherever there is one: the multilingual voices guess the language of every sentence
// and slip into another one at a name or a few words. Russian has to use one: the service fails on nearly every request to its ru-RU voices
export const TTS_VOICES = {
  az: 'az-AZ-BanuNeural', tr: 'tr-TR-EmelNeural', ru: 'en-US-EmmaMultilingualNeural',
  en: 'en-US-AvaMultilingualNeural', de: 'de-DE-TanjaNeural', fr: 'fr-FR-YvetteNeural',
};
// Backup native voices when the primary voice temporarily throttles or drops the connection
export const TTS_FALLBACK_VOICES = {
  az: 'az-AZ-BabekNeural',
  tr: 'tr-TR-AhmetNeural',
};
export const TTS_MAX = 1000;
const CACHE_MAX = 80;
const cache = new Map();

const AZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'];
const AZ_MONTH_SHORT = { yan: 'yanvar', fev: 'fevral', mar: 'mart', apr: 'aprel', may: 'may', iyn: 'iyun', iyl: 'iyul', avq: 'avqust', sen: 'sentyabr', okt: 'oktyabr', noy: 'noyabr', dek: 'dekabr' };

// the language chosen in the app decides; a name such as "Rəşad" in a Turkish reply must not switch the voice
export const pickVoice = lang => (Object.hasOwn(TTS_VOICES, lang) ? TTS_VOICES[lang] : TTS_VOICES.az);

export function speechText(raw) {
  const t = String(raw || '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\s*(→|->)\s*/g, ', ')
    .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, '')
    .replace(/[*_`#>~|“”«»"]/g, '')
    .replace(/\s+·\s+/g, ', ')
    .replace(/[ \t]*\n+[ \t]*/g, '. ')
    .replace(/([.!?:,])\s*\./g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length <= TTS_MAX) return t;
  const cut = t.slice(0, TTS_MAX);
  return cut.slice(0, Math.max(cut.lastIndexOf('. ') + 1, cut.lastIndexOf(' '), 1)).trim();
}

/** Language-specific pronunciation polish so neural voices read dates, times, ratios and units naturally. */
export function pronounceText(text, lang = 'az') {
  if (!text || lang !== 'az') return text;
  let out = text
    // 05.01.2027 or 23.12 -> "5 yanvar 2027" / "23 dekabr" (never rewrite "saat 14.10")
    .replace(/(?<!\bsaat\s)(?<!\d)(0?[1-9]|[12]\d|3[01])\.(0?[1-9]|1[0-2])(?:\.(\d{4}))?(?!\d)/giu, (_, d, m, y) => {
      const month = AZ_MONTHS[Number(m) - 1];
      return month ? `${Number(d)} ${month}${y ? ' ' + y : ''}` : _;
    })
    // 23 Dek / 5 yan -> 23 dekabr / 5 yanvar
    .replace(/(?<!\d)(\d{1,2})\s+(yan|fev|mar|apr|may|iyn|iyl|avq|sen|okt|noy|dek)\.?(?!\p{L})/giu, (_, d, m) => {
      const full = AZ_MONTH_SHORT[m.toLocaleLowerCase('az-AZ')];
      return full ? `${Number(d)} ${full}` : _;
    })
    // Step progress: "2/3 addım" -> "3 addımdan 2-si" (avoid rewriting fractions like "1/2 saat")
    .replace(/(?<!\d)(\d+)\s*\/\s*(\d+)\s+add[ıi]m(?=$|[.,!?\s])/giu, '$2 addımdan $1-si')
    // Common abbreviations & units
    .replace(/(?<![\p{L}])və\s+s\.(?![\p{L}])/giu, 'və sair')
    .replace(/(?<!\d)(\d+)\s*(?:dəq|deq|dk)\.?(?![\p{L}])/giu, '$1 dəqiqə')
    .replace(/(?<!\d)(\d+)\s*d(?=\s|$|[.,!?])/gu, '$1 dəqiqə')
    .replace(/(?<![\p{L}])AI(?![\p{L}])/g, 'süni intellekt')
    // Clean exact hours "15:00" -> "15" only when preceded by "saat"
    .replace(/\bsaat\s+([01]?\d|2[0-3]):00\b/giu, 'saat $1')
    // Natural pause for em/en dashes and stray double spaces
    .replace(/\s+[–—]\s+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  if (out.length <= TTS_MAX) return out;
  const cut = out.slice(0, TTS_MAX);
  return cut.slice(0, Math.max(cut.lastIndexOf('. ') + 1, cut.lastIndexOf(' '), 1)).trim();
}

const escapeXml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function synthesize(raw, lang) {
  const cleaned = speechText(raw);
  const text = pronounceText(cleaned, lang);
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  const primary = pickVoice(lang);
  const fallback = Object.hasOwn(TTS_FALLBACK_VOICES, lang) ? TTS_FALLBACK_VOICES[lang] : null;
  const key = primary + '\n' + text;
  const hit = cache.get(key);
  if (hit) return hit;
  // Try primary native voice twice, then fall back to the companion native voice if available
  const plan = fallback ? [primary, primary, fallback] : [primary, primary, primary];
  let audio, lastError;
  for (const voice of plan) {
    try { audio = await speakOnce(voice, text); if (audio) break; } catch (e) { lastError = e; }
  }
  if (!audio) throw lastError;
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, audio);
  return audio;
}

async function speakOnce(voice, text) {
  const tts = new MsEdgeTTS({ connectionTimeoutMs: 5000, synthesisTimeoutMs: 12000 });
  try {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const chunks = [];
    for await (const c of tts.toStream(escapeXml(text)).audioStream) chunks.push(c);
    const audio = Buffer.concat(chunks);
    if (!audio.length) throw new Error('empty audio');
    return audio;
  } finally { tts.close(); }
}
