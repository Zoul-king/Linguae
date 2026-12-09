/**
 * Envoltura mínima sobre la Web Speech API.
 *
 * Notas importantes de compatibilidad:
 * - La voz en inglés de Estados Unidos se elige de las voces instaladas en
 *   el sistema del usuario. Las voces NO están disponibles de inmediato: en
 *   Chrome la primera llamada a getVoices() suele devolver una lista vacía y
 *   hay que esperar el evento `voiceschanged`. Si no se espera, el navegador
 *   lee con su voz predeterminada (en sistemas en español, una voz en
 *   español). Por eso aquí se cachean las voces y se esperan si hace falta
 *   antes de hablar.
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

export interface SpeakOptions {
  text: string;
  rate?: number;
  /** Índice del carácter desde el que leer (para reanudar con otra velocidad). */
  fromIndex?: number;
  /** Se dispara con el índice absoluto del carácter donde va la voz. */
  onBoundary?: (absoluteIndex: number) => void;
  onEnd?: () => void;
}

export async function speak({
  text,
  rate = 1,
  fromIndex = 0,
  onBoundary,
  onEnd,
}: SpeakOptions): Promise<void> {
  if (!speechSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel();

  // Esperar (hasta el tope) a que haya voces: garantiza acento de EE. UU.
  const voices = await waitForVoices();
  let voice: SpeechSynthesisVoice | null = null;
  let bestScore = -1;
  for (const v of voices) {
    const score = scoreUsVoice(v);
    if (score > bestScore) {
      voice = v;
      bestScore = score;
    }
  }

  const utterance = new SpeechSynthesisUtterance(text.slice(fromIndex));
  // El idioma se fija SIEMPRE en en-US: incluso sin voz disponible, algunos
  // navegadores eligen una voz en-US por el idioma de la utterance.
  utterance.lang = "en-US";
  if (voice) {
    utterance.voice = voice;
  }
  utterance.rate = rate;

  utterance.onboundary = (event) => {
    // charIndex es relativo al texto de la utterance; se convierte a absoluto.
    onBoundary?.(fromIndex + event.charIndex);
  };
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();

  synth.speak(utterance);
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
