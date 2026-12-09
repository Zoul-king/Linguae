"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  ChevronLeft,
  Eraser,
  Highlighter,
  Maximize2,
  Minimize2,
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
import { Slider } from "@/components/ui/slider";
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

/** Bloque de lectura: de una a tres oraciones, sin cruzar párrafos. */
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
  papel: { label: "Papel", bg: "#fbf8f1", fg: "#1f1b16" },
  sepia: { label: "Sepia", bg: "#f4ecd8", fg: "#3b2f1e" },
  oscuro: { label: "Oscuro", bg: "#171513", fg: "#e6dfd0" },
} as const;
type ReaderTheme = keyof typeof READER_THEMES;

/** Interlineado y ancho de columna del modo libro. */
const LINE_HEIGHTS = { compacto: 1.6, normal: 1.8, amplio: 2 } as const;
const MEASURES = { estrecho: "56ch", medio: "66ch", ancho: "76ch" } as const;
type LineId = keyof typeof LINE_HEIGHTS;
type MeasureId = keyof typeof MEASURES;

const MAX_BLOCK_SENTENCES = 3;
const MAX_BLOCK_CHARS = 380;
/** Mitad del ancho de la burbuja, para que no se salga de la pantalla. */
const BUBBLE_HALF_WIDTH = 150;

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Palabras del texto, en orden. `keywords` marca las que tienen entrada en el catálogo. */
function tokenize(text: string, keywords: Set<string>): Token[] {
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
      keyword: keywords.has(word),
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
}: ReadingViewProps) {
  const isLibro = variant === "libro";
  const keywordMap = React.useMemo(
    () => new Map(keywords.map((k) => [k.word.toLowerCase(), k])),
    [keywords]
  );
  const dictKeys = React.useMemo(() => new Set(Object.keys(dictionary)), []);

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
  const [hasSpeech, setHasSpeech] = React.useState(true);
  /** Nombre de la voz en inglés, null si no hay ninguna instalada. */
  const [englishVoice, setEnglishVoice] = React.useState<string | null | undefined>(
    undefined
  );
  /** Todas las voces que ve el navegador, para diagnosticar el problema. */
  const [voiceNames, setVoiceNames] = React.useState<string[]>([]);
  const [checkingVoices, setCheckingVoices] = React.useState(false);
  const [playing, setPlaying] = React.useState(false);
  const [paused, setPaused] = React.useState(false);
  const [rate, setRate] = React.useState(1);
  /** Tamaño de letra del texto: 0 normal, 1 grande, 2 muy grande. */
  const [fontScale, setFontScale] = React.useState(1);
  const [boundary, setBoundary] = React.useState<number | null>(null);
  const [immersive, setImmersive] = React.useState(false);
  /** Progreso (0–1) del scroll en modo completo. */
  const [progress, setProgress] = React.useState(0);
  /** Palabras cuyo significado en español ya se mostró en la lista de palabras. */
  const [revealed, setRevealed] = React.useState<Set<string>>(() => new Set());
  const [readerTheme, setReaderTheme] = React.useState<ReaderTheme>("papel");
  const [readerFont, setReaderFont] = React.useState<ReaderFont>("sans");
  const [aaOpen, setAaOpen] = React.useState(false);
  const [fontPx, setFontPx] = React.useState(18);
  const [lineId, setLineId] = React.useState<LineId>("normal");
  const [measure, setMeasure] = React.useState<MeasureId>("medio");
  const [chromeVisible, setChromeVisible] = React.useState(true);
  const [libroSettings, setLibroSettings] = React.useState(false);
  /** Enlace a la configuración de voz del sistema (solo Windows, donde el enlace funciona). */
  const [settingsHref, setSettingsHref] = React.useState<string | null>(null);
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

  React.useEffect(() => {
    setHasSpeech(speechSupported());
    if (/Windows/i.test(navigator.userAgent)) {
      setSettingsHref("ms-settings:speech");
    }
    void checkVoices();
    return () => {
      stopSpeech();
    };
  }, []);

  async function checkVoices() {
    setCheckingVoices(true);
    const info = await detectVoices();
    setEnglishVoice(info.english);
    setVoiceNames(info.all);
    setCheckingVoices(false);
  }

  // Al cambiar de texto se reinicia todo: selección, voz, bloque, subrayados.
  React.useEffect(() => {
    setSelected(null);
    setBubble(null);
    setSelBar(null);
    setSaved(null);
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
    setImmersive(false);
    setProgress(0);
    setBlockIndex(0);
    setRevealed(new Set());
    setMarks([]);
    stopSpeech();
  }, [text]);

  // Al cambiar de bloque o de modo se detiene la voz y se sube al inicio del texto.
  React.useEffect(() => {
    stopSpeech();
    setPlaying(false);
    setPaused(false);
    setBoundary(null);
    setSelected(null);
    setBubble(null);
    setSaved(null);
    textScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [safeIndex, mode]);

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

  // Modo libro: la página entera hace scroll. Calcula el progreso y oculta la barra al bajar.
  React.useEffect(() => {
    if (!isLibro) return;
    let last = window.scrollY;
    const onScroll = () => {
      const el = textScrollRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const total = rect.height - window.innerHeight;
        const scrolled = -rect.top;
        setProgress(total > 0 ? Math.min(1, Math.max(0, scrolled / total)) : 0);
      }
      const y = window.scrollY;
      if (Math.abs(y - last) > 6) {
        setChromeVisible(y < last || y < 80);
        last = y;
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isLibro]);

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

  /** Lee desde un carácter hasta el final del bloque (o del texto en modo completo). */
  function speakFrom(from: number) {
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

  function goPrev() {
    setBlockIndex(Math.max(0, safeIndex - 1));
  }

  function goNext() {
    setBlockIndex(isLastBlock ? 0 : safeIndex + 1);
  }

  /** Sinónimo y significado en español de una palabra, si existen en el catálogo. */
  function localInfo(word: string): { synonym?: string; spanish?: string } | null {
    if (useDictionary) {
      const e = dictionary[word];
      return e ? { synonym: e.synonym, spanish: e.spanish } : null;
    }
    const k = keywordMap.get(word);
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
    const entry = useDictionary ? dictionary[token.word] : keywordMap.get(token.word);
    setSelected({
      word: token.raw,
      synonym: info.synonym,
      definition: entry && "definition" in entry ? entry.definition : undefined,
      translation: entry && "translation" in entry ? entry.translation : undefined,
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
  const activeToken =
    boundary == null
      ? null
      : tokens.find((t) => boundary >= t.start && boundary < t.end) ?? null;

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
  function renderRange(from: number, to: number) {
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
    const points = [...cuts].sort((a, b) => a - b);
    const out: React.ReactNode[] = [];
    let ti = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (b <= a) continue;
      while (ti < tokens.length && tokens[ti].end <= a) ti++;
      const tok =
        ti < tokens.length && tokens[ti].start <= a && a < tokens[ti].end
          ? tokens[ti]
          : null;
      const marked = marks.some((m) => a >= m.from && b <= m.to);
      const piece = text.slice(a, b);

      if (!tok) {
        out.push(
          <span
            key={a}
            data-s={a}
            className={cn(marked && "rounded-[2px] bg-[hsl(var(--highlight)/0.45)]")}
          >
            {piece}
          </span>
        );
        continue;
      }
      const active = activeToken === tok;
      out.push(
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
            active && "bg-[hsl(var(--highlight))] text-foreground decoration-solid"
          )}
        >
          {piece}
        </span>
      );
    }
    return out;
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
        role="dialog"
        aria-label={`Significado de ${selected.word}`}
        className="animate-fade-in-up fixed z-[80] w-[min(18rem,calc(100vw-1.5rem))] rounded-2xl border bg-popover p-3.5 text-popover-foreground shadow-xl"
        style={{
          left: x,
          top: bubble.y,
          transform: bubble.below ? "translate(-50%, 0)" : "translate(-50%, -100%)",
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold text-primary">{selected.word}</span>
          <button
            type="button"
            onClick={() => setBubble(null)}
            aria-label="Cerrar"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border text-muted-foreground transition-colors hover:text-primary disabled:opacity-40"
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
                  className="h-8 rounded-full px-3 text-xs"
                  onClick={() => saveWord(selected)}
                >
                  <BookmarkPlus aria-hidden />
                  Guardar
                </Button>
              )}
            </div>
          </div>
        )}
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
        className="animate-fade-in-up fixed z-[80] flex -translate-x-1/2 -translate-y-full items-center gap-1 rounded-full border bg-popover p-1 shadow-lg"
        style={{ left: selBar.x, top: selBar.y }}
      >
        {overlaps ? (
          <button
            type="button"
            onClick={() => removeMarks(selBar.from, selBar.to)}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium hover:bg-accent"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden /> Quitar subrayado
          </button>
        ) : (
          <button
            type="button"
            onClick={() => addMark(selBar.from, selBar.to)}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium hover:bg-accent"
          >
            <Highlighter className="h-3.5 w-3.5" aria-hidden /> Subrayar
          </button>
        )}
      </div>,
      document.body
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
            "flex flex-wrap items-center gap-2 border-b bg-muted/30 px-4 py-2.5 sm:px-5",
            isLibro && "mx-auto w-full max-w-[66ch] border-0 bg-transparent px-0"
          )}
        >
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
          {playing && (
            <Button variant="outline" className="rounded-full" onClick={handleStop}>
              <Square aria-hidden />
              Detener
            </Button>
          )}
          <div className="flex min-w-40 flex-1 items-center gap-2 px-1 sm:min-w-56">
            <span className="whitespace-nowrap text-sm text-muted-foreground">Velocidad</span>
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
              className="scroll-fina min-h-0 flex-1 overflow-y-auto px-5 py-8 sm:px-8 xl:px-10"
            >
              <p
                className={cn(
                  "mx-auto max-w-[66ch] leading-[1.8] text-pretty whitespace-pre-line transition-[font-size] duration-200",
                  fontScale === 0 && "text-[1.05rem]",
                  fontScale === 1 && "text-[1.15rem] sm:text-xl",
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
              className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-black/5 disabled:opacity-50 dark:hover:bg-white/10"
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
      <div className="flex gap-1 rounded-full border border-black/10 p-0.5 dark:border-white/10">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onPick(o.id)}
            className={cn(
              "flex-1 rounded-full px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
        className="animate-fade-in-up absolute right-3 top-14 z-40 w-72 space-y-4 rounded-2xl border border-black/10 p-4 shadow-xl dark:border-white/10"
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
          <div className="flex items-center justify-between rounded-full border border-black/10 px-1 py-0.5 dark:border-white/10">
            <button
              type="button"
              onClick={() => setFontPx((n) => Math.max(15, n - 1))}
              aria-label="Letra más pequeña"
              className="h-8 w-10 rounded-full text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/10"
            >
              A−
            </button>
            <span className="text-sm tabular-nums">{fontPx}px</span>
            <button
              type="button"
              onClick={() => setFontPx((n) => Math.min(26, n + 1))}
              aria-label="Letra más grande"
              className="h-8 w-10 rounded-full text-base font-semibold hover:bg-black/5 dark:hover:bg-white/10"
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
        <div>
          <p className={label}>Forma de leer</p>
          {seg(
            [
              { id: "bloques" as ReadMode, label: "Por bloques" },
              { id: "completo" as ReadMode, label: "Completo" },
            ],
            mode,
            setMode
          )}
        </div>
      </div>
    );
  }

  /**
   * Diseño de página para texto propio: barra superior que se oculta al leer,
   * columna de ancho controlado y controles de audio en una sola píldora.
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
    const toggleFullscreen = () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.();
    };
    const lh = LINE_HEIGHTS[lineId];
    return (
      <div className="relative rounded-3xl pb-8" style={surface}>
        <div
          className="absolute inset-x-0 top-0 z-30 h-0.5 overflow-hidden rounded-t-3xl bg-black/5"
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

        <header
          className={cn(
            "sticky top-0 z-30 flex items-center justify-between gap-3 rounded-t-3xl px-5 py-3 backdrop-blur transition-transform duration-300",
            chromeVisible ? "translate-y-0" : "-translate-y-full"
          )}
          style={{ backgroundColor: `${theme.bg}ee` }}
        >
          <p className="truncate text-sm opacity-70">{title}</p>
          <div className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setLibroSettings((v) => !v)}
              aria-expanded={libroSettings}
              aria-label="Ajustes de lectura"
              className="inline-flex h-9 items-center rounded-full px-3 text-sm font-semibold opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Aa
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="Pantalla completa"
              title="Pantalla completa"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Maximize2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </header>

        {libroSettings && renderLibroSettings()}

        <article
          ref={textScrollRef}
          className="mx-auto w-full px-6 pb-44 pt-8 sm:px-10"
          style={{ maxWidth: MEASURES[measure] }}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-60">
            {source}
          </p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight sm:text-4xl">{title}</h1>
          {description ? <p className="mt-3 text-base opacity-70">{description}</p> : null}
          <p className="mt-3 text-sm opacity-60">
            {wordCount} palabras · ~{readingMinutes} min de lectura
          </p>

          <div className="mt-8 mb-6">{renderVoiceNotice()}</div>

          <div
            className="whitespace-pre-line text-pretty"
            style={{ fontSize: fontPx, lineHeight: lh }}
          >
            {isBlockMode
              ? renderRange(currentBlock.start, currentBlock.end)
              : renderRange(0, text.length)}
          </div>

          {isBlockMode && (
            <div className="mt-10 flex items-center justify-between gap-3 border-t border-black/10 pt-4 dark:border-white/10">
              <Button variant="ghost" size="sm" onClick={goPrev} disabled={safeIndex === 0} aria-label="Bloque anterior">
                <ChevronLeft aria-hidden />
                <span className="hidden sm:inline">Anterior</span>
              </Button>
              <span className="text-xs tabular-nums opacity-60">
                Bloque {safeIndex + 1} de {blocks.length}
              </span>
              <Button size="sm" className="rounded-full" onClick={goNext}>
                {isLastBlock ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
                {isLastBlock ? "Volver al inicio" : "Entendido, siguiente"}
                {!isLastBlock && <ArrowRight aria-hidden />}
              </Button>
            </div>
          )}

          <div className="-mx-6 mt-10 sm:-mx-10">
            {isBlockMode
              ? renderVocabStrip(currentBlock.start, currentBlock.end, "En este bloque")
              : renderVocabStrip(0, text.length, "Palabras de la lectura")}
          </div>
        </article>

        <div className="sticky bottom-5 z-30 flex justify-center px-4">
          <div className="flex items-center gap-1 rounded-full border border-black/10 bg-background/95 p-1 shadow-lg backdrop-blur dark:border-white/10">
            <button
              type="button"
              onClick={handlePlay}
              disabled={!hasSpeech}
              aria-label={playing ? (paused ? "Reanudar" : "Pausar") : "Escuchar"}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {playing && !paused ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
              {playing ? (paused ? "Reanudar" : "Pausar") : isBlockMode ? "Escuchar bloque" : "Escuchar"}
            </button>
            {playing && (
              <button
                type="button"
                onClick={handleStop}
                aria-label="Detener"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-foreground/70 hover:bg-black/5 dark:hover:bg-white/10"
              >
                <Square className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleRateChange(Math.max(0.5, Number((rate - 0.1).toFixed(1))))}
              aria-label="Más lento"
              className="h-10 w-9 rounded-full text-base font-semibold text-foreground/70 hover:bg-black/5 dark:hover:bg-white/10"
            >
              −
            </button>
            <span className="w-11 text-center text-xs tabular-nums text-foreground/70">{rate.toFixed(1)}x</span>
            <button
              type="button"
              onClick={() => handleRateChange(Math.min(1.5, Number((rate + 0.1).toFixed(1))))}
              aria-label="Más rápido"
              className="h-10 w-9 rounded-full text-base font-semibold text-foreground/70 hover:bg-black/5 dark:hover:bg-white/10"
            >
              +
            </button>
          </div>
        </div>
        {renderBubble()}
        {renderSelectionBar()}
      </div>
    );
  }

  /*
   * Envoltorio propio: evita que utilidades de espaciado de la página
   * (space-y-*) inyecten márgenes en el overlay fijo.
   */
  if (isLibro) return renderLibro();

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
            {renderCard("min-h-0 flex-1")}
          </div>
        </div>
      ) : (
        renderCard(
          isLibro
            ? "min-h-[calc(100dvh-8rem)]"
            : "min-h-[calc(100dvh-13rem)] sm:min-h-[calc(100dvh-14rem)]"
        )
      )}
    </div>
  );
}
