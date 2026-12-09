"use client";

import * as React from "react";
import Link from "next/link";
import {
  BarChart3,
  BookMarked,
  BookOpenText,
  Check,
  ChevronDown,
  Copy,
  FileText,
  FileUp,
  Ruler,
  Search,
  SearchX,
  Shuffle,
  Sparkles,
  Tag,
  Tags,
  Target,
  X,
} from "lucide-react";

import { ReadingView } from "@/components/reading-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  CATEGORY_LABELS,
  LEVELS,
  readings,
  type Category,
  type Level,
  type Reading,
} from "@/lib/content";
import {
  FORMATS,
  GRAMMAR_GROUPS,
  LENGTHS,
  VOCAB_GROUPS,
  VOCAB_KINDS,
  type FormatId,
  type LengthId,
  type TopicGroup,
} from "@/lib/topics";
import { cn } from "@/lib/utils";

/* Descripción corta de cada nivel CEFR, para orientar sin tecnicismos. */
const LEVEL_LABELS: Record<Level, string> = {
  A1: "Principiante",
  A2: "Básico",
  B1: "Intermedio",
  B2: "Intermedio alto",
  C1: "Avanzado",
  C2: "Dominio",
};

/* Metadatos de las categorías, para saber qué se practica en cada una. */
const CATEGORY_META: {
  id: Category;
  label: string;
  icon: typeof BookMarked;
  description: string;
  options: number;
}[] = [
  {
    id: "gramatica",
    label: "Gramática",
    icon: BookMarked,
    description:
      "Todos los puntos: tiempos, modales, condicionales, phrasal verbs…",
    options: GRAMMAR_GROUPS.reduce((n, g) => n + g.items.length, 0),
  },
  {
    id: "vocabulario",
    label: "Vocabulario",
    icon: Tags,
    description:
      "Temas de léxico: comida, viajes, trabajo, salud, tecnología…",
    options: VOCAB_GROUPS.reduce((n, g) => n + g.items.length, 0),
  },
];

const GRAMMAR_COUNT = GRAMMAR_GROUPS.reduce((n, g) => n + g.items.length, 0);
const VOCAB_COUNT = VOCAB_GROUPS.reduce((n, g) => n + g.items.length, 0);

/** Normaliza texto para buscar sin acentos ni mayúsculas. */
function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Acorta una opción quitando el nombre del grupo cuando va como prefijo
 * («Presente simple» → «simple»), para que quepa en los botones en línea.
 * El valor que se guarda sigue siendo la etiqueta completa.
 */
function shortLabel(groupLabel: string, label: string): string {
  const prefix = `${groupLabel} `;
  return label.startsWith(prefix) ? label.slice(prefix.length) : label;
}

interface Selection {
  level: Level;
  category: Category;
  /** Punto de gramática o tema de vocabulario. */
  focus: string;
  /** Tema del texto (gramática) o tipo de vocabulario. */
  extra: string;
  length: LengthId;
  format: FormatId;
}

/** Arma el pedido (prompt) que el usuario puede copiar y llevar a su IA. */
function buildPrompt(sel: Selection): string {
  const length = LENGTHS.find((l) => l.id === sel.length)!;
  const format = FORMATS.find((f) => f.id === sel.format)!;
  const isGrammar = sel.category === "gramatica";

  const lines = [
    "Genera un texto en inglés para practicar lectura, con estas características:",
    "",
    `- Nivel: ${sel.level} del MCER (${LEVEL_LABELS[sel.level]})`,
    isGrammar
      ? `- Punto de gramática: ${sel.focus}`
      : `- Tema de vocabulario: ${sel.focus}`,
    isGrammar
      ? `- Tema del texto: ${sel.extra}`
      : `- Tipo de vocabulario: ${sel.extra}`,
    `- Extensión: ${length.words}`,
    `- Formato: ${format.label.toLowerCase()}`,
    "",
    "Requisitos del texto:",
    "- Un título breve al inicio.",
    "- Lenguaje claro, natural y apropiado para el nivel.",
  ];
  if (isGrammar) {
    lines.push(
      `- Usa de forma recurrente y clara «${sel.focus}» a lo largo del texto.`
    );
  } else {
    lines.push(
      `- Incluye vocabulario variado del tema «${sel.focus}», sobre todo ${sel.extra.toLowerCase()}.`
    );
  }
  lines.push(
    "- Al final, agrega una lista de 8 palabras clave del texto con su traducción al español."
  );
  return lines.join("\n");
}

/** Copia texto al portapapeles con respaldo para contextos no seguros. */
function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve) => {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
    } finally {
      document.body.removeChild(ta);
    }
    resolve();
  });
}

/* Número de paso con círculo, reutilizado en todo el formulario. */
function StepChip({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium leading-none">
      <span
        className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
        aria-hidden
      >
        {n}
      </span>
      {children}
    </span>
  );
}

/**
 * Selector de temas: buscador + catálogo por grupos.
 *
 * Hay dos formas de grupo:
 *
 * - Tiempos verbales (Presente, Pasado, Futuro): un solo botón compuesto;
 *   el título queda a la izquierda y, como si fueran parte del mismo botón,
 *   sus opciones en línea a la derecha («Presente  simple  continuo …»).
 *   Mientras no haya elección se ven las opciones; al elegir una, la fila se
 *   resume a «Presente: simple» para ahorrar espacio. Pulsarla de nuevo
 *   vuelve a mostrar todas las opciones.
 * - El resto de grupos: filas plegables clásicas (título con chevron y
 *   opciones desplegadas debajo).
 *
 * Al elegir una opción, el grupo elegido permanece abierto para que la
 * elección siga viéndose (la opción activa queda resaltada) y todo lo demás
 * se minimiza. Si el usuario pliega el grupo, la cabecera muestra la
 * selección en una píldora bien visible. Mientras se busca, los grupos que
 * coinciden se muestran abiertos de golpe.
 */
function TopicPicker({
  groups,
  value,
  onChange,
  ariaLabel,
}: {
  groups: TopicGroup[];
  value: string;
  onChange: (label: string) => void;
  ariaLabel: string;
}) {
  const [query, setQuery] = React.useState("");
  /* Ids de los grupos abiertos. */
  const [openIds, setOpenIds] = React.useState<string[]>([]);

  const filtered = React.useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (i) => normalize(i.label).includes(q) || normalize(i.hint).includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, query]);

  /* Bloques: grupos consecutivos que comparten sección van juntos. */
  const blocks = React.useMemo(() => {
    const out: { section: string | undefined; groups: TopicGroup[] }[] = [];
    for (const g of filtered) {
      const last = out[out.length - 1];
      if (g.section && last?.section === g.section) last.groups.push(g);
      else out.push({ section: g.section, groups: [g] });
    }
    return out;
  }, [filtered]);

  const searching = query.trim().length > 0;

  function toggleGroup(id: string) {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  /* Al elegir una opción, SOLO el grupo elegido queda abierto (con la
   * opción activa resaltada, para que siempre se vea qué se escogió al
   * elegir o al cambiar); los demás se pliegan. */
  function pickItem(label: string) {
    onChange(label);
    const owner = groups.find((g) => g.items.some((i) => i.label === label));
    setOpenIds(owner ? [owner.id] : []);
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="relative border-b">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Buscar entre ${groups.reduce(
            (n, g) => n + g.items.length,
            0
          )} opciones…`}
          aria-label={`Buscar en ${ariaLabel}`}
          className="h-10 border-0 pl-9 pr-3 focus-visible:ring-0 focus-visible:ring-offset-0"
        />
      </div>
      <div className="scroll-fina max-h-[26rem] overflow-y-auto lg:max-h-[30rem]">
        {filtered.length === 0 ? (
          <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <SearchX className="h-4 w-4 shrink-0" aria-hidden />
            Ninguna opción coincide con «{query.trim()}».
          </p>
        ) : (
          <div className="divide-y">
            {blocks.map((block, bi) => (
              <div
                key={block.section ?? `bloque-${bi}`}
                className="p-3 sm:p-4"
              >
                {block.section && (
                  <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-primary/70"
                      aria-hidden
                    />
                    {block.section}
                  </p>
                )}
                <div className="space-y-1.5">
                  {block.groups.map((g) => {
                    const isTense = Boolean(g.section);
                    const selected = g.items.find((i) => i.label === value);
                    const isOpen = openIds.includes(g.id);

                    /* Tiempos verbales: botón compuesto, con las opciones
                     * en línea junto al título. Expandido mientras no haya
                     * elección (o si se busca o el usuario lo abre). */
                    const inlineOpen =
                      isTense &&
                      (searching ||
                        isOpen ||
                        (!value && openIds.length === 0));

                    /* Fila resumida del tiempo verbal elegido: «Presente:
                     * simple». Pulsarla vuelve a mostrar todas las opciones. */
                    if (isTense && selected && !inlineOpen) {
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => toggleGroup(g.id)}
                          aria-expanded={isOpen}
                          className="animate-scale-in flex w-full items-center gap-2 rounded-lg border border-primary/50 bg-primary/5 px-3 py-2 text-left shadow-sm transition-all duration-200 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                        >
                          <Check
                            className="h-4 w-4 shrink-0 text-primary"
                            aria-hidden
                          />
                          <span className="min-w-0 truncate text-sm">
                            <span className="font-semibold text-foreground">
                              {g.label}:
                            </span>{" "}
                            <span className="font-medium text-primary">
                              {shortLabel(g.label, selected.label)}
                            </span>
                          </span>
                          <ChevronDown
                            className={cn(
                              "ml-auto h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out",
                              isOpen && "rotate-180"
                            )}
                            aria-hidden
                          />
                        </button>
                      );
                    }

                    /* Botón compuesto: título a la izquierda y las opciones
                     * en línea a la derecha, como partes del mismo botón. */
                    if (inlineOpen) {
                      return (
                        <div
                          key={g.id}
                          className="animate-fade-in rounded-lg border bg-background/50 transition-colors duration-300 hover:border-primary/40"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2">
                            {/* El título también pliega/despliega el grupo. */}
                            <button
                              type="button"
                              onClick={() => toggleGroup(g.id)}
                              aria-expanded={inlineOpen}
                              title={
                                selected
                                  ? `${g.label}: ${selected.label} · pulsa para plegar`
                                  : `${g.label} · pulsa para plegar`
                              }
                              className="mr-1 rounded-md px-1 text-sm font-semibold text-foreground/90 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                            >
                              {g.label}
                            </button>
                            {g.items.map((item) => {
                              const active = value === item.label;
                              return (
                                <button
                                  key={item.label}
                                  type="button"
                                  onClick={() => pickItem(item.label)}
                                  aria-pressed={active}
                                  aria-label={item.label}
                                  title={`${item.label} · ${item.hint}`}
                                  className={cn(
                                    "rounded-full border px-2.5 py-1 text-[13px] leading-tight transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                                    active
                                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                      : "border-input bg-background text-muted-foreground hover:-translate-y-0.5 hover:border-primary/50 hover:text-foreground"
                                  )}
                                >
                                  {shortLabel(g.label, item.label)}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    /* El resto de grupos (y los tiempos verbales
                     * minimizados): fila plegable clásica. Los tiempos
                     * verbales despliegan su botón compuesto, no el panel. */
                    return (
                      <div
                        key={g.id}
                        className={cn(
                          "rounded-md",
                          selected && !isTense && "bg-primary/5"
                        )}
                      >
                        {/* Título del grupo: botón plegable con animación */}
                        <button
                          type="button"
                          onClick={() => toggleGroup(g.id)}
                          aria-expanded={searching || isOpen}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors duration-200 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-2.5"
                        >
                          <ChevronDown
                            className={cn(
                              "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out",
                              (searching || isOpen) && "rotate-180"
                            )}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold leading-snug text-foreground/90">
                            {g.label}
                          </span>
                          {selected ? (
                            <span
                              className="ml-auto inline-flex min-w-0 shrink-0 items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary"
                              title={`Elegido: ${selected.label}`}
                            >
                              <Check
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden
                              />
                              <span className="truncate">{selected.label}</span>
                            </span>
                          ) : (
                            <span className="ml-auto shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                              {g.items.length}
                            </span>
                          )}
                        </button>
                        {/* Contenido plegable: opciones del grupo.
                         * En los tiempos verbales no aplica: despliegan su
                         * botón compuesto en lugar de este panel. */}
                        {!isTense && (
                          <div
                            className={cn(
                              "grid transition-all duration-300 ease-out",
                              searching || isOpen
                                ? "grid-rows-[1fr] opacity-100"
                                : "invisible grid-rows-[0fr] opacity-0"
                            )}
                          >
                            <div className="overflow-hidden">
                              <div className="flex flex-wrap gap-1.5 px-2 pb-2.5 sm:pl-9 sm:pr-2.5">
                                {g.items.map((item) => {
                                  const active = value === item.label;
                                  return (
                                    <button
                                      key={item.label}
                                      type="button"
                                      onClick={() => pickItem(item.label)}
                                      aria-pressed={active}
                                      title={item.hint}
                                      className={cn(
                                        "rounded-full border px-3 py-1.5 text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                                        active
                                          ? "border-primary bg-primary text-primary-foreground shadow-sm"
                                          : "border-input bg-background text-muted-foreground hover:-translate-y-0.5 hover:border-primary/50 hover:text-foreground"
                                      )}
                                    >
                                      {item.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* Fila del panel lateral: una opción de la combinación elegida. */
function SelectionRow({
  icon: Icon,
  label,
  value,
  iconClass,
}: {
  icon: typeof BarChart3;
  label: string;
  value: string;
  iconClass: string;
}) {
  return (
    <li className="flex items-center gap-3">
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
          iconClass
        )}
        aria-hidden
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs leading-none text-muted-foreground">{label}</p>
        <p
          className={cn(
            "mt-1 truncate text-sm",
            value ? "font-semibold" : "italic text-muted-foreground/60"
          )}
          title={value || undefined}
        >
          {value || "Sin elegir"}
        </p>
      </div>
    </li>
  );
}

/* Panel lateral: la combinación en lista y como pedido copiable para la IA. */
function PromptPanel({ sel }: { sel: Omit<Selection, "level" | "category"> & {
  level: Level | "";
  category: Category | "";
} }) {
  const [copied, setCopied] = React.useState(false);
  const complete = Boolean(
    sel.level && sel.category && sel.focus && sel.extra
  );
  const isGrammar = sel.category === "gramatica";
  const prompt = React.useMemo(
    () =>
      complete && sel.level && sel.category
        ? buildPrompt({
            level: sel.level,
            category: sel.category,
            focus: sel.focus,
            extra: sel.extra,
            length: sel.length,
            format: sel.format,
          })
        : "",
    [complete, sel]
  );

  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  async function handleCopy() {
    if (!prompt) return;
    await copyToClipboard(prompt);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  const length = LENGTHS.find((l) => l.id === sel.length)!;
  const format = FORMATS.find((f) => f.id === sel.format)!;

  return (
    <Card className="animate-fade-in-up min-w-0 lg:sticky lg:top-6">
      <CardHeader className="pb-4">
        <CardTitle className="text-lg">Tu combinación</CardTitle>
        <CardDescription>
          Todo lo que elegiste, en vivo, como receta para tu IA.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <ul className="space-y-3">
          <SelectionRow
            icon={BarChart3}
            label="Nivel"
            value={sel.level ? `${sel.level} · ${LEVEL_LABELS[sel.level]}` : ""}
            iconClass="bg-[hsl(var(--primary)/0.1)] text-primary"
          />
          <SelectionRow
            icon={BookMarked}
            label="Práctica"
            value={sel.category ? CATEGORY_LABELS[sel.category] : ""}
            iconClass="bg-[hsl(var(--maya)/0.1)] text-[hsl(var(--maya))]"
          />
          <SelectionRow
            icon={Target}
            label={isGrammar ? "Punto de gramática" : "Tema de vocabulario"}
            value={sel.focus}
            iconClass="bg-[hsl(var(--rosa)/0.1)] text-[hsl(var(--rosa))]"
          />
          <SelectionRow
            icon={Tag}
            label={isGrammar ? "Tema del texto" : "Tipo de vocabulario"}
            value={sel.extra}
            iconClass="bg-[hsl(var(--oro)/0.14)] text-[hsl(var(--oro))]"
          />
          <SelectionRow
            icon={Ruler}
            label="Extensión"
            value={`${length.label} (${length.words})`}
            iconClass="bg-[hsl(var(--maya)/0.1)] text-[hsl(var(--maya))]"
          />
          <SelectionRow
            icon={FileText}
            label="Formato"
            value={format.label}
            iconClass="bg-[hsl(var(--rosa)/0.1)] text-[hsl(var(--rosa))]"
          />
        </ul>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Pedido para tu IA
          </p>
          <pre className="scroll-fina max-h-56 overflow-y-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground">
            {prompt ||
              "Elige nivel, práctica y enfoque para armar tu pedido."}
          </pre>
        </div>

        <div className="space-y-2">
          <Button
            className="w-full rounded-full"
            disabled={!complete}
            onClick={handleCopy}
          >
            {copied ? (
              <>
                <Check aria-hidden />
                ¡Copiado!
              </>
            ) : (
              <>
                <Copy aria-hidden />
                Copiar pedido
              </>
            )}
          </Button>
          <Link
            href="/texto-propio"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-input bg-background text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <FileUp aria-hidden />
            Ir a Texto propio
          </Link>
        </div>

        <ol className="space-y-1 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
          <li>
            <span className="font-semibold text-foreground">1.</span> Copia el
            pedido y pídeselo a tu IA.
          </li>
          <li>
            <span className="font-semibold text-foreground">2.</span> Ella te
            devuelve un texto en inglés.
          </li>
          <li>
            <span className="font-semibold text-foreground">3.</span> Pégalo en{" "}
            <Link
              href="/texto-propio"
              className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
            >
              Texto propio
            </Link>{" "}
            y léelo aquí.
          </li>
        </ol>
      </CardContent>
    </Card>
  );
}

export default function HomePage() {
  const [level, setLevel] = React.useState<Level | "">("");
  const [category, setCategory] = React.useState<Category | "">("");
  const [focus, setFocus] = React.useState("");
  const [extra, setExtra] = React.useState("");
  const [length, setLength] = React.useState<LengthId>("medio");
  const [format, setFormat] = React.useState<FormatId>("historia");

  const isGrammar = category === "gramatica";

  /* Lectura del catálogo que coincide con la combinación elegida. */
  const reading = React.useMemo(() => {
    if (!level || !category || !focus) return undefined;
    if (category === "gramatica") {
      // El punto de gramática empata con el tiempo verbal del catálogo y el
      // paso 4 con el tema.
      return extra
        ? readings.find(
            (r) =>
              r.level === level &&
              r.category === "gramatica" &&
              r.topic === extra &&
              r.tense === focus
          )
        : undefined;
    }
    return readings.find(
      (r) => r.level === level && r.category === "vocabulario" && r.topic === focus
    );
  }, [level, category, focus, extra]);

  const hasSelection = Boolean(level || category || focus || extra);

  /* Al cambiar de categoría manualmente, el enfoque y el paso 4 se
   * reinician (las listas son distintas). Los atajos como Sorpréndeme
   * fijan todos los campos de golpe y no pasan por aquí. */
  function pickCategory(id: Category) {
    setCategory(id);
    setFocus("");
    setExtra("");
  }

  function clearSelection() {
    setLevel("");
    setCategory("");
    setFocus("");
    setExtra("");
  }

  function surpriseMe() {
    const random = readings[Math.floor(Math.random() * readings.length)];
    setLevel(random.level);
    setCategory(random.category);
    if (random.category === "gramatica") {
      setFocus(random.tense);
      setExtra(random.topic);
    } else {
      setFocus(random.topic);
      setExtra("Palabras frecuentes del tema");
    }
  }

  function selectReading(r: Reading) {
    setLevel(r.level);
    setCategory(r.category);
    if (r.category === "gramatica") {
      setFocus(r.tense);
      setExtra(r.topic);
    } else {
      setFocus(r.topic);
      setExtra("Palabras frecuentes del tema");
    }
  }

  /* Abre una lectura fácil de ejemplo del catálogo. */
  function startEasy() {
    setLevel("A1");
    setCategory("gramatica");
    setFocus("Presente simple");
    setExtra("Vida diaria");
  }

  return (
    <div className="space-y-8">
      <section className="animate-fade-in-up flex items-center gap-4">
        <div
          className="w-1.5 shrink-0 self-stretch rounded-full bg-gradient-to-b from-[hsl(var(--primary))] to-[hsl(var(--oro))]"
          aria-hidden
        />
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Elige tu lectura en inglés
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Combina nivel, práctica y enfoque: {GRAMMAR_COUNT} puntos de
            gramática y {VOCAB_COUNT} temas de vocabulario. Guarda palabras en
            tu{" "}
            <Link
              href="/lista"
              className="font-medium text-primary underline underline-offset-4 transition-opacity hover:opacity-80"
            >
              lista
            </Link>{" "}
            o pídele un texto a tu IA si el catálogo se queda corto.
          </p>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="animate-fade-in-up min-w-0">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Armar mi lectura</CardTitle>
              <div className="flex gap-2">
                {hasSelection && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={clearSelection}
                    aria-label="Limpiar la selección"
                  >
                    <X aria-hidden />
                    Limpiar
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={surpriseMe}
                  title="Abre una lectura al azar del catálogo"
                >
                  <Shuffle aria-hidden />
                  Sorpréndeme
                </Button>
              </div>
            </div>
            <CardDescription>
              Cada elección se refleja al instante en tu combinación, a la
              derecha.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* Paso 1: nivel */}
            <div className="space-y-2.5">
              <StepChip n={1}>Nivel (CEFR)</StepChip>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label="Nivel CEFR"
              >
                {LEVELS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLevel(l)}
                    aria-pressed={level === l}
                    title={`${l} · ${LEVEL_LABELS[l]}`}
                    className={cn(
                      "h-10 min-w-12 rounded-full border px-3 text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      level === l
                        ? "border-primary bg-primary text-primary-foreground shadow-sm"
                        : "border-input bg-background text-muted-foreground hover:-translate-y-0.5 hover:border-primary/50 hover:text-foreground"
                    )}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {/* Paso 2: tipo de práctica */}
            <div className="space-y-2.5 border-t pt-6">
              <StepChip n={2}>Tipo de práctica</StepChip>
              <div className="grid gap-3 sm:grid-cols-2">
                {CATEGORY_META.map(
                  ({ id, label, icon: Icon, description, options }) => {
                    const active = category === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => pickCategory(id)}
                        aria-pressed={active}
                        disabled={!level}
                        className={cn(
                          "flex flex-col gap-2 rounded-lg border p-4 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60",
                          active
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-input bg-background hover:-translate-y-0.5 hover:border-primary/50"
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <Icon
                            className={cn(
                              "h-4 w-4",
                              active
                                ? "text-primary"
                                : "text-muted-foreground"
                            )}
                            aria-hidden
                          />
                          <span className="text-sm font-semibold">{label}</span>
                          <Badge variant="outline" className="ml-auto shrink-0">
                            {options}
                          </Badge>
                          {active && (
                            <Check
                              className="h-4 w-4 shrink-0 text-primary"
                              aria-hidden
                            />
                          )}
                        </span>
                        <span className="text-xs leading-relaxed text-muted-foreground">
                          {description}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Paso 3: enfoque (punto de gramática o tema de vocabulario) */}
            {category && (
              <div className="animate-fade-in space-y-2.5 border-t pt-6">
                <StepChip n={3}>
                  {isGrammar ? "Punto de gramática" : "Tema de vocabulario"}
                </StepChip>
                <TopicPicker
                  groups={isGrammar ? GRAMMAR_GROUPS : VOCAB_GROUPS}
                  value={focus}
                  onChange={setFocus}
                  ariaLabel={
                    isGrammar ? "puntos de gramática" : "temas de vocabulario"
                  }
                />
              </div>
            )}

            {/* Paso 4: tema del texto (gramática) o tipo de vocabulario */}
            {category && focus && (
              <div className="animate-fade-in space-y-2.5 border-t pt-6">
                <StepChip n={4}>
                  {isGrammar ? "Tema del texto" : "Tipo de vocabulario"}
                </StepChip>
                {isGrammar ? (
                  <Select
                    aria-label="Tema del texto"
                    value={extra}
                    onChange={(e) => setExtra(e.target.value)}
                  >
                    <option value="">Elige un tema</option>
                    {VOCAB_GROUPS.map((g) => (
                      <optgroup key={g.id} label={g.label}>
                        {g.items.map((i) => (
                          <option key={i.label} value={i.label}>
                            {i.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </Select>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {VOCAB_KINDS.map((k) => {
                      const active = extra === k.label;
                      return (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => setExtra(k.label)}
                          aria-pressed={active}
                          title={k.hint}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-sm transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                            active
                              ? "border-primary bg-primary text-primary-foreground shadow-sm"
                              : "border-input bg-background text-muted-foreground hover:-translate-y-0.5 hover:border-primary/50 hover:text-foreground"
                          )}
                        >
                          {k.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Paso 5: extras que solo afectan al pedido para la IA */}
            {category && focus && extra && (
              <div className="animate-fade-in space-y-2.5 border-t pt-6">
                <StepChip n={5}>Extras del pedido</StepChip>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="extension">Extensión</Label>
                    <Select
                      id="extension"
                      value={length}
                      onChange={(e) => setLength(e.target.value as LengthId)}
                    >
                      {LENGTHS.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.label} · {l.words}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="formato">Formato</Label>
                    <Select
                      id="formato"
                      value={format}
                      onChange={(e) => setFormat(e.target.value as FormatId)}
                    >
                      {FORMATS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <PromptPanel
          sel={{
            level,
            category,
            focus,
            extra,
            length,
            format,
          }}
        />
      </div>

      {reading ? (
        <ReadingView
          title={reading.title}
          text={reading.text}
          source={reading.title}
          keywords={reading.keywords}
          badges={[
            reading.level,
            CATEGORY_LABELS[reading.category],
            reading.topic,
            reading.tense,
          ]}
        />
      ) : level && category && focus && extra ? (
        <Card className="animate-fade-in border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <Sparkles className="h-10 w-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">
              No hay lectura en el catálogo para esta combinación exacta.
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              Copia tu pedido del panel y pídele el texto a tu IA: pégalo en{" "}
              <Link
                href="/texto-propio"
                className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
              >
                Texto propio
              </Link>{" "}
              para leerlo con la misma experiencia.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button variant="outline" onClick={surpriseMe}>
                <Shuffle aria-hidden />
                Sorpréndeme con una del catálogo
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="animate-fade-in border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <BookOpenText className="h-10 w-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">
              Elige nivel, práctica, enfoque y un paso más.
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              Arriba tienes {GRAMMAR_COUNT} puntos de gramática y {VOCAB_COUNT}{" "}
              temas de vocabulario; el catálogo también tiene lecturas listas.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button onClick={startEasy}>
                <Sparkles aria-hidden />
                Empezar con una fácil (A1)
              </Button>
              <Button variant="outline" onClick={surpriseMe}>
                <Shuffle aria-hidden />
                Sorpréndeme
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Catálogo completo, para ver exactamente qué hay */}
      <details className="group rounded-lg border bg-muted/30">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-lg">
          <span className="inline-flex items-center gap-2">
            <BookOpenText
              className="h-4 w-4 text-muted-foreground"
              aria-hidden
            />
            Ver el catálogo completo ({readings.length} lecturas)
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <ul className="scroll-fina max-h-72 divide-y overflow-y-auto border-t">
          {readings.map((r) => {
            const current = reading?.id === r.id;
            return (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => selectReading(r)}
                  aria-current={current || undefined}
                  className={cn(
                    "flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    current && "bg-primary/5"
                  )}
                >
                  <Badge
                    variant={current ? "default" : "secondary"}
                    className="shrink-0"
                  >
                    {r.level}
                  </Badge>
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate text-sm font-medium",
                        current && "text-primary"
                      )}
                    >
                      {r.title}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {CATEGORY_LABELS[r.category]} · {r.topic} · {r.tense}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}
