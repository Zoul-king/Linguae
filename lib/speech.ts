/**
 * Envoltura mínima sobre la Web Speech API.
 *
 * Notas importantes de compatibilidad:
 * - La voz en-US se elige de las voces instaladas en el sistema del usuario.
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

/** Elige la mejor voz en inglés de Estados Unidos disponible. */
export function getEnglishVoice(): SpeechSynthesisVoice | null {
  if (!speechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang === "en-US") ||
    voices.find((v) => v.lang.startsWith("en")) ||
    null
  );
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

export function speak({
  text,
  rate = 1,
  fromIndex = 0,
  onBoundary,
  onEnd,
}: SpeakOptions): void {
  if (!speechSupported()) return;
  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text.slice(fromIndex));
  const voice = getEnglishVoice();
  if (voice) {
    utterance.voice = voice;
    utterance.lang = voice.lang;
  } else {
    utterance.lang = "en-US";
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
