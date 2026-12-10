/**
 * Envoltura mínima sobre la Web Speech API.
 *
 * Notas importantes de compatibilidad:
 * - La voz en inglés de Estados Unidos se elige de las voces instaladas en el
 *   sistema del usuario. Las voces NO están disponibles de inmediato: en
 *   Chrome la primera llamada a getVoices() suele devolver una lista vacía y
 *   hay que esperar el evento `voiceschanged`. Si no se espera, el navegador
 *   lee con su voz predeterminada (en sistemas en español, una voz en
 *   español). Por eso aquí se cachean las voces y se esperan si hace falta
 *   antes de hablar.
 * - La lectura se hace ORACIÓN POR ORACIÓN: cada oración es su propia
 *   utterance dentro de la cola del sintetizador. Así el motor aplica la
 *   entonación de frase completa (curva melódica de la oración) y respeta las
 *   pausas entre oraciones, en lugar de leer un bloque largo plano, sin tono.
 *   Además se evita el límite de duración de utterances de algunos
 *   navegadores, que cortaba lecturas largas.
 * - El evento `onboundary` (usado para el resaltado palabra por palabra durante
 *   la lectura en voz alta) NO está disponible en todos los navegadores ni en
 *   todas las voces: Chrome lo dispara de forma fiable con voces locales,
 *   Safari lo soporta de forma parcial y Firefox solo con algunas voces.
 *   La lectura en voz alta funciona de todos modos; lo que depende del
 *   navegador es únicamente el resaltado sincronizado.
 */

export function speechSupported(): boolean {
  return (
    typeof window !== "undefined" && "speechSynthesis" in window
  );
}

/* Caché de voces: se rellena en cuanto el navegador las carga. */
let cachedVoices: SpeechSynthesisVoice[] = [];

function refreshVoices(): SpeechSynthesisVoice[] {
  if (!speechSupported()) return [];
  const voices = window.speechSynthesis.getVoices();
  if (voices.length > 0) cachedVoices = voices;
  return cachedVoices;
}

/*
 * Suscripción al evento `voiceschanged`: en Chrome las voces llegan tarde y
 * este evento es la forma fiable de enterarse. Se registra una sola vez,
 * cuando el módulo se carga en el navegador.
 */
if (speechSupported()) {
  const synth = window.speechSynthesis;
  if (typeof synth.addEventListener === "function") {
    synth.addEventListener("voiceschanged", refreshVoices);
  } else {
    synth.onvoiceschanged = refreshVoices;
  }
  // Primer intento, por si las voces ya estaban disponibles.
  refreshVoices();
}

/**
 * Puntuación de una voz como candidata de inglés de Estados Unidos.
 * Cuanto mayor, mejor; negativo si no sirve.
 */
function scoreUsVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.replace("_", "-").toLowerCase();
  const name = v.name.toLowerCase();

  // Descartar voces que no sean de inglés.
  if (!lang.startsWith("en")) return -1;

  // Cualquier voz en-US va delante de cualquier otra variante de inglés.
  let score: number;
  if (lang === "en-us") {
    score = 10;
    // Nombres que indican claramente inglés estadounidense.
    if (/google us english|united states|u\.s\./.test(name)) score += 4;
    // Voces en-US conocidas por sonar naturales.
    if (/samantha|aria|jenny|guy|zira|david|mark|emma|oliver/.test(name)) {
      score += 2;
    }
  } else if (/united states|americ/.test(name)) {
    // lang raro pero nombre con «United States».
    score = 8;
  } else {
    // en-GB, en-AU…: válidas como último recurso, pero con acento distinto.
    score = 1;
  }

  // Las voces locales disparan onboundary de forma más fiable (resaltado
  // palabra por palabra), así que se prefieren a igualdad de idioma.
  if (v.localService) score += 1;

  return score;
}

/** Elige la mejor voz en inglés de Estados Unidos disponible. */
export function getEnglishVoice(): SpeechSynthesisVoice | null {
  if (!speechSupported()) return null;
  const voices = refreshVoices();
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const score = scoreUsVoice(v);
    if (score > bestScore) {
      best = v;
      bestScore = score;
    }
  }
  return best;
}

/**
 * Espera a que el navegador cargue la lista de voces (con tope de tiempo).
 * Devuelve la lista disponible, esté o no vacía al agotarse el plazo.
 */
function waitForVoices(maxWaitMs = 700): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  if (refreshVoices().length > 0) return Promise.resolve(cachedVoices);

  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (poll) clearInterval(poll);
      if (typeof synth.removeEventListener === "function") {
        synth.removeEventListener("voiceschanged", finish);
      }
      resolve(refreshVoices());
    };

    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", finish);
    }
    // Sondeo: algunos navegadores nunca disparan el evento.
    poll = setInterval(() => {
      if (refreshVoices().length > 0) finish();
    }, 100);
    timer = setTimeout(finish, maxWaitMs);
  });
}

/* ------------------------------------------------------------------ */
/* Lectura por oraciones                                               */
/* ------------------------------------------------------------------ */

/** Un trozo de texto listo para hablarse: una oración con su puntuación. */
interface Chunk {
  text: string;
  /** Índice absoluto del primer carácter dentro del texto completo. */
  start: number;
}

/**
 * Longitud máxima de una oración antes de partirla por comas o espacios.
 * Los fragmentos muy largos sin puntuación se leen planos; partiendo el
 * texto el motor respira y la entonación mejora.
 */
const MAX_CHUNK = 220;

const CLOSING = /["'”’)\]]/;

/**
 * Divide el texto en oraciones (conservando la puntuación final, que es la
 * que le da la entonación al motor). Cada trozo sabe en qué carácter del
 * texto original empieza, para que el resaltado siga funcionando.
 */
function sentenceChunks(text: string, fromIndex: number): Chunk[] {
  const out: Chunk[] = [];
  const n = text.length;
  let i = Math.max(0, Math.min(fromIndex, n));

  while (i < n) {
    let end = i;
    let sentenceEnd = -1;

    while (end < n) {
      const ch = text[end];
      if (ch === "." || ch === "!" || ch === "?") {
        // La oración cierra tras la puntuación y las comillas de cierre.
        sentenceEnd = end + 1;
        while (sentenceEnd < n && CLOSING.test(text[sentenceEnd])) {
          sentenceEnd++;
        }
        break;
      }
      if (ch === "\n") {
        // Salto de línea: fin de párrafo, también pausa natural.
        // El salto se incluye en el trozo para que el bucle siempre avance.
        sentenceEnd = end + 1;
        break;
      }
      end++;
    }
    if (sentenceEnd === -1) sentenceEnd = n;

    // Tramo sin puntuación (una lista, un texto sin puntos…): partir por
    // comas o espacios para no perder la entonación.
    if (sentenceEnd - i > MAX_CHUNK) {
      let cut = text.lastIndexOf(", ", sentenceEnd);
      if (cut <= i) cut = text.lastIndexOf(" ", sentenceEnd);
      if (cut > i + 40) sentenceEnd = cut + 1;
    }

    // Si solo queda separador (espacios/saltos), no se encola vacío.
    if (/\S/.test(text.slice(i, sentenceEnd))) {
      out.push({ text: text.slice(i, sentenceEnd), start: i });
    }
    i = sentenceEnd;
  }

  return out;
}

/**
 * Une oraciones consecutivas en trozos más largos (hasta MAX_UTTERANCE
 * caracteres) para que el motor hable frases y párrafos enteros con su
 * entonación, en vez de una oración suelta con pausa tras cada punto.
 * Los trozos son contiguos en el texto, así que el índice de cada
 * resaltado sigue siendo válido. Nunca cruza un salto de línea.
 */
const MAX_UTTERANCE = 200;

function groupChunks(chunks: Chunk[], text: string): Chunk[] {
  const out: Chunk[] = [];
  let current: Chunk | null = null;
  for (const c of chunks) {
    const end = c.start + c.text.length;
    if (
      current &&
      !current.text.includes("\n") &&
      end - current.start <= MAX_UTTERANCE
    ) {
      current = {
        start: current.start,
        text: text.slice(current.start, end),
      };
    } else {
      if (current) out.push(current);
      current = { start: c.start, text: c.text };
    }
  }
  if (current) out.push(current);
  return out;
}

/*
 * Sesión actual de lectura: aumenta cada vez que se empieza a hablar.
 * Las callbacks de utterances canceladas (interrumpidas por un nuevo
 * «Escuchar» o por Detener) comprueban la sesión y no hacen nada.
 */
let session = 0;

export interface SpeakOptions {
  text: string;
  rate?: number;
  /** Índice del carácter desde el que leer (para reanudar con otra velocidad). */
  fromIndex?: number;
  /** Índice donde termina la lectura (para leer solo un bloque). */
  toIndex?: number;
  /** Se llama si el navegador no empieza a hablar, aun después de reintentar. */
  onStalled?: () => void;
  /** Se dispara con el índice absoluto del carácter donde va la voz. */
  onBoundary?: (absoluteIndex: number) => void;
  onEnd?: () => void;
}

/**
 * Lee el texto. La orden a speechSynthesis se da en el mismo turno del toque
 * cuando las voces ya están cargadas: iOS y algunos Android solo aceptan la
 * lectura si se pide dentro del gesto del usuario, y una espera asíncrona
 * (como la de las voces) la deja sin sonido, sin ningún error.
 */
export function speak({
  text,
  rate = 1,
  fromIndex = 0,
  toIndex,
  onBoundary,
  onEnd,
  onStalled,
}: SpeakOptions): void {
  if (!speechSupported()) return;
  const synth = window.speechSynthesis;
  session++;
  const mySession = session;
  // Cancelar algo que no suena es innecesario y, en Chrome, puede hacer que la
  // siguiente orden se pierda: solo se cancela si hay algo pendiente.
  if (synth.speaking || synth.pending) synth.cancel();
  // Una pausa anterior puede dejar el motor en pausa: se libera antes de hablar.
  if (synth.paused) synth.resume();

  const start = (voices: SpeechSynthesisVoice[]) => {
    // Si mientras esperábamos empezó otra lectura, esta ya no importa.
    if (mySession !== session) return;
    let voice: SpeechSynthesisVoice | null = null;
    let bestScore = -1;
    for (const v of voices) {
      const score = scoreUsVoice(v);
      if (score > bestScore) {
        voice = v;
        bestScore = score;
      }
    }

    const limit = toIndex != null ? Math.min(toIndex, text.length) : text.length;
    const chunks = groupChunks(
      sentenceChunks(text.slice(0, limit), fromIndex),
      text
    );
    if (chunks.length === 0) {
      onEnd?.();
      return;
    }

    let finished = false;
    const finish = () => {
      if (finished || mySession !== session) return;
      finished = true;
      onEnd?.();
    };

    let started = false;
    const queue = () =>
      chunks.forEach((chunk, idx) => {
        const utterance = new SpeechSynthesisUtterance(chunk.text);
        utterance.onstart = () => {
          started = true;
        };
        // El idioma se fija SIEMPRE en en-US: incluso sin voz disponible, algunos
        // navegadores eligen una voz en-US por el idioma de la utterance.
        utterance.lang = "en-US";
        if (voice) {
          utterance.voice = voice;
        }
        utterance.rate = rate;

        const offset = chunk.start;
        // charIndex es relativo a la oración; se convierte a absoluto.
        utterance.onboundary = (event) => {
          if (mySession !== session) return;
          onBoundary?.(offset + event.charIndex);
        };
        // onEnd/onerror al final de la ÚLTIMA oración termina la lectura.
        if (idx === chunks.length - 1) {
          utterance.onend = finish;
          utterance.onerror = finish;
        }
        synth.speak(utterance);
      });

    // Vigilancia: si en 1,2 s no empezó a sonar, se reintenta una vez y, si
    // tampoco, se avisa a la pantalla.
    const watch = (attempt: number) =>
      setTimeout(() => {
        if (mySession !== session || started) return;
        if (attempt === 1) {
          synth.cancel();
          queue();
          watch(2);
        } else {
          onStalled?.();
        }
      }, 1200);

    queue();
    watch(1);
  };

  // Nunca se espera: una espera asíncrona pierde el gesto del usuario y la
  // lectura queda muda. Si las voces aún no cargaron, el navegador elige una
  // voz en inglés por el idioma en-US de la utterance.
  start(refreshVoices());
}

/*
 * Mantiene la lista de voces al día desde que carga el módulo, para que la
 * primera lectura después de recargar ya tenga la voz en inglés elegida.
 */
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  refreshVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", () => {
    refreshVoices();
  });
}

export function pauseSpeech(): void {
  if (speechSupported()) window.speechSynthesis.pause();
}

export function resumeSpeech(): void {
  if (speechSupported()) window.speechSynthesis.resume();
}

export function stopSpeech(): void {
  if (speechSupported()) window.speechSynthesis.cancel();
}

/**
 * Voces que ve el navegador. Chrome carga la lista una vez por página: una
 * voz instalada con el navegador abierto solo aparece después de cerrar el
 * navegador por completo y volver a abrirlo.
 */
export async function detectVoices(): Promise<{
  english: string | null;
  all: string[];
}> {
  if (!speechSupported()) return { english: null, all: [] };
  await waitForVoices(3000);
  const voices = refreshVoices();
  return {
    english: getEnglishVoice()?.name ?? null,
    all: voices.map((v) => `${v.name} (${v.lang})`),
  };
}
