/**
 * Significado de cualquier palabra en inglés, con servicios gratuitos que no
 * piden clave:
 * - dictionaryapi.dev: definición en inglés, sinónimos y pronunciación.
 * - MyMemory: traducción al español.
 * Solo se consultan cuando la palabra no está en el catálogo local, y solo
 * se envía la palabra (nunca el texto completo). Si un servicio falla o no
 * responde, la búsqueda sigue con el otro.
 */

export interface WordLookup {
  definition?: string;
  partOfSpeech?: string;
  phonetic?: string;
  synonyms: string[];
  spanish?: string;
}

const TIMEOUT_MS = 8000;
const cache = new Map<string, Promise<WordLookup | null>>();

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

async function fetchJson(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function doLookup(word: string): Promise<WordLookup | null> {
  const [entry, memory] = await Promise.all([
    fetchJson(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`
    ),
    fetchJson(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        word
      )}&langpair=en|es`
    ),
  ]);

  const result: WordLookup = { synonyms: [] };

  if (Array.isArray(entry) && isRecord(entry[0])) {
    const first = entry[0];
    if (typeof first.phonetic === "string") result.phonetic = first.phonetic;
    const meanings = Array.isArray(first.meanings) ? first.meanings : [];
    for (const meaning of meanings) {
      if (!isRecord(meaning)) continue;
      if (!result.partOfSpeech && typeof meaning.partOfSpeech === "string") {
        result.partOfSpeech = meaning.partOfSpeech;
      }
      const defs = Array.isArray(meaning.definitions) ? meaning.definitions : [];
      for (const d of defs) {
        if (!result.definition && isRecord(d) && typeof d.definition === "string") {
          result.definition = d.definition;
        }
      }
      const syns = Array.isArray(meaning.synonyms) ? meaning.synonyms : [];
      for (const s of syns) {
        if (typeof s === "string" && !result.synonyms.includes(s)) {
          result.synonyms.push(s);
        }
      }
    }
    result.synonyms = result.synonyms.slice(0, 3);
  }

  if (isRecord(memory) && isRecord(memory.responseData)) {
    const t = memory.responseData.translatedText;
    // MyMemory devuelve avisos en el mismo campo cuando se queda sin cuota.
    // Si la traducción es igual a la palabra (hotel, radio, taxi) sigue siendo
    // válida: no se descarta. Solo se descartan los avisos del servicio.
    if (
      typeof t === "string" &&
      t.trim() &&
      !/MYMEMORY|QUERY LENGTH/i.test(t) &&
      t.length < 80
    ) {
      result.spanish = t.trim();
    }
  }

  return result.definition || result.spanish || result.synonyms.length > 0
    ? result
    : null;
}

/** Busca una palabra. El resultado se guarda en memoria durante la sesión. */
export function lookupWord(raw: string): Promise<WordLookup | null> {
  const word = raw.trim().toLowerCase();
  if (!word) return Promise.resolve(null);
  let pending = cache.get(word);
  if (!pending) {
    pending = doLookup(word);
    cache.set(word, pending);
  }
  return pending;
}
