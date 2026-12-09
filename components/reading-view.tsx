"use client";

import * as React from "react";
import {
  BookmarkPlus,
  Check,
  Eye,
  EyeOff,
  Pause,
  Play,
  Square,
  Volume2,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  const [boundary, setBoundary] = React.useState<number | null>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setHasSpeech(speechSupported());
    return () => stopSpeech();
  }, []);

  // Al cambiar de texto se reinicia la selección y la voz.
  React.useEffect(() => {
    setSelected(null);
    setShowSpanish(false);
    setSaved(null);
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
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

  function handleStop() {
    stopSpeech();
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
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

  const activeIndex =
    boundary == null
      ? -1
      : tokens.findIndex((t) => boundary >= t.start && boundary < t.end);

  const renderedText = (() => {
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
            className={cn(
              "rounded-sm px-0.5 font-medium text-primary underline decoration-primary/40 decoration-dotted underline-offset-4 transition-colors hover:decoration-solid hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active && "bg-[hsl(var(--highlight))] text-foreground"
            )}
          >
            {t.raw}
          </button>
        );
      } else {
        parts.push(
          <span
            key={`w${i}`}
            className={cn(active && "rounded-sm bg-[hsl(var(--highlight))] px-0.5")}
          >
            {t.raw}
          </span>
        );
      }
      cursor = t.end;
    });
    parts.push(<React.Fragment key="end">{text.slice(cursor)}</React.Fragment>);
    return parts;
  })();

  return (
    <Card className="overflow-hidden">
      <CardHeader className="space-y-3">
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
        <CardTitle className="text-2xl">{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2.5">
          <Button onClick={handlePlay} disabled={!hasSpeech}>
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
            <Button variant="outline" onClick={handleStop}>
              <Square aria-hidden />
              Detener
            </Button>
          )}
          <div className="flex min-w-56 flex-1 items-center gap-2 px-1">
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
        </div>
        {!hasSpeech && (
          <p className="text-sm text-destructive">
            Tu navegador no soporta lectura en voz alta (Web Speech API).
          </p>
        )}

        <p className="font-serif text-[1.1rem] leading-loose sm:text-lg">
          {renderedText}
        </p>

        {selected && (
          <div ref={panelRef} role="region" aria-live="polite">
            <Card className="border-l-4 border-l-primary bg-muted/40">
              <CardContent className="space-y-3 pt-6">
              {selected.missing ? (
                <>
                  <p className="font-semibold">
                    «{selected.word}» no está en el catálogo local.
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Esta versión de Linguae funciona sin conexión a internet:
                    solo conocemos las palabras del catálogo incluido. Prueba con
                    otra palabra o guarda palabras desde las lecturas del
                    catálogo.
                  </p>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h4 className="text-xl font-bold">{selected.word}</h4>
                    {selected.synonym && (
                      <p className="text-sm">
                        <span className="text-muted-foreground">Sinónimo: </span>
                        {selected.synonym}
                      </p>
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
                      <Button size="sm" variant="secondary" disabled>
                        <Check aria-hidden />
                        Guardada en mi lista
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => saveWord(selected)}>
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
          </div>
        )}
      </CardContent>
    </Card>
  );
}
