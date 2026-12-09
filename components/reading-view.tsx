"use client";

import * as React from "react";
import {
  BookmarkPlus,
  Check,
  Eye,
  EyeOff,
  Hand,
  Maximize2,
  Minimize2,
  Pause,
  Play,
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
}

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
  /** Progreso (0–1) del scroll del panel de texto. */
  const [progress, setProgress] = React.useState(0);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const textScrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setHasSpeech(speechSupported());
    return () => stopSpeech();
  }, []);

  // Al cambiar de texto se reinicia la selección, la voz y el modo pantalla completa.
  React.useEffect(() => {
    setSelected(null);
    setShowSpanish(false);
    setSaved(null);
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
    setImmersive(false);
    setProgress(0);
    stopSpeech();
  }, [text]);

  // Al seleccionar una palabra, el panel se trae a la vista (útil en pantallas pequeñas).
  React.useEffect(() => {
    if (selected) {
      panelRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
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

  function speakFrom(from: number) {
    speak({
      text,
      rate,
      fromIndex: from,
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

  function handlePlay() {
    if (!playing) {
      speakFrom(0);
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

  // Cambiar la velocidad mientras se lee reinicia la lectura desde la palabra actual.
  const restartTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  function handleRateChange(value: number) {
    setRate(value);
    if (playing) {
      if (restartTimer.current) clearTimeout(restartTimer.current);
      restartTimer.current = setTimeout(() => {
        speakFrom(boundary ?? 0);
      }, 250);
    }
  }

  function handleWord(token: Token) {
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
        setSelected({ word: token.raw, missing: true });
      }
      return;
    }
    const k = keywordMap.get(token.word);
    if (!k) return;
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

  const renderedText = React.useMemo(() => {
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    tokens.forEach((t, i) => {
      if (t.start > cursor) {
        parts.push(
          <React.Fragment key={`g${i}`}>{text.slice(cursor, t.start)}</React.Fragment>
        );
      }
      const active = i === activeIndex;
      if (t.keyword) {
        parts.push(
          <button
            key={`w${i}`}
            type="button"
            onClick={() => handleWord(t)}
            data-active={active || undefined}
            className={cn(
              "rounded-sm px-0.5 font-medium text-primary underline decoration-primary/40 decoration-dotted underline-offset-4 transition-colors hover:decoration-solid hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active && "bg-[hsl(var(--highlight))] text-foreground decoration-solid"
            )}
          >
            {t.raw}
          </button>
        );
      } else {
        parts.push(
          <span
            key={`w${i}`}
            data-active={active || undefined}
            className={cn(
              "rounded-sm px-0.5 transition-colors",
              active && "bg-[hsl(var(--highlight))]"
            )}
          >
            {t.raw}
          </span>
        );
      }
      cursor = t.end;
    });
    parts.push(<React.Fragment key="end">{text.slice(cursor)}</React.Fragment>);
    return parts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tokens, activeIndex]);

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
        role="region"
        aria-live="polite"
        className={cn(
          side
            ? "scroll-fina border-t px-5 pb-24 pt-4 sm:px-6 xl:min-h-0 xl:w-80 xl:shrink-0 xl:overflow-y-auto xl:border-l xl:border-t-0 xl:px-6 xl:pb-6"
            : "border-t px-5 pb-5 pt-4 sm:px-6"
        )}
      >
        {selected ? (
          <Card className="animate-fade-in-up border-l-2 border-l-primary bg-muted/30">
            <CardContent className="space-y-3 p-5">
              {selected.missing ? (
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
                    «{selected.word}» no está en el catálogo local. Prueba
                    con otra palabra.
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
          className="h-0.5 w-full shrink-0 bg-muted"
          role="progressbar"
          aria-label="Progreso de lectura"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
        >
          <div
            className="h-full bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--oro))] transition-[width] duration-150"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        <div className="space-y-2.5 border-b px-5 py-4 sm:px-6">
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
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Type className="h-3.5 w-3.5" aria-hidden />
              {wordCount} palabras
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5" aria-hidden />~
              {readingMinutes} min de lectura
            </span>
          </div>
        </div>

        {/* Barra de audio: siempre visible mientras se lee */}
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
            {playing ? (paused ? "Reanudar" : "Pausar") : "Escuchar"}
          </Button>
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
        </div>
        {!hasSpeech && (
          <p className="border-b bg-muted/20 px-5 py-2 text-sm text-destructive">
            Tu navegador no soporta lectura en voz alta (Web Speech API).
          </p>
        )}

        {/* Panel de texto (y columna lateral en pantallas anchas) */}
        <CardContent className="flex min-h-0 flex-1 flex-col px-0 py-0">
          <div
            className={cn(
              "flex min-h-0 flex-1 flex-col",
              wide && "xl:flex-row"
            )}
          >
            <div
              ref={textScrollRef}
              onScroll={handleTextScroll}
              className="scroll-fina min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-6 xl:px-8"
            >
              <p
                className={cn(
                  "mx-auto max-w-[62ch] font-serif leading-loose text-pretty transition-[font-size] duration-200",
                  fontScale === 0 && "text-[1.05rem]",
                  fontScale === 1 && "text-lg sm:text-xl",
                  fontScale === 2 && "text-xl sm:text-2xl"
                )}
              >
                {renderedText}
              </p>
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
   * (space-y-*) inyecten márgenes en el overlay fijo y en la píldora.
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
          <div className="mx-auto flex h-dvh w-full max-w-3xl flex-col px-3 pb-24 pt-4 sm:px-6 sm:pt-8">
            {renderCard("min-h-0 flex-1", false)}
          </div>
        </div>
      ) : (
        renderCard("min-h-[calc(100dvh-16rem)] sm:min-h-[calc(100dvh-15rem)]", true)
      )}

      {/* Píldora flotante de pantalla completa */}
      <button
        type="button"
        onClick={() => setImmersive((v) => !v)}
        aria-pressed={immersive}
        title={
          immersive
            ? "Salir de pantalla completa (Esc)"
            : "Leer en pantalla completa"
        }
        className="fixed bottom-5 right-4 z-[60] inline-flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition-all duration-300 hover:scale-[1.03] hover:bg-primary/90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:right-6"
      >
        {immersive ? (
          <Minimize2 className="h-4 w-4" aria-hidden />
        ) : (
          <Maximize2 className="h-4 w-4" aria-hidden />
        )}
        {immersive ? (
          <>
            <span className="sm:hidden">Salir</span>
            <span className="hidden sm:inline">Salir de pantalla completa</span>
          </>
        ) : (
          "Pantalla completa"
        )}
      </button>
    </div>
  );
}
