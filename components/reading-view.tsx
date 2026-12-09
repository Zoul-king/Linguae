"use client";

import * as React from "react";
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronLeft,
  Eye,
  EyeOff,
  Hand,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  X,
  Square,
  Timer,
  Type,
  Volume2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { dictionary, type Keyword } from "@/lib/content";
import { lookupWord } from "@/lib/define";
import {
  loadNeuralVoice,
  NeuralPlayer,
  neuralSupported,
} from "@/lib/neural-voice";
import { db } from "@/lib/db";
import {
  pauseSpeech,
  resumeSpeech,
  speak,
  speechSupported,
  stopSpeech,
} from "@/lib/speech";
import { cn } from "@/lib/utils";

/** Información que se muestra al tocar una palabra. */
interface WordInfo {
  word: string;
  synonym?: string;
  definition?: string;
  translation?: string;
  spanish?: string;
  /** Oración de origen (frase del texto donde aparece la palabra). */
  sentence?: string;
  /** true cuando la palabra no está en el catálogo local. */
  missing?: boolean;
  /** true mientras se busca el significado en servicios externos. */
  loading?: boolean;
}

/** Temas de la superficie de lectura (solo el texto, no toda la página). */
const READER_THEMES = {
  papel: { label: "Papel", bg: "#fbf8f1", fg: "#1f1b16" },
  sepia: { label: "Sepia", bg: "#f4ecd8", fg: "#3b2f1e" },
  oscuro: { label: "Oscuro", bg: "#171513", fg: "#e6dfd0" },
} as const;
type ReaderTheme = keyof typeof READER_THEMES;
type ReaderFont = "sans" | "serif";
/** Voz del sistema (siempre disponible) o voz natural descargada (opcional). */
type VoiceMode = "estandar" | "natural";
type NeuralStatus = "idle" | "loading" | "ready" | "error";

interface Token {
  /** Texto tal como aparece en la lectura. */
  raw: string;
  /** Forma limpia y en minúsculas, para buscar en el catálogo. */
  word: string;
  start: number;
  end: number;
  /** true si la palabra es clave (se resalta y se puede tocar). */
  keyword: boolean;
}

/**
 * Bloque de lectura: un trozo de texto (de una a tres oraciones, sin cruzar
 * párrafos) que se lee y se da por entendido antes de pasar al siguiente.
 */
interface Block {
  start: number;
  end: number;
}

type ReadMode = "bloques" | "completo";

const MAX_BLOCK_SENTENCES = 3;
const MAX_BLOCK_CHARS = 380;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenize(text: string, keywords: Set<string> | null): Token[] {
  const tokens: Token[] = [];
  const re = /[A-Za-z][A-Za-z'’-]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const word = raw.toLowerCase().replace(/['’]s$/, "");
    tokens.push({
      raw,
      word,
      start: m.index,
      end: m.index + raw.length,
      // sin lista de palabras clave (texto propio): todas son cliqueables
      keyword: keywords ? keywords.has(word) : true,
    });
  }
  return tokens;
}

/** Parte el texto en bloques: por párrafo y, dentro, de tres oraciones como mucho. */
function buildBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const paraRe = /[^\n]+/g;
  let p: RegExpExecArray | null;
  while ((p = paraRe.exec(text))) {
    const para = p[0];
    const sentRe = /[^.!?]*[.!?]+["'”’)\]]*|[^.!?]+$/g;
    let current: Block | null = null;
    let sentences = 0;
    let m: RegExpExecArray | null;
    while ((m = sentRe.exec(para))) {
      const body = m[0].trim();
      if (!body) continue;
      const s = p.index + m.index + (m[0].length - m[0].trimStart().length);
      const e = p.index + m.index + m[0].trimEnd().length;
      if (
        current &&
        sentences < MAX_BLOCK_SENTENCES &&
        e - current.start <= MAX_BLOCK_CHARS
      ) {
        current.end = e;
        sentences++;
      } else {
        if (current) blocks.push(current);
        current = { start: s, end: e };
        sentences = 1;
      }
    }
    if (current) blocks.push(current);
  }
  return blocks;
}

/** Extrae la oración del texto donde aparece la palabra (oración de origen). */
function sentenceWith(text: string, word: string): string {
  const m = text.match(
    new RegExp(`[^.!?\n]*\\b${escapeRegExp(word)}\\b[^.!?]*[.!?]?`, "i")
  );
  return m ? m[0].trim() : "";
}

/** Resalta la palabra en inglés dentro de la oración traducida. */
function renderTranslation(translation: string, word: string) {
  const re = new RegExp(`(${escapeRegExp(word)})`, "i");
  const parts = translation.split(re);
  return parts.map((part, i) =>
    re.test(part) ? (
      <strong key={i} className="font-semibold text-primary">
        {part}
      </strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

interface ReadingViewProps {
  title: string;
  description?: string;
  text: string;
  /** Título de la lectura (o "Texto propio") usado como origen al guardar. */
  source: string;
  /** Palabras clave del catálogo (modo lecturas). */
  keywords?: Keyword[];
  /** Modo texto propio: todas las palabras son cliqueables y se consulta el diccionario local. */
  useDictionary?: boolean;
  badges?: string[];
}

/** Botón redondo para escuchar la palabra seleccionada. */
function HearWordButton({
  word,
  onClick,
  disabled,
}: {
  word: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Escuchar la palabra ${word}`}
      title="Escuchar"
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-input bg-background text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    >
      <Volume2 className="h-4 w-4" aria-hidden />
    </button>
  );
}

export function ReadingView({
  title,
  description,
  text,
  source,
  keywords = [],
  useDictionary = false,
  badges = [],
}: ReadingViewProps) {
  const keywordMap = React.useMemo(
    () => new Map(keywords.map((k) => [k.word.toLowerCase(), k])),
    [keywords]
  );

  const tokens = React.useMemo(
    () => tokenize(text, useDictionary ? null : new Set(keywordMap.keys())),
    [text, useDictionary, keywordMap]
  );

  const blocks = React.useMemo(() => buildBlocks(text), [text]);

  const [mode, setMode] = React.useState<ReadMode>("bloques");
  const [blockIndex, setBlockIndex] = React.useState(0);
  const [selected, setSelected] = React.useState<WordInfo | null>(null);
  const [showSpanish, setShowSpanish] = React.useState(false);
  const [saved, setSaved] = React.useState<string | null>(null);
  const [hasSpeech, setHasSpeech] = React.useState(true);
  const [playing, setPlaying] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const [rate, setRate] = React.useState(1);
  /** Tamaño de letra del texto: 0 normal, 1 grande, 2 muy grande. */
  const [fontScale, setFontScale] = React.useState(1);
  const [boundary, setBoundary] = React.useState<number | null>(null);
  /** Modo pantalla completa: la lectura ocupa todo el dispositivo. */
  const [immersive, setImmersive] = React.useState(false);
  /** Progreso (0–1) del scroll en modo completo. */
  const [progress, setProgress] = React.useState(0);
  /** Palabras cuyo significado en español ya se mostró (clave: la palabra en minúsculas). */
  const [revealed, setRevealed] = React.useState<Set<string>>(() => new Set());
  const [readerTheme, setReaderTheme] = React.useState<ReaderTheme>("papel");
  const [readerFont, setReaderFont] = React.useState<ReaderFont>("sans");
  const [aaOpen, setAaOpen] = React.useState(false);
  /** Número de búsqueda: evita que una respuesta tardía reemplace a otra palabra. */
  const lookupSeq = React.useRef(0);
  const [voice, setVoice] = React.useState<VoiceMode>("estandar");
  const [neuralStatus, setNeuralStatus] = React.useState<NeuralStatus>("idle");
  const [neuralProgress, setNeuralProgress] = React.useState(0);
  const [voiceError, setVoiceError] = React.useState<string | null>(null);
  const playerRef = React.useRef<NeuralPlayer | null>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const textScrollRef = React.useRef<HTMLDivElement>(null);

  const safeIndex = Math.min(blockIndex, Math.max(0, blocks.length - 1));
  const currentBlock: Block = blocks[safeIndex] ?? { start: 0, end: text.length };
  const isBlockMode = mode === "bloques" && blocks.length > 0;
  const rangeStart = isBlockMode ? currentBlock.start : 0;
  const rangeEnd = isBlockMode ? currentBlock.end : undefined;
  const isLastBlock = safeIndex >= blocks.length - 1;
  const displayProgress = isBlockMode
    ? (safeIndex + 1) / blocks.length
    : progress;

  React.useEffect(() => {
    setHasSpeech(speechSupported());
    return () => {
      stopSpeech();
      playerRef.current?.stop();
    };
  }, []);

  // Al cambiar de texto se reinicia todo: selección, voz, bloque y pantalla completa.
  React.useEffect(() => {
    setSelected(null);
    setShowSpanish(false);
    setSaved(null);
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
    setImmersive(false);
    setProgress(0);
    setBlockIndex(0);
    setRevealed(new Set());
    stopSpeech();
    playerRef.current?.stop();
  }, [text]);

  // Al cambiar de bloque o de modo se detiene la voz y se sube al inicio del texto.
  React.useEffect(() => {
    stopSpeech();
    playerRef.current?.stop();
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
    setSelected(null);
    setShowSpanish(false);
    setSaved(null);
    textScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [safeIndex, mode]);

  // Con una palabra abierta, Escape cierra su significado.
  React.useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected]);

  // En pantalla completa: Escape sale y el fondo deja de hacer scroll.
  React.useEffect(() => {
    if (!immersive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setImmersive(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [immersive]);

  function handleStop() {
    stopSpeech();
    playerRef.current?.stop();
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
  }

  /** Reproduce solo la palabra elegida (interrumpe la lectura en curso). */
  function hearWord() {
    if (!selected) return;
    handleStop();
    speak({ text: selected.word, rate });
  }

  /** Voz del sistema: lee desde un carácter hasta el final del bloque (o del texto). */
  function speakStandard(from: number) {
    speak({
      text,
      rate,
      fromIndex: from,
      toIndex: rangeEnd,
      onBoundary: setBoundary,
      onEnd: () => {
        setPlaying(false);
        setPaused(false);
        setBoundary(null);
      },
    });
    setPlaying(true);
    setPaused(false);
    setBoundary(from);
  }

  /** Voz natural: descarga el modelo la primera vez y reproduce por fragmentos. */
  async function speakNatural(from: number) {
    setPlaying(true);
    setPaused(false);
    setBoundary(from);
    setVoiceError(null);
    let model;
    try {
      if (neuralStatus !== "ready") setNeuralStatus("loading");
      model = await loadNeuralVoice(setNeuralProgress);
    } catch {
      setNeuralStatus("error");
      setVoiceError(
        "No pudimos cargar la voz natural. Seguimos con la voz del navegador."
      );
      setPlaying(false);
      speakStandard(from);
      return;
    }
    setNeuralStatus("ready");
    if (!playerRef.current) playerRef.current = new NeuralPlayer(model);
    void playerRef.current.play({
      text: text.slice(from, rangeEnd ?? text.length),
      offset: from,
      rate,
      onSentence: setBoundary,
      onEnd: () => {
        setPlaying(false);
        setPaused(false);
        setBoundary(null);
      },
    });
  }

  function speakFrom(from: number) {
    if (voice === "natural") {
      void speakNatural(from);
    } else {
      speakStandard(from);
    }
  }

  function handlePlay() {
    if (!playing) {
      speakFrom(rangeStart);
      return;
    }
    if (voice === "natural") {
      if (paused) {
        playerRef.current?.resume();
        setPaused(false);
      } else {
        playerRef.current?.pause();
        setPaused(true);
      }
      return;
    }
    if (paused) {
      resumeSpeech();
      setPaused(false);
    } else {
      pauseSpeech();
      setPaused(true);
    }
  }

  function changeVoice(next: VoiceMode) {
    if (next === voice) return;
    handleStop();
    setVoice(next);
    setVoiceError(null);
  }

  // Cambiar la velocidad mientras se lee reinicia la lectura desde la palabra actual.
  const restartTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  function handleRateChange(value: number) {
    setRate(value);
    if (playing) {
      if (restartTimer.current) clearTimeout(restartTimer.current);
      restartTimer.current = setTimeout(() => {
        speakFrom(boundary ?? rangeStart);
      }, 250);
    }
  }

  function goPrev() {
    setBlockIndex(Math.max(0, safeIndex - 1));
  }

  function goNext() {
    if (isLastBlock) {
      setBlockIndex(0);
    } else {
      setBlockIndex(safeIndex + 1);
    }
  }

  /** Busca en servicios externos y completa la tarjeta si la palabra sigue abierta. */
  async function lookupRemote(token: Token) {
    const seq = ++lookupSeq.current;
    setSelected({ word: token.raw, loading: true });
    const result = await lookupWord(token.word);
    if (seq !== lookupSeq.current) return;
    setSelected((prev) => {
      if (!prev || prev.word !== token.raw) return prev;
      if (!result) return { word: token.raw, missing: true };
      return {
        word: token.raw,
        synonym: result.synonyms.join(", ") || undefined,
        definition: result.definition,
        spanish: result.spanish,
        sentence: sentenceWith(text, token.word),
      };
    });
  }

  function handleWord(token: Token) {
    lookupSeq.current++;
    setShowSpanish(false);
    setSaved(null);
    if (useDictionary) {
      const entry = dictionary[token.word];
      if (entry) {
        setSelected({
          word: token.raw,
          synonym: entry.synonym,
          definition: entry.definition,
          translation: entry.translation,
          spanish: entry.spanish,
          sentence: sentenceWith(text, token.word),
        });
      } else {
        void lookupRemote(token);
      }
      return;
    }
    const k = keywordMap.get(token.word);
    if (!k) {
      void lookupRemote(token);
      return;
    }
    setSelected({
      word: k.word,
      synonym: k.synonym,
      definition: k.definition,
      translation: k.translation,
      spanish: k.spanish,
      sentence: sentenceWith(text, token.word),
    });
  }

  async function saveWord(info: WordInfo) {
    await db.words.add({
      word: info.word,
      synonym: info.synonym,
      definition: info.definition,
      translation: info.translation,
      spanish: info.spanish,
      sentence: info.sentence ?? "",
      source,
      savedAt: new Date().toISOString(),
    });
    setSaved(info.word);
  }

  /** Estadísticas del texto: número de palabras y duración estimada. */
  const wordCount = tokens.length;
  const readingMinutes = Math.max(1, Math.round(wordCount / 130));

  const activeIndex =
    boundary == null
      ? -1
      : tokens.findIndex((t) => boundary >= t.start && boundary < t.end);

  // Durante la voz alta, la palabra leída se mantiene centrada en el panel.
  React.useEffect(() => {
    if (activeIndex < 0 || paused) return;
    const el = textScrollRef.current?.querySelector<HTMLElement>(
      '[data-active="true"]'
    );
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeIndex, paused]);

  /** Dibuja el texto entre dos caracteres, con las palabras clave tocables. */
  function renderRange(from: number, to: number) {
    const parts: React.ReactNode[] = [];
    let cursor = from;
    tokens.forEach((t, i) => {
      if (t.end <= from || t.start >= to) return;
      if (t.start > cursor) {
        parts.push(
          <React.Fragment key={`g${i}`}>{text.slice(cursor, t.start)}</React.Fragment>
        );
      }
      const active = i === activeIndex;
      if (t.keyword) {
        // span con rol de botón: a diferencia de <button>, el texto sigue
        // siendo seleccionable y copiable como texto normal.
        parts.push(
          <span
            key={`w${i}`}
            role="button"
            tabIndex={0}
            onClick={() => handleWord(t)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleWord(t);
              }
            }}
            data-active={active || undefined}
            className={cn(
              "cursor-pointer rounded-[2px] font-semibold text-primary underline decoration-primary/50 decoration-dotted underline-offset-4 transition-colors hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active && "bg-[hsl(var(--highlight))] text-foreground decoration-solid"
            )}
          >
            {t.raw}
          </span>
        );
      } else {
        parts.push(
          <span
            key={`w${i}`}
            role="button"
            tabIndex={0}
            onClick={() => handleWord(t)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                handleWord(t);
              }
            }}
            data-active={active || undefined}
            className={cn(
              "cursor-pointer rounded-[2px] transition-colors hover:bg-black/5 dark:hover:bg-white/10",
              active && "bg-[hsl(var(--highlight))]"
            )}
          >
            {t.raw}
          </span>
        );
      }
      cursor = t.end;
    });
    if (cursor < to) {
      parts.push(<React.Fragment key="end">{text.slice(cursor, to)}</React.Fragment>);
    }
    return parts;
  }

  function toggleReveal(word: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(word)) next.delete(word);
      else next.add(word);
      return next;
    });
  }

  /** Sinónimo y significado en español de una palabra, si existen en el catálogo. */
  function vocabInfo(word: string): { synonym?: string; spanish?: string } | null {
    if (useDictionary) {
      const e = dictionary[word];
      return e ? { synonym: e.synonym, spanish: e.spanish } : null;
    }
    const k = keywordMap.get(word);
    return k ? { synonym: k.synonym, spanish: k.spanish } : null;
  }

  /**
   * Lista de palabras del rango: cada una con su sinónimo a la vista y el
   * significado en español censurado hasta que el usuario lo descubre.
   */
  function renderVocabStrip(from: number, to: number, heading: string) {
    const items = new Map<string, { token: Token; synonym?: string; spanish?: string }>();
    for (const t of tokens) {
      if (!t.keyword || t.start < from || t.end > to || items.has(t.word)) continue;
      const info = vocabInfo(t.word);
      if (!info) continue;
      items.set(t.word, { token: t, ...info });
    }
    if (items.size === 0) return null;
    return (
      <div className="border-t px-5 py-4 sm:px-8">
        <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {heading} · {items.size}
        </p>
        <ul className="scroll-fina grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
          {[...items.entries()].map(([word, item]) => {
            const shown = revealed.has(word);
            return (
              <li
                key={word}
                className="flex items-start justify-between gap-3 rounded-lg border bg-background px-3 py-2.5"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => handleWord(item.token)}
                    className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                  >
                    {item.token.raw}
                  </button>
                  {item.synonym && (
                    <p className="text-sm text-muted-foreground">≈ {item.synonym}</p>
                  )}
                </div>
                {item.spanish && (
                  <button
                    type="button"
                    onClick={() => toggleReveal(word)}
                    aria-pressed={shown}
                    className="shrink-0 rounded-md px-2 py-0.5 text-right text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className={cn("block", !shown && "select-none blur-[3px]")}>
                      {item.spanish}
                    </span>
                    <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                      {shown ? "ocultar" : "toca para ver"}
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  function handleTextScroll() {
    const el = textScrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setProgress(max > 0 ? Math.min(1, el.scrollTop / max) : 0);
  }

  /**
   * Panel con la palabra seleccionada (o una pista si aún no se elige nada).
   * En pantallas anchas vive en una columna lateral propia.
   */
  function renderWordPanel({ side }: { side: boolean }) {
    return (
      <div
        ref={panelRef}
        role={side ? "region" : "dialog"}
        aria-label="Significado de la palabra"
        aria-live="polite"
        className={cn(
          side
            ? "scroll-fina border-t px-5 pb-6 pt-4 sm:px-6 xl:min-h-0 xl:w-80 xl:shrink-0 xl:overflow-y-auto xl:border-l xl:border-t-0 xl:px-6 xl:pb-6"
            : "animate-fade-in-up fixed inset-x-0 bottom-0 z-[70] max-h-[62dvh] overflow-y-auto rounded-t-2xl border-t bg-background px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3 shadow-[0_-16px_40px_-18px_hsl(var(--foreground)/0.45)] sm:bottom-6 sm:left-1/2 sm:w-[30rem] sm:-translate-x-1/2 sm:rounded-2xl sm:border sm:pb-5"
        )}
      >
        {!side && (
          <div className="mb-2 flex items-center justify-between">
            <span className="mx-auto h-1 w-10 rounded-full bg-border sm:hidden" aria-hidden />
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Cerrar"
              className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
        {selected ? (
          <Card className="animate-fade-in-up border-l-2 border-l-primary bg-muted/30">
            <CardContent className="space-y-3 p-5">
              {selected.loading ? (
                <>
                  <h4 className="text-xl font-bold">{selected.word}</h4>
                  <p className="text-sm text-muted-foreground">
                    Buscando el significado de «{selected.word}»…
                  </p>
                </>
              ) : selected.missing ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-xl font-bold">{selected.word}</h4>
                    <HearWordButton
                      word={selected.word}
                      onClick={hearWord}
                      disabled={!hasSpeech}
                    />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    No encontramos un significado para «{selected.word}».
                    Revisa que esté bien escrita.
                  </p>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-xl font-bold">{selected.word}</h4>
                    <HearWordButton
                      word={selected.word}
                      onClick={hearWord}
                      disabled={!hasSpeech}
                    />
                    {selected.synonym && (
                      <Badge variant="secondary" className="font-normal">
                        ≈ {selected.synonym}
                      </Badge>
                    )}
                  </div>
                  {selected.definition && (
                    <p className="text-sm">
                      <span className="text-muted-foreground">
                        Definición (en inglés):{" "}
                      </span>
                      {selected.definition}
                    </p>
                  )}
                  {selected.translation && (
                    <p>
                      <span className="text-sm text-muted-foreground">
                        Oración traducida:{" "}
                      </span>
                      <span className="italic">
                        {renderTranslation(selected.translation, selected.word)}
                      </span>
                    </p>
                  )}
                  {selected.sentence && (
                    <p className="text-sm italic text-muted-foreground">
                      Oración de origen: “{selected.sentence}”
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {selected.spanish && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        onClick={() => setShowSpanish((v) => !v)}
                      >
                        {showSpanish ? (
                          <EyeOff aria-hidden />
                        ) : (
                          <Eye aria-hidden />
                        )}
                        {showSpanish ? "Ocultar en español" : "Ver en español"}
                      </Button>
                    )}
                    {saved === selected.word ? (
                      <Button size="sm" variant="secondary" className="rounded-full" disabled>
                        <Check aria-hidden />
                        Guardada
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        className="rounded-full"
                        onClick={() => saveWord(selected)}
                      >
                        <BookmarkPlus aria-hidden />
                        Guardar en mi lista
                      </Button>
                    )}
                  </div>
                  {showSpanish && selected.spanish && (
                    <p className="text-sm">
                      <span className="text-muted-foreground">
                        En español:{" "}
                      </span>
                      {selected.spanish}
                    </p>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        ) : (
          side && (
            <p className="hidden items-start gap-2 text-sm leading-relaxed text-muted-foreground xl:flex">
              <Hand className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--rosa))]" aria-hidden />
              Toca una palabra resaltada para ver su definición, sinónimo y
              traducción, escucharla o guardarla en tu lista.
            </p>
          )
        )}
      </div>
    );
  }

  /** Selector «Por bloques | Completo». */
  function renderModeToggle() {
    const options: { id: ReadMode; label: string }[] = [
      { id: "bloques", label: "Por bloques" },
      { id: "completo", label: "Completo" },
    ];
    return (
      <div
        role="group"
        aria-label="Forma de leer"
        className="inline-flex items-center rounded-full border bg-background p-0.5 text-xs font-medium"
      >
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => setMode(o.id)}
            aria-pressed={mode === o.id}
            className={cn(
              "rounded-full px-3 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              mode === o.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }

  /** Botón «Aa» con tipografía y fondo de la lectura. */
  function renderAaButton() {
    const fonts: { id: ReaderFont; label: string }[] = [
      { id: "sans", label: "Sans" },
      { id: "serif", label: "Serif" },
    ];
    const themes = (Object.keys(READER_THEMES) as ReaderTheme[]).map((id) => ({
      id,
      label: READER_THEMES[id].label,
    }));
    const option = (active: boolean) =>
      cn(
        "flex-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:text-foreground"
      );
    return (
      <>
        <button
          type="button"
          onClick={() => setAaOpen((v) => !v)}
          aria-expanded={aaOpen}
          aria-label="Ajustes de lectura"
          className="inline-flex h-8 items-center justify-center rounded-full border bg-background px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Aa
        </button>
        {aaOpen && (
          <div
            role="dialog"
            aria-label="Ajustes de lectura"
            className="animate-fade-in-up absolute right-0 top-full z-30 mt-2 w-64 space-y-3 rounded-xl border bg-popover p-3 text-popover-foreground shadow-lg"
          >
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Tipografía</p>
              <div className="flex gap-1 rounded-full border bg-background p-0.5">
                {fonts.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={readerFont === f.id}
                    onClick={() => setReaderFont(f.id)}
                    className={option(readerFont === f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Fondo</p>
              <div className="flex gap-1 rounded-full border bg-background p-0.5">
                {themes.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={readerTheme === t.id}
                    onClick={() => setReaderTheme(t.id)}
                    className={option(readerTheme === t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  function renderCard(heightClass: string, wide: boolean) {
    return (
      <Card
        className={cn(
          "animate-fade-in-up flex flex-col overflow-hidden",
          heightClass
        )}
      >
        {/* Barra de progreso de lectura */}
        <div
          className="h-1 w-full shrink-0 bg-muted"
          role="progressbar"
          aria-label="Progreso de lectura"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(displayProgress * 100)}
        >
          <div
            className="h-full bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--oro))] transition-[width] duration-300"
            style={{ width: `${Math.round(displayProgress * 100)}%` }}
          />
        </div>

        <div className="space-y-2 border-b px-5 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            {badges.map((b, i) => (
              <Badge
                key={b}
                variant={i === 0 ? "default" : i === 1 ? "secondary" : "outline"}
              >
                {b}
              </Badge>
            ))}
          </div>
          <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
            {title}
          </h2>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1 text-sm text-muted-foreground">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <Type className="h-3.5 w-3.5" aria-hidden />
                {wordCount} palabras
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Timer className="h-3.5 w-3.5" aria-hidden />~
                {readingMinutes} min de lectura
              </span>
            </div>
            <div className="relative flex items-center gap-2">
              {renderAaButton()}
              {renderModeToggle()}
            </div>
          </div>
        </div>

        {/* Barra de audio y ajustes */}
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-2.5 sm:px-5">
          <Button
            onClick={handlePlay}
            disabled={!hasSpeech}
            className="rounded-full"
          >
            {playing ? (
              paused ? (
                <Play aria-hidden />
              ) : (
                <Pause aria-hidden />
              )
            ) : (
              <Volume2 aria-hidden />
            )}
            {playing ? (paused ? "Reanudar" : "Pausar") : isBlockMode ? "Escuchar bloque" : "Escuchar"}
          </Button>
          <div
            role="group"
            aria-label="Tipo de voz"
            className="flex items-center gap-0.5 rounded-full border bg-background/70 p-0.5"
          >
            {(
              [
                { id: "estandar", label: "Estándar" },
                { id: "natural", label: "Natural" },
              ] as { id: VoiceMode; label: string }[]
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={voice === v.id}
                disabled={v.id === "natural" && !neuralSupported()}
                onClick={() => changeVoice(v.id)}
                title={
                  v.id === "natural"
                    ? "Voz natural (Kokoro). La primera vez descarga unos 90 MB y después queda en caché."
                    : "Voz del navegador"
                }
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40",
                  voice === v.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
          {playing && (
            <Button
              variant="outline"
              className="rounded-full"
              onClick={handleStop}
            >
              <Square aria-hidden />
              Detener
            </Button>
          )}
          <div className="flex min-w-40 flex-1 items-center gap-2 px-1 sm:min-w-56">
            <span className="whitespace-nowrap text-sm text-muted-foreground">
              Velocidad
            </span>
            <Slider
              value={rate}
              min={0.5}
              max={1.5}
              step={0.1}
              onChange={handleRateChange}
              aria-label="Velocidad de lectura"
            />
            <span className="w-9 text-right text-sm tabular-nums text-muted-foreground">
              {rate.toFixed(1)}x
            </span>
          </div>
          {/* Tamaño de letra del texto */}
          <div
            className="flex items-center gap-0.5 rounded-full border bg-background/70 p-0.5"
            role="group"
            aria-label="Tamaño de letra"
          >
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.max(0, s - 1))}
              disabled={fontScale === 0}
              aria-label="Letra más pequeña"
              className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:hover:bg-transparent"
            >
              A−
            </button>
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.min(2, s + 1))}
              disabled={fontScale === 2}
              aria-label="Letra más grande"
              className="flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:hover:bg-transparent"
            >
              A+
            </button>
          </div>
          {/* Pantalla completa: solo icono y la etiqueta que hace falta */}
          <button
            type="button"
            onClick={() => setImmersive((v) => !v)}
            aria-pressed={immersive}
            title={immersive ? "Salir de pantalla completa (Esc)" : "Pantalla completa"}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {immersive ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden />
            )}
            {immersive ? "Salir" : "Pantalla completa"}
          </button>
        </div>
        {voice === "natural" && neuralStatus === "loading" && (
          <p className="border-b bg-muted/20 px-5 py-2 text-sm text-muted-foreground">
            Descargando la voz natural: {neuralProgress}%. Solo pasa la primera vez.
          </p>
        )}
        {voiceError && (
          <p className="border-b bg-muted/20 px-5 py-2 text-sm text-destructive">
            {voiceError}
          </p>
        )}
        {!hasSpeech && (
          <p className="border-b bg-muted/20 px-5 py-2 text-sm text-destructive">
            Tu navegador no soporta lectura en voz alta (Web Speech API).
          </p>
        )}

        {/* Texto (y columna lateral en pantallas anchas) */}
        <CardContent className="flex min-h-0 flex-1 flex-col px-0 py-0">
          <div
            className={cn(
              "flex min-h-0 flex-1 flex-col",
              wide && "xl:flex-row"
            )}
          >
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div
                ref={textScrollRef}
                onScroll={handleTextScroll}
                style={{
                  backgroundColor: READER_THEMES[readerTheme].bg,
                  color: READER_THEMES[readerTheme].fg,
                  fontFamily:
                    readerFont === "sans"
                      ? "var(--font-inter), system-ui, sans-serif"
                      : "Georgia, 'Times New Roman', serif",
                }}
                className="scroll-fina min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 xl:px-10"
              >
                <p
                  className={cn(
                    "mx-auto max-w-[62ch] leading-[1.75] text-pretty whitespace-pre-line transition-[font-size] duration-200",
                    fontScale === 0 && "text-[1.02rem]",
                    fontScale === 1 && "text-[1.125rem] sm:text-xl",
                    fontScale === 2 && "text-xl sm:text-[1.6rem] sm:leading-[1.7]"
                  )}
                >
                  {isBlockMode
                    ? renderRange(currentBlock.start, currentBlock.end)
                    : renderRange(0, text.length)}
                </p>
              </div>

              {isBlockMode
                ? renderVocabStrip(currentBlock.start, currentBlock.end, "En este bloque")
                : renderVocabStrip(0, text.length, "Palabras de la lectura")}

              {/* Navegación por bloques: entiendes el bloque, pasas al siguiente */}
              {isBlockMode && (
                <div className="flex items-center justify-between gap-3 border-t bg-background/90 px-4 py-3 backdrop-blur sm:px-6">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={goPrev}
                    disabled={safeIndex === 0}
                    aria-label="Bloque anterior"
                  >
                    <ChevronLeft aria-hidden />
                    <span className="hidden sm:inline">Anterior</span>
                  </Button>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    Bloque {safeIndex + 1} de {blocks.length}
                  </span>
                  {isLastBlock ? (
                    <Button size="sm" className="rounded-full" onClick={goNext}>
                      <RotateCcw aria-hidden />
                      Volver al inicio
                    </Button>
                  ) : (
                    <Button size="sm" className="rounded-full" onClick={goNext}>
                      <Check aria-hidden />
                      Entendido, siguiente
                      <ArrowRight aria-hidden />
                    </Button>
                  )}
                </div>
              )}
            </div>
            {wide
              ? renderWordPanel({ side: true })
              : selected && renderWordPanel({ side: false })}
          </div>
        </CardContent>
      </Card>
    );
  }

  /*
   * Envoltorio propio: evita que utilidades de espaciado de la página
   * (space-y-*) inyecten márgenes en el overlay fijo.
   */
  return (
    <div className="w-full">
      {immersive ? (
        <div
          className="fixed inset-0 z-50 animate-fade-in bg-background"
          role="dialog"
          aria-modal="true"
          aria-label="Lectura en pantalla completa"
        >
          <div className="mx-auto flex h-dvh w-full max-w-3xl flex-col px-3 pb-3 pt-3 sm:px-6 sm:pt-8">
            {renderCard("min-h-0 flex-1", false)}
          </div>
        </div>
      ) : (
        renderCard(
          "min-h-[calc(100dvh-13rem)] sm:min-h-[calc(100dvh-14rem)]",
          true
        )
      )}
    </div>
  );
}
