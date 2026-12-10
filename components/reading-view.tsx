"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Pencil,
  BookmarkPlus,
  Check,
  ChevronLeft,
  Eraser,
  Highlighter,
  Pause,
  Play,
  RotateCcw,
  Square,
  Timer,
  Type,
  Volume2,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { dictionary, type Keyword } from "@/lib/content";
import { lookupWord } from "@/lib/define";
import { db } from "@/lib/db";
import {
  detectVoices,
  pauseSpeech,
  resumeSpeech,
  speak,
  speechSupported,
  stopSpeech,
} from "@/lib/speech";
import { cn } from "@/lib/utils";

/** Información que se muestra en la burbuja de una palabra. */
interface WordInfo {
  word: string;
  synonym?: string;
  definition?: string;
  translation?: string;
  spanish?: string;
  /** Oración de origen (frase del texto donde aparece la palabra). */
  sentence?: string;
  /** true cuando no se encontró significado en ningún lado. */
  missing?: boolean;
  /** true mientras se busca el significado en servicios externos. */
  loading?: boolean;
}

interface Token {
  /** Texto tal como aparece en la lectura. */
  raw: string;
  /** Forma limpia y en minúsculas, para buscar en el catálogo. */
  word: string;
  start: number;
  end: number;
  /** true si la palabra tiene entrada en el catálogo (se marca en negritas). */
  keyword: boolean;
}

/** Párrafo de lectura: un párrafo del texto (se parte solo si es muy largo). */
interface Block {
  start: number;
  end: number;
}

/** Subrayado de un trozo del texto, por posición de carácter. */
interface Mark {
  from: number;
  to: number;
}

type ReadMode = "bloques" | "completo";
type ReaderFont = "sans" | "serif";

/** Temas de la superficie de lectura (solo el texto, no toda la página). */
const READER_THEMES = {
  auto: {
    label: "Automático",
    bg: "hsl(var(--card))",
    fg: "hsl(var(--card-foreground))",
  },
  papel: { label: "Papel", bg: "#fbf8f1", fg: "#1f1b16" },
  sepia: { label: "Sepia", bg: "#f4ecd8", fg: "#3b2f1e" },
  oscuro: { label: "Oscuro", bg: "#171513", fg: "#e6dfd0" },
} as const;
type ReaderTheme = keyof typeof READER_THEMES;
/** Velocidades disponibles: tres botones, sin deslizador. */
const SPEEDS = [0.5, 0.75, 1] as const;

/** Interlineado y ancho de columna del modo libro. */
const LINE_HEIGHTS = { compacto: 1.6, normal: 1.8, amplio: 2 } as const;
const MEASURES = { estrecho: "56ch", medio: "66ch", ancho: "76ch" } as const;
type LineId = keyof typeof LINE_HEIGHTS;
type MeasureId = keyof typeof MEASURES;

/** Un párrafo por bloque. Solo se parte si el párrafo pasa de estos caracteres. */
const MAX_BLOCK_SENTENCES = Number.POSITIVE_INFINITY;
const MAX_BLOCK_CHARS = 700;
/** Sin suscripciones: el valor del navegador no cambia durante la sesión. */
const noopSubscribe = () => () => {};

/** Mitad del ancho de la burbuja, para que no se salga de la pantalla. */
const BUBBLE_HALF_WIDTH = 150;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Palabras del texto, en orden. `keywords` marca las que tienen entrada en el catálogo. */
function tokenize(text: string, keywords: Set<string>): Token[] {
  const tokens: Token[] = [];
  // Letras Unicode: «Señora» y «Ríos» deben ser una sola palabra, no fragmentos.
  const re = /\p{L}[\p{L}'’-]*/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const word = raw.toLowerCase().replace(/['’]s$/, "");
    tokens.push({
      raw,
      word,
      start: m.index,
      end: m.index + raw.length,
      keyword: keywords.has(word),
    });
  }
  return tokens;
}

/** Palabra que contiene una posición, por búsqueda binaria (tokens ordenados). */
function findTokenAt(tokens: Token[], pos: number): Token | null {
  let lo = 0;
  let hi = tokens.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const t = tokens[mid];
    if (pos < t.start) hi = mid - 1;
    else if (pos >= t.end) lo = mid + 1;
    else return t;
  }
  return null;
}

/** Trozo de texto con su palabra (si la hay) y si está subrayado. */
interface Segment {
  a: number;
  b: number;
  tok: Token | null;
  marked: boolean;
}

/**
 * Corta el rango [from, to) en trozos según palabras y subrayados. Se calcula
 * una sola vez por texto, bloque y subrayado; al leer en voz alta no se repite.
 */
function buildSegments(
  tokens: Token[],
  marks: Mark[],
  from: number,
  to: number
): Segment[] {
  const cuts = new Set<number>([from, to]);
  for (const t of tokens) {
    if (t.end <= from) continue;
    if (t.start >= to) break;
    cuts.add(Math.max(from, t.start));
    cuts.add(Math.min(to, t.end));
  }
  for (const m of marks) {
    if (m.to <= from || m.from >= to) continue;
    cuts.add(Math.max(from, m.from));
    cuts.add(Math.min(to, m.to));
  }
  const points = [...cuts].sort((x, y) => x - y);
  const out: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (b <= a) continue;
    out.push({
      a,
      b,
      tok: findTokenAt(tokens, a),
      marked: marks.some((m) => a >= m.from && b <= m.to),
    });
  }
  return out;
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

/**
 * Posición de carácter dentro del texto de un nodo. Cada trozo renderizado
 * lleva data-s con su posición inicial, así que el desplazamiento dentro
 * del nodo de texto se suma a esa base.
 */
function absoluteOffset(node: Node, offset: number): number | null {
  if (node.nodeType !== Node.TEXT_NODE) return null;
  const host = (node.parentElement ?? null)?.closest<HTMLElement>("[data-s]");
  if (!host) return null;
  return Number(host.dataset.s) + offset;
}

interface ReadingViewProps {
  title: string;
  description?: string;
  text: string;
  /** Título de la lectura (o "Texto propio") usado como origen al guardar. */
  source: string;
  /** Palabras clave del catálogo (modo lecturas). */
  keywords?: Keyword[];
  /** Modo texto propio: las palabras se buscan en el diccionario local y, si no están, en internet. */
  useDictionary?: boolean;
  badges?: string[];
  /** "libro": diseño sobrio tipo página de lectura, sin tarjeta. */
  variant?: "tarjeta" | "libro";
  /** Solo en "libro": vuelve a la pantalla de edición del texto. */
  onBack?: () => void;
}

export function ReadingView({
  title,
  description,
  text,
  source,
  keywords = [],
  useDictionary = false,
  badges = [],
  variant = "tarjeta",
  onBack,
}: ReadingViewProps) {
  const isLibro = variant === "libro";
  const keywordMap = React.useMemo(
    () => new Map(keywords.map((k) => [k.word.toLowerCase(), k])),
    [keywords]
  );
  /** Palabras del diccionario que se resaltan en negritas en texto propio (las básicas no). */
  const dictKeys = React.useMemo(
    () => new Set(Object.keys(dictionary).filter((k) => !dictionary[k].basica)),
    []
  );

  const tokens = React.useMemo(
    () =>
      tokenize(
        text,
        useDictionary ? dictKeys : new Set(keywordMap.keys())
      ),
    [text, useDictionary, dictKeys, keywordMap]
  );

  const blocks = React.useMemo(() => buildBlocks(text), [text]);

  const [mode, setMode] = React.useState<ReadMode>("bloques");
  const [blockIndex, setBlockIndex] = React.useState(0);
  const [selected, setSelected] = React.useState<WordInfo | null>(null);
  /** Burbuja de la palabra: posición en pantalla (coordenadas del viewport). */
  const [bubble, setBubble] = React.useState<{
    x: number;
    y: number;
    below: boolean;
  } | null>(null);
  const [bubbleRevealed, setBubbleRevealed] = React.useState(false);
  const [saved, setSaved] = React.useState<string | null>(null);
  const hasSpeech = React.useSyncExternalStore(noopSubscribe, speechSupported, () => false);
  /** Nombre de la voz en inglés, null si no hay ninguna instalada. */
  const [englishVoice, setEnglishVoice] = React.useState<string | null | undefined>(
    undefined
  );
  /** Todas las voces que ve el navegador, para diagnosticar el problema. */
  const [voiceNames, setVoiceNames] = React.useState<string[]>([]);
  const [checkingVoices, setCheckingVoices] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  /** true si el navegador no reprodujo la voz ni tras reintentar. */
  const [voiceStalled, setVoiceStalled] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const [rate, setRate] = React.useState(1);
  /** Tamaño de letra del texto: 0 normal, 1 grande, 2 muy grande. */
  const [fontScale, setFontScale] = React.useState(1);
  const [boundary, setBoundary] = React.useState<number | null>(null);
  /** Hasta dónde se ha leído: lo anterior queda marcado suave en el texto. */
  const [spokenPos, setSpokenPos] = React.useState(0);
  /** Progreso (0–1) del scroll en modo completo. */
  const [progress, setProgress] = React.useState(0);
  /** Palabras cuyo significado en español ya se mostró en la lista de palabras. */
  const [revealed, setRevealed] = React.useState<Set<string>>(() => new Set());
  const [readerTheme, setReaderTheme] = React.useState<ReaderTheme>("auto");
  const [readerFont, setReaderFont] = React.useState<ReaderFont>("sans");
  const [aaOpen, setAaOpen] = React.useState(false);
  const [fontPx, setFontPx] = React.useState(18);
  const [lineId, setLineId] = React.useState<LineId>("normal");
  const [measure, setMeasure] = React.useState<MeasureId>("medio");
  const [libroSettings, setLibroSettings] = React.useState(false);
  /** Enlace a la configuración de voz del sistema (solo Windows, donde el enlace funciona). */
  const settingsHref = React.useSyncExternalStore(
    noopSubscribe,
    () => (/Windows/i.test(navigator.userAgent) ? "ms-settings:speech" : null),
    () => null
  );
  /** Subrayados de esta lectura (viven en la página; se pierden al recargar). */
  const [marks, setMarks] = React.useState<Mark[]>([]);
  /** Barra flotante que aparece al seleccionar texto para subrayar. */
  const [selBar, setSelBar] = React.useState<{
    x: number;
    y: number;
    from: number;
    to: number;
  } | null>(null);
  /** Número de búsqueda: evita que una respuesta tardía reemplace a otra palabra. */
  const lookupSeq = React.useRef(0);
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
  const rangeFrom = isBlockMode ? currentBlock.start : 0;
  const rangeTo = isBlockMode ? currentBlock.end : text.length;
  const segments = React.useMemo(
    () => buildSegments(tokens, marks, rangeFrom, rangeTo),
    [tokens, marks, rangeFrom, rangeTo]
  );

  React.useEffect(() => {
    let alive = true;
    void detectVoices().then((info) => {
      if (!alive) return;
      setEnglishVoice(info.english);
      setVoiceNames(info.all);
    });
    return () => {
      alive = false;
      stopSpeech();
    };
  }, []);

  /** Vuelve a leer las voces del navegador (botón «Volver a comprobar»). */
  function checkVoices() {
    setCheckingVoices(true);
    void detectVoices().then((info) => {
      setEnglishVoice(info.english);
      setVoiceNames(info.all);
      setCheckingVoices(false);
    });
  }

  // Escape cierra la burbuja o la barra de subrayado; un clic fuera también.
  React.useEffect(() => {
    if (!bubble && !selBar) return;
    const close = () => {
      setBubble(null);
      setSelBar(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target?.closest("[data-word-bubble],[data-sel-bar],[data-s]")) return;
      close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [bubble, selBar]);

  // Modo libro: la página entera hace scroll. Calcula el progreso de lectura.
  React.useEffect(() => {
    if (!isLibro) return;
    const onScroll = () => {
      const el = textScrollRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const scrolled = -rect.top;
      setProgress(total > 0 ? Math.min(1, Math.max(0, scrolled / total)) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isLibro]);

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

  /** Lee desde un carácter hasta el final del bloque (o del texto en modo completo). */
  function speakFrom(from: number) {
    setSpokenPos(from);
    setVoiceStalled(false);
    speak({
      onStalled: () => {
        setVoiceStalled(true);
        setPlaying(false);
        setPaused(false);
        setBoundary(null);
      },
      text,
      rate,
      fromIndex: from,
      toIndex: rangeEnd,
      onBoundary: (b) => {
        setBoundary(b);
        setSpokenPos((p) => Math.max(p, b));
      },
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
      speakFrom(rangeStart);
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
        speakFrom(boundary ?? rangeStart);
      }, 250);
    }
  }

  /** Tres botones de velocidad: 0.5, 0.75 y 1. */
  function renderSpeed(compact: boolean) {
    return (
      <div
        role="group"
        aria-label="Velocidad de lectura"
        className="inline-flex shrink-0 items-center gap-0.5 rounded-md border bg-background p-0.5"
      >
        {SPEEDS.map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={rate === v}
            onClick={() => handleRateChange(v)}
            className={cn(
              "min-w-10 rounded px-2.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              compact ? "h-9" : "h-8",
              rate === v
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {String(v)}
          </button>
        ))}
      </div>
    );
  }

  /** Detiene la voz, cierra lo abierto y sube al inicio del texto al cambiar de párrafo o de modo. */
  function resetPosition() {
    stopSpeech();
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
    setSelected(null);
    setBubble(null);
    setSaved(null);
    textScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goPrev() {
    resetPosition();
    setBlockIndex(Math.max(0, safeIndex - 1));
  }

  function goNext() {
    resetPosition();
    setBlockIndex(isLastBlock ? 0 : safeIndex + 1);
  }

  function chooseMode(next: ReadMode) {
    if (next === mode) return;
    resetPosition();
    setMode(next);
  }

  /** Sinónimo y significado en español de una palabra, si existen en el catálogo. */
  function localInfo(word: string): { synonym?: string; spanish?: string } | null {
    const k = keywordMap.get(word) ?? dictionary[word];
    return k ? { synonym: k.synonym, spanish: k.spanish } : null;
  }

  /** Abre la burbuja junto a la palabra tocada. */
  function openBubble(el: HTMLElement) {
    const r = el.getBoundingClientRect();
    const below = r.top < 230;
    setBubble({
      x: r.left + r.width / 2,
      y: below ? r.bottom + 10 : r.top - 10,
      below,
    });
  }

  /** Busca en servicios externos y completa la burbuja si la palabra sigue abierta. */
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

  function handleWord(token: Token, el?: HTMLElement | null) {
    lookupSeq.current++;
    setSaved(null);
    setBubbleRevealed(false);
    setSelBar(null);
    if (el) openBubble(el);
    const info = localInfo(token.word);
    if (!info) {
      void lookupRemote(token);
      return;
    }
    const entry = keywordMap.get(token.word) ?? dictionary[token.word];
    setSelected({
      word: token.raw,
      synonym: info.synonym,
      definition: entry?.definition,
      translation: entry?.translation,
      spanish: info.spanish,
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

  /** Palabra que se está leyendo en voz alta (la que contiene el resaltado). */
  const activeToken = boundary == null ? null : findTokenAt(tokens, boundary);

  // Durante la voz alta, la palabra leída se mantiene centrada en el panel.
  React.useEffect(() => {
    if (!activeToken || paused) return;
    const el = textScrollRef.current?.querySelector<HTMLElement>(
      '[data-active="true"]'
    );
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeToken, paused]);

  /**
   * Dibuja el texto entre dos caracteres. Cada trozo lleva data-s para que
   * el subrayado y la selección sepan dónde está. Las palabras son tocables
   * (con la burbuja), y las que tienen entrada en el catálogo van en negritas.
   */
  /** Dibuja los trozos calculados: cada uno lleva data-s para la selección y el subrayado. */
  function renderSegments() {
    return segments.map(({ a, b, tok, marked }) => {
      const piece = text.slice(a, b);
      if (!tok) {
        return (
          <span
            key={a}
            data-s={a}
            className={cn(marked && "rounded-[2px] bg-[hsl(var(--highlight)/0.45)]")}
          >
            {piece}
          </span>
        );
      }
      const active = activeToken === tok;
      const spoken = tok.end <= spokenPos && tok.start >= rangeFrom;
      return (
        <span
          key={a}
          data-s={a}
          role="button"
          tabIndex={0}
          onClick={(e) => handleWord(tok, e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handleWord(tok, e.currentTarget);
            }
          }}
          data-active={active || undefined}
          className={cn(
            "cursor-pointer rounded-[2px] transition-colors hover:bg-black/5 dark:hover:bg-white/10",
            tok.keyword &&
              "font-semibold text-primary underline decoration-primary/50 decoration-dotted underline-offset-4 hover:decoration-solid",
            marked && "bg-[hsl(var(--highlight)/0.45)]",
            spoken && !active && "bg-[hsl(var(--highlight)/0.2)]",
            active && "bg-[hsl(var(--highlight))] text-foreground decoration-solid"
          )}
        >
          {piece}
        </span>
      );
    });
  }

  /** Al soltar la selección dentro del texto, se ofrece subrayarla. */
  function handleSelectionEnd() {
    setTimeout(() => {
      const sel = window.getSelection();
      const area = textScrollRef.current;
      if (!sel || sel.isCollapsed || !area || sel.rangeCount === 0) {
        setSelBar(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (!area.contains(range.commonAncestorContainer)) {
        setSelBar(null);
        return;
      }
      const a = absoluteOffset(sel.anchorNode!, sel.anchorOffset);
      const b = absoluteOffset(sel.focusNode!, sel.focusOffset);
      if (a == null || b == null || a === b) {
        setSelBar(null);
        return;
      }
      const r = range.getBoundingClientRect();
      setSelBar({
        x: r.left + r.width / 2,
        y: r.top - 10,
        from: Math.min(a, b),
        to: Math.max(a, b),
      });
    }, 0);
  }

  function addMark(from: number, to: number) {
    setMarks((prev) => [...prev, { from, to }]);
    setSelBar(null);
    window.getSelection()?.removeAllRanges();
  }

  function removeMarks(from: number, to: number) {
    setMarks((prev) => prev.filter((m) => m.to <= from || m.from >= to));
    setSelBar(null);
    window.getSelection()?.removeAllRanges();
  }

  function toggleReveal(word: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(word)) next.delete(word);
      else next.add(word);
      return next;
    });
  }

  /**
   * Lista de palabras del rango: palabra, sinónimo a la vista y significado en
   * español censurado hasta que el usuario lo descubre.
   */
  function renderVocabStrip(from: number, to: number, heading: string) {
    const items = new Map<string, { token: Token; synonym?: string; spanish?: string }>();
    for (const t of tokens) {
      if (!t.keyword || t.start < from || t.end > to || items.has(t.word)) continue;
      const info = localInfo(t.word);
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
                    onClick={(e) => {
                      const el = e.currentTarget;
                      handleWord(item.token, el);
                    }}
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

  /** Burbuja junto a la palabra: traducción censurada arriba, sinónimo debajo. */
  function renderBubble() {
    if (!bubble || !selected || typeof document === "undefined") return null;
    const half = BUBBLE_HALF_WIDTH;
    const vw = window.innerWidth;
    const x = Math.min(Math.max(bubble.x, half + 12), vw - half - 12);
    const shownSpanish = bubbleRevealed;
    return createPortal(
      <div
        data-word-bubble
        className="fixed z-[80]"
        style={{
          left: x,
          top: bubble.y,
          transform: bubble.below ? "translate(-50%, 0)" : "translate(-50%, -100%)",
        }}
      >
      <div
        role="dialog"
        aria-label={`Significado de ${selected.word}`}
        className="animate-fade-in-up w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl border bg-popover p-3.5 text-popover-foreground shadow-xl"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold text-primary">{selected.word}</span>
          <button
            type="button"
            onClick={() => setBubble(null)}
            aria-label="Cerrar"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>

        {selected.loading ? (
          <p className="text-sm text-muted-foreground">Buscando el significado…</p>
        ) : selected.missing ? (
          <p className="text-sm text-muted-foreground">
            No encontramos un significado para «{selected.word}».
          </p>
        ) : (
          <div className="space-y-2.5">
            {selected.spanish ? (
              <button
                type="button"
                onClick={() => setBubbleRevealed((v) => !v)}
                aria-pressed={shownSpanish}
                className="block w-full rounded-lg bg-muted/60 px-3 py-2 text-left"
              >
                <span
                  className={cn(
                    "block text-base font-semibold",
                    !shownSpanish && "select-none blur-[5px]"
                  )}
                >
                  {selected.spanish}
                </span>
                <span className="block text-[10px] uppercase tracking-wide text-muted-foreground">
                  {shownSpanish ? "ocultar traducción" : "toca para ver en español"}
                </span>
              </button>
            ) : (
              <p className="text-xs text-muted-foreground">Sin traducción disponible.</p>
            )}
            {selected.synonym && (
              <p className="text-sm">
                <span className="text-muted-foreground">≈ </span>
                {selected.synonym}
              </p>
            )}
            {selected.definition && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {selected.definition}
              </p>
            )}
            {selected.translation && (
              <p className="text-xs italic">
                {renderTranslation(selected.translation, selected.word)}
              </p>
            )}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={hearWord}
                disabled={!hasSpeech}
                aria-label={`Escuchar ${selected.word}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border text-muted-foreground transition-colors hover:text-primary disabled:opacity-40"
              >
                <Volume2 className="h-4 w-4" aria-hidden />
              </button>
              {saved === selected.word ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  <Check className="h-3.5 w-3.5" aria-hidden /> Guardada
                </span>
              ) : (
                <Button
                  size="sm"
                  className="h-8 rounded-md px-3 text-xs"
                  onClick={() => saveWord(selected)}
                >
                  <BookmarkPlus aria-hidden />
                  Guardar
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
      </div>,
      document.body
    );
  }

  /** Barra flotante para subrayar la selección (o quitar el subrayado). */
  function renderSelectionBar() {
    if (!selBar || typeof document === "undefined") return null;
    const overlaps = marks.some((m) => m.from < selBar.to && m.to > selBar.from);
    return createPortal(
      <div
        data-sel-bar
        className="fixed z-[80] -translate-x-1/2 -translate-y-full"
        style={{ left: selBar.x, top: selBar.y }}
      >
      <div className="animate-fade-in-up flex items-center gap-1 rounded-md border bg-popover p-1 shadow-lg">
        {overlaps ? (
          <button
            type="button"
            onClick={() => removeMarks(selBar.from, selBar.to)}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium hover:bg-accent"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden /> Quitar subrayado
          </button>
        ) : (
          <button
            type="button"
            onClick={() => addMark(selBar.from, selBar.to)}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium hover:bg-accent"
          >
            <Highlighter className="h-3.5 w-3.5" aria-hidden /> Subrayar
          </button>
        )}
      </div>
      </div>,
      document.body
    );
  }

  /** Selector «Por párrafos | Completo». */
  function renderModeToggle() {
    const options: { id: ReadMode; label: string }[] = [
      { id: "bloques", label: "Por párrafos" },
      { id: "completo", label: "Completo" },
    ];
    return (
      <div
        role="group"
        aria-label="Forma de leer"
        className="inline-flex items-center rounded-md border bg-background p-0.5 text-xs font-medium"
      >
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => chooseMode(o.id)}
            aria-pressed={mode === o.id}
            className={cn(
              "rounded-md px-3 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
        "flex-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
          className="inline-flex h-8 items-center justify-center rounded-md border bg-background px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
              <div className="flex gap-1 rounded-md border bg-background p-0.5">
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
              <div className="flex gap-1 rounded-md border bg-background p-0.5">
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

  function renderCard(heightClass: string) {
    const frame = isLibro
      ? "flex flex-col overflow-hidden rounded-none border-0 bg-transparent shadow-none"
      : "animate-fade-in-up flex flex-col overflow-hidden";
    return (
      <Card className={cn(frame, heightClass)}>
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

        <div
          className={cn(
            "space-y-2 border-b px-5 py-4 sm:px-6",
            isLibro && "mx-auto w-full max-w-[66ch] border-0 px-0 pb-3 pt-6 text-center sm:px-0"
          )}
        >
          {!isLibro && (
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
          )}
          <h2
            className={cn(
              "text-xl font-bold tracking-tight sm:text-2xl",
              isLibro && "font-serif text-2xl font-semibold tracking-normal sm:text-3xl"
            )}
          >
            {title}
          </h2>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-1 text-sm text-muted-foreground",
              isLibro && "justify-center"
            )}
          >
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
            {!isLibro && (
              <div className="relative flex items-center gap-2">
                {renderAaButton()}
                {renderModeToggle()}
              </div>
            )}
          </div>
        </div>

        {/* Barra de audio y ajustes */}
        <div
          className={cn(
            "flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-3 sm:px-5",
            isLibro && "mx-auto w-full max-w-[66ch] border-0 bg-transparent px-0"
          )}
        >
          <Button
            onClick={handlePlay}
            disabled={!hasSpeech}
            className="w-full justify-center rounded-md sm:w-auto"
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
            {playing ? (paused ? "Reanudar" : "Pausar") : isBlockMode ? "Escuchar párrafo" : "Escuchar"}
          </Button>
          {playing && (
            <Button variant="outline" className="rounded-md" onClick={handleStop}>
              <Square aria-hidden />
              Detener
            </Button>
          )}
          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
          {renderSpeed(false)}
          {/* Tamaño de letra del texto */}
          <div
            className="flex items-center gap-0.5 rounded-md border bg-background/70 p-0.5"
            role="group"
            aria-label="Tamaño de letra"
          >
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.max(0, s - 1))}
              disabled={fontScale === 0}
              aria-label="Letra más pequeña"
              className="flex h-7 w-7 items-center justify-center rounded-md text-xs font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:hover:bg-transparent"
            >
              A−
            </button>
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.min(2, s + 1))}
              disabled={fontScale === 2}
              aria-label="Letra más grande"
              className="flex h-7 w-7 items-center justify-center rounded-md text-sm font-bold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 disabled:hover:bg-transparent"
            >
              A+
            </button>
          </div>
          </div>
        </div>

        {voiceStalled && (
          <p role="alert" className="border-b px-5 py-2 text-sm text-destructive">
            El navegador no reprodujo la voz. Revisa el volumen del equipo y que la voz en inglés esté instalada.
          </p>
        )}
        <div className="px-5 pt-2">{renderVoiceNotice()}</div>
        {!hasSpeech && (
          <p className="border-b bg-muted/20 px-5 py-2 text-sm text-destructive">
            Tu navegador no soporta lectura en voz alta (Web Speech API).
          </p>
        )}

        {/* Texto, lista de palabras y navegación por bloques */}
        <CardContent className="flex min-h-0 flex-1 flex-col px-0 py-0">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div
              ref={textScrollRef}
              onScroll={handleTextScroll}
              onPointerUp={handleSelectionEnd}
              onKeyUp={handleSelectionEnd}
              style={{
                backgroundColor: READER_THEMES[readerTheme].bg,
                color: READER_THEMES[readerTheme].fg,
                fontFamily:
                  readerFont === "sans"
                    ? "var(--font-inter), system-ui, sans-serif"
                    : "Georgia, 'Times New Roman', serif",
              }}
              className="scroll-fina max-h-[60dvh] min-h-0 overflow-y-auto px-5 py-8 sm:max-h-[66dvh] sm:px-8 xl:px-10"
            >
              <p
                className={cn(
                  "mx-auto max-w-[66ch] leading-[1.8] text-pretty whitespace-pre-line transition-[font-size] duration-200",
                  fontScale === 0 && "text-[1.05rem]",
                  fontScale === 1 && "text-[1.15rem] sm:text-xl",
                  fontScale === 2 && "text-xl sm:text-[1.6rem] sm:leading-[1.7]"
                )}
              >
                {renderSegments()}
              </p>
            </div>

            {isBlockMode
              ? renderVocabStrip(currentBlock.start, currentBlock.end, "En este párrafo")
              : renderVocabStrip(0, text.length, "Palabras de la lectura")}

            {/* Navegación por bloques: entiendes el bloque, pasas al siguiente */}
            {isBlockMode && (
              <div className="flex items-center justify-between gap-3 border-t bg-background/90 px-4 py-3 backdrop-blur sm:px-6">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={goPrev}
                  disabled={safeIndex === 0}
                  aria-label="Párrafo anterior"
                >
                  <ChevronLeft aria-hidden />
                  <span className="hidden sm:inline">Anterior</span>
                </Button>
                <span className="text-xs tabular-nums text-muted-foreground">
                  Párrafo {safeIndex + 1} de {blocks.length}
                </span>
                {isLastBlock ? (
                  <Button size="sm" className="rounded-md" onClick={goNext}>
                    <RotateCcw aria-hidden />
                    Volver al inicio
                  </Button>
                ) : (
                  <Button size="sm" className="rounded-md" onClick={goNext}>
                    <Check aria-hidden />
                    Entendido, siguiente
                    <ArrowRight aria-hidden />
                  </Button>
                )}
              </div>
            )}
          </div>
        </CardContent>
        {renderBubble()}
        {renderSelectionBar()}
      </Card>
    );
  }

  /** Aviso corto de voz: enlace directo a la configuración en Windows. */
  function renderVoiceNotice() {
    if (englishVoice === undefined || !hasSpeech) return null;
    if (englishVoice) {
      return (
        <p className="text-[11px] opacity-60">Voz en inglés: {englishVoice}</p>
      );
    }
    return (
      <div role="status" className="mb-6 space-y-2 rounded-xl border px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>Falta una voz en inglés. Sin ella la lectura se entrecorta.</span>
          <div className="flex flex-wrap items-center gap-3">
            {settingsHref ? (
              <a href={settingsHref} className="font-medium underline underline-offset-4">
                Abrir configuración de voz
              </a>
            ) : (
              <span className="text-xs opacity-70">
                Búscala en Configuración del sistema, en Voz o Speech.
              </span>
            )}
            <button
              type="button"
              onClick={() => void checkVoices()}
              disabled={checkingVoices}
              className="rounded-md border px-3 py-1 text-xs font-medium hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/10"
            >
              {checkingVoices ? "Comprobando…" : "Volver a comprobar"}
            </button>
          </div>
        </div>
        <details className="text-xs opacity-80">
          <summary className="cursor-pointer">
            Voces que ve el navegador ({voiceNames.length})
          </summary>
          {voiceNames.length > 0 ? (
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              {voiceNames.map((v) => (
                <li key={v}>{v}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5">
              El navegador no reporta ninguna voz. Cierra Chrome por completo, también
              desde la bandeja del sistema, y vuelve a abrirlo.
            </p>
          )}
          <p className="mt-1.5">
            Si instalaste la voz con el navegador abierto, ciérralo por completo y ábrelo
            otra vez.
          </p>
        </details>
      </div>
    );
  }

  /** Panel «Aa» del modo libro: tipografía, tamaño, interlineado, ancho, fondo y forma de leer. */
  function renderLibroSettings() {
    const theme = READER_THEMES[readerTheme];
    const seg = <T extends string>(
      options: { id: T; label: string }[],
      value: T,
      onPick: (v: T) => void
    ) => (
      <div className="flex gap-1 rounded-md border border-black/10 p-0.5 dark:border-white/10">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onPick(o.id)}
            className={cn(
              "flex-1 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              value === o.id ? "bg-primary text-primary-foreground" : "opacity-70 hover:opacity-100"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
    const label = "mb-1.5 text-[11px] font-semibold uppercase tracking-wider opacity-60";
    return (
      <div
        role="dialog"
        aria-label="Ajustes de lectura"
        className="animate-fade-in-up absolute bottom-full left-0 right-0 z-40 mx-auto mb-3 max-h-[70dvh] w-[min(20rem,calc(100vw-1.5rem))] space-y-4 overflow-y-auto rounded-2xl border border-black/10 p-4 shadow-xl dark:border-white/10"
        style={{ backgroundColor: theme.bg, color: theme.fg }}
      >
        <div>
          <p className={label}>Tipografía</p>
          {seg(
            [
              { id: "sans" as ReaderFont, label: "Sans" },
              { id: "serif" as ReaderFont, label: "Serif" },
            ],
            readerFont,
            setReaderFont
          )}
        </div>
        <div>
          <p className={label}>Tamaño</p>
          <div className="flex items-center justify-between rounded-md border border-black/10 px-1 py-0.5 dark:border-white/10">
            <button
              type="button"
              onClick={() => setFontPx((n) => Math.max(15, n - 1))}
              aria-label="Letra más pequeña"
              className="h-8 w-10 rounded-md text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/10"
            >
              A−
            </button>
            <span className="text-sm tabular-nums">{fontPx}px</span>
            <button
              type="button"
              onClick={() => setFontPx((n) => Math.min(26, n + 1))}
              aria-label="Letra más grande"
              className="h-8 w-10 rounded-md text-base font-semibold hover:bg-black/5 dark:hover:bg-white/10"
            >
              A+
            </button>
          </div>
        </div>
        <div>
          <p className={label}>Interlineado</p>
          {seg(
            [
              { id: "compacto" as LineId, label: "Compacto" },
              { id: "normal" as LineId, label: "Normal" },
              { id: "amplio" as LineId, label: "Amplio" },
            ],
            lineId,
            setLineId
          )}
        </div>
        <div>
          <p className={label}>Ancho de columna</p>
          {seg(
            [
              { id: "estrecho" as MeasureId, label: "Estrecho" },
              { id: "medio" as MeasureId, label: "Medio" },
              { id: "ancho" as MeasureId, label: "Ancho" },
            ],
            measure,
            setMeasure
          )}
        </div>
        <div>
          <p className={label}>Fondo</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(READER_THEMES) as ReaderTheme[]).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={readerTheme === id}
                onClick={() => setReaderTheme(id)}
                className={cn(
                  "rounded-xl border-2 px-2 py-2 text-xs font-medium transition-colors",
                  readerTheme === id ? "border-primary" : "border-transparent"
                )}
                style={{ backgroundColor: READER_THEMES[id].bg, color: READER_THEMES[id].fg }}
              >
                {READER_THEMES[id].label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /**
   * Lectura de texto propio: solo el texto. Arriba, escuchar a la izquierda y
   * el modo de lectura a la derecha. Abajo, velocidad y ajustes «Aa».
   */
  function renderLibro() {
    const theme = READER_THEMES[readerTheme];
    const surface: React.CSSProperties = {
      backgroundColor: theme.bg,
      color: theme.fg,
      fontFamily:
        readerFont === "sans"
          ? "var(--font-inter), system-ui, sans-serif"
          : "Georgia, 'Times New Roman', serif",
    };
    const lh = LINE_HEIGHTS[lineId];
    return (
      <div className="relative min-h-dvh" style={surface}>
        <div
          className="fixed inset-x-0 top-0 z-30 h-0.5 bg-black/5"
          role="progressbar"
          aria-label="Progreso de lectura"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(displayProgress * 100)}
        >
          <div
            className="h-full bg-[hsl(var(--primary))] transition-[width] duration-300"
            style={{ width: `${Math.round(displayProgress * 100)}%` }}
          />
        </div>

        <div
          className="sticky top-0 z-30 flex items-center justify-between gap-2 px-3 py-2.5 backdrop-blur-md"
          style={{ backgroundColor: `color-mix(in srgb, ${theme.bg} 90%, transparent)` }}
        >
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePlay}
              disabled={!hasSpeech}
              aria-label={playing ? (paused ? "Reanudar" : "Pausar") : "Escuchar"}
              title={playing ? (paused ? "Reanudar" : "Pausar") : "Escuchar"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-black/10 transition-colors hover:bg-black/5 disabled:opacity-40 dark:border-white/10 dark:hover:bg-white/10"
            >
              {playing && !paused ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
            </button>
            {playing && (
              <button
                type="button"
                onClick={handleStop}
                aria-label="Detener"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-black/10 transition-colors hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
              >
                <Square className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {renderReadMode()}
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Editar texto"
                title="Editar texto"
                className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-black/10 transition-colors hover:bg-black/5 dark:border-white/10 dark:hover:bg-white/10"
              >
                <Pencil className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
        </div>

        {voiceStalled && (
          <p role="alert" className="px-5 pt-3 text-xs text-destructive">
            El navegador no reprodujo la voz. Revisa el volumen del equipo y que la voz en inglés esté instalada.
          </p>
        )}
        {englishVoice === null && hasSpeech && (
          <p className="px-5 pt-3 text-xs opacity-70">
            Falta una voz en inglés: la lectura suena entrecortada.{" "}
            {settingsHref && (
              <a href={settingsHref} className="underline underline-offset-4">
                Abrir configuración de voz
              </a>
            )}
          </p>
        )}

        <article
          ref={textScrollRef}
          className="mx-auto w-full px-6 pb-36 pt-8 sm:px-10 sm:pt-12"
          style={{ maxWidth: MEASURES[measure] }}
        >
          <div
            className="whitespace-pre-line text-pretty"
            style={{ fontSize: fontPx, lineHeight: lh }}
          >
            {renderSegments()}
          </div>

          {isBlockMode && (
            <div className="mt-12 flex items-center justify-between gap-3 border-t border-black/10 pt-4 dark:border-white/10">
              <span className="whitespace-nowrap text-xs tabular-nums opacity-60">
                {safeIndex + 1} / {blocks.length}
              </span>
              <Button size="sm" onClick={goNext}>
                {isLastBlock ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
                {isLastBlock ? "Volver al inicio" : "Siguiente párrafo"}
                {!isLastBlock && <ArrowRight aria-hidden />}
              </Button>
            </div>
          )}
        </article>

        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-3 pr-16 sm:pr-3">
          <div className="pointer-events-auto relative flex items-center gap-1 rounded-lg border border-black/10 bg-background/95 p-1 shadow-md backdrop-blur dark:border-white/10">
            {libroSettings && renderLibroSettings()}
            {renderSpeed(true)}
            <button
              type="button"
              onClick={() => setLibroSettings((v) => !v)}
              aria-expanded={libroSettings}
              aria-label="Ajustes de lectura"
              className="inline-flex h-9 min-w-9 items-center justify-center rounded px-2 text-sm font-semibold text-foreground/70 hover:bg-black/5 dark:hover:bg-white/10"
            >
              Aa
            </button>
          </div>
        </div>
        {renderBubble()}
        {renderSelectionBar()}
      </div>
    );
  }

  /** Selector de modo de lectura: párrafos o texto completo. */
  function renderReadMode() {
    const options: { id: ReadMode; label: string }[] = [
      { id: "bloques", label: "Párrafos" },
      { id: "completo", label: "Completo" },
    ];
    return (
      <div role="group" aria-label="Forma de leer" className="inline-flex items-center rounded-md border border-black/10 p-0.5 text-xs font-medium dark:border-white/10">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => chooseMode(o.id)}
            aria-pressed={mode === o.id}
            className={cn(
              "rounded px-2.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              mode === o.id ? "bg-primary text-primary-foreground" : "opacity-70 hover:opacity-100"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }

  if (isLibro) return renderLibro();

  return <div className="w-full">{renderCard("")}</div>;
}
