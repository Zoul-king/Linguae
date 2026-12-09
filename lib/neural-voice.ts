/**
 * Voz natural opcional (Kokoro-82M, licencia Apache 2.0), corre en el
 * navegador con WebAssembly. No es obligatoria: si no carga, la app usa la
 * voz del sistema.
 *
 * El módulo se carga desde jsDelivr con una versión fijada y sin pasar por
 * el empaquetador: así no entra en el bundle de Next.js ni en el repo. Los
 * pesos del modelo (~90 MB en q8) se descargan desde Hugging Face la primera
 * vez y el navegador los guarda en caché.
 */

const KOKORO_MODULE_URL =
  "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";
const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
/** Voz femenina de EE. UU. con la calidad más alta del modelo. */
const VOICE = "af_heart";
/** Tope de caracteres por fragmento sintetizado (el modelo procesa trozos cortos). */
const MAX_SEGMENT = 280;

interface GeneratedAudio {
  audio: Float32Array;
  sampling_rate: number;
}

export interface KokoroModel {
  generate(
    text: string,
    options: { voice: string; speed: number }
  ): Promise<GeneratedAudio>;
}

interface KokoroModule {
  KokoroTTS: {
    from_pretrained(
      modelId: string,
      options: {
        dtype?: string;
        device?: string;
        progress_callback?: (progress: { progress?: number }) => void;
      }
    ): Promise<KokoroModel>;
  };
}

let modelPromise: Promise<KokoroModel> | null = null;

export function neuralSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof AudioContext !== "undefined" &&
    typeof WebAssembly !== "undefined"
  );
}

/** Carga el modelo una sola vez. Si falla, se puede reintentar más tarde. */
export function loadNeuralVoice(
  onProgress?: (percent: number) => void
): Promise<KokoroModel> {
  if (!modelPromise) {
    modelPromise = (async () => {
      const mod = (await import(
        /* webpackIgnore: true */ KOKORO_MODULE_URL
      )) as KokoroModule;
      return mod.KokoroTTS.from_pretrained(MODEL_ID, {
        dtype: "q8",
        device: "wasm",
        progress_callback: (p) => {
          if (typeof p?.progress === "number") {
            onProgress?.(Math.round(p.progress));
          }
        },
      });
    })();
    modelPromise.catch(() => {
      modelPromise = null;
    });
  }
  return modelPromise;
}

/** Codifica muestras PCM de 32 bits en un WAV de 16 bits y devuelve su URL. */
function samplesToWavUrl(samples: Float32Array, sampleRate: number): string {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }));
}

interface Segment {
  text: string;
  /** Índice absoluto del primer carácter dentro del texto completo. */
  start: number;
}

/**
 * Parte el texto en fragmentos de frase agrupadas (hasta MAX_SEGMENT),
 * sin cruzar saltos de línea. Cada fragmento conserva su posición original
 * para que el resaltado siga funcionando.
 */
function segmentText(text: string, offset: number): Segment[] {
  const sentences: Segment[] = [];
  const re = /[^.!?\n]+(?:[.!?]+["'”’)\]]*)?|[.!?]+|\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = m[0];
    if (!raw.trim()) continue;
    const lead = raw.length - raw.trimStart().length;
    sentences.push({
      text: raw.trim(),
      start: offset + m.index + lead,
    });
  }

  const out: Segment[] = [];
  for (const s of sentences) {
    const last = out[out.length - 1];
    if (last && last.text.length + s.text.length + 1 <= MAX_SEGMENT) {
      last.text = `${last.text} ${s.text}`;
    } else {
      out.push({ ...s });
    }
  }
  return out;
}

export interface NeuralPlayOptions {
  /** Texto a leer (un bloque o el texto completo desde una posición). */
  text: string;
  /** Posición del texto dentro de la lectura completa (para el resaltado). */
  offset: number;
  rate: number;
  onSentence?: (absoluteIndex: number) => void;
  onEnd?: () => void;
}

/**
 * Reproduce el texto con la voz natural, fragmento a fragmento. Mientras
 * suena un fragmento, el siguiente ya se está generando, para que no haya
 * pausas largas entre frases.
 */
export class NeuralPlayer {
  private audio: HTMLAudioElement | null = null;
  /** Termina la espera del fragmento que suena (para poder cortarla al detener). */
  private finishCurrent: (() => void) | null = null;
  private session = 0;
  private paused = false;

  constructor(private model: KokoroModel) {}

  async play(options: NeuralPlayOptions): Promise<void> {
    this.stop();
    const mySession = this.session;
    const segments = segmentText(options.text, options.offset);
    if (segments.length === 0) {
      options.onEnd?.();
      return;
    }

    const generate = (seg: Segment) =>
      this.model.generate(seg.text, { voice: VOICE, speed: options.rate });

    let pending: Promise<GeneratedAudio> = generate(segments[0]);
    for (let i = 0; i < segments.length; i++) {
      const result = await pending;
      if (mySession !== this.session) return;
      if (i + 1 < segments.length) pending = generate(segments[i + 1]);

      const url = samplesToWavUrl(result.audio, result.sampling_rate);
      options.onSentence?.(segments[i].start);
      await this.playUrl(url);
      if (mySession !== this.session) return;
    }
    options.onEnd?.();
  }

  /**
   * Reproduce un fragmento y espera a que termine. Si está en pausa cuando
   * empieza, espera a que se reanude en lugar de saltarse el fragmento.
   */
  private playUrl(url: string): Promise<void> {
    return new Promise((resolve) => {
      const audio = new Audio(url);
      this.audio = audio;
      const done = () => {
        if (this.audio === audio) this.audio = null;
        if (this.finishCurrent === done) this.finishCurrent = null;
        URL.revokeObjectURL(url);
        resolve();
      };
      this.finishCurrent = done;
      audio.onended = done;
      audio.onerror = done;
      if (!this.paused) {
        audio.play().catch(done);
      }
    });
  }

  pause(): void {
    this.paused = true;
    this.audio?.pause();
  }

  resume(): void {
    this.paused = false;
    this.audio?.play().catch(() => undefined);
  }

  stop(): void {
    this.session++;
    this.paused = false;
    if (this.audio) {
      this.audio.pause();
      this.audio = null;
    }
    const finish = this.finishCurrent;
    this.finishCurrent = null;
    finish?.();
  }
}
