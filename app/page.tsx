"use client";

import * as React from "react";
import Link from "next/link";
import {
  BarChart3,
  BookMarked,
  BookOpenText,
  Check,
  ChevronDown,
  Clock3,
  Copy,
  FileUp,
  Shuffle,
  Sparkles,
  Tag,
  Tags,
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
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  CATEGORY_LABELS,
  LEVELS,
  findReading,
  getTenses,
  getTopics,
  readings,
  type Category,
  type Level,
  type Reading,
} from "@/lib/content";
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
}[] = [
  {
    id: "gramatica",
    label: "Gramática",
    icon: BookMarked,
    description:
      "Textos que repiten un tiempo verbal para que lo domines en contexto.",
  },
  {
    id: "vocabulario",
    label: "Vocabulario",
    icon: Tags,
    description:
      "Palabras clave de un tema concreto para ampliar tu léxico.",
  },
];

/** Arma el pedido (prompt) que el usuario puede copiar y llevar a su IA. */
function buildPrompt(
  level: Level,
  category: Category,
  topic: string,
  tense: string
): string {
  const enfoque =
    category === "gramatica"
      ? `gramática, usando sobre todo el tiempo verbal «${tense}»`
      : `vocabulario, incluyendo palabras clave del tema «${topic}»`;
  return [
    "Genera un texto corto en inglés para practicar lectura, con estas características:",
    "",
    `- Nivel: ${level} del MCER (${LEVEL_LABELS[level]})`,
    `- Tema: ${topic}`,
    `- Enfoque: ${enfoque}`,
    "",
    "Requisitos del texto:",
    "- Entre 120 y 180 palabras, con un título breve.",
    "- Lenguaje claro, natural y apropiado para el nivel.",
    "- Al final, agrega una lista de 6 palabras clave del texto con su traducción al español.",
  ].join("\n");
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
            value
              ? "font-semibold"
              : "italic text-muted-foreground/60"
          )}
        >
          {value || "Sin elegir"}
        </p>
      </div>
    </li>
  );
}

/* Panel lateral: la combinación en lista y como pedido copiable para la IA. */
function PromptPanel({
  level,
  category,
  topic,
  tense,
}: {
  level: Level | "";
  category: Category | "";
  topic: string;
  tense: string;
}) {
  const [copied, setCopied] = React.useState(false);
  const complete = Boolean(level && category && topic && tense);
  const prompt = React.useMemo(
    () =>
      level && category && topic && tense
        ? buildPrompt(level, category, topic, tense)
        : "",
    [level, category, topic, tense]
  );

  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function handleCopy() {
    if (!prompt) return;
    await copyToClipboard(prompt);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card className="animate-fade-in-up lg:sticky lg:top-20">
      <CardHeader className="pb-4">
        <CardTitle className="text-lg">Tu combinación</CardTitle>
        <CardDescription>
          Pídele un texto nuevo a tu IA favorita con esta receta.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <ul className="space-y-3">
          <SelectionRow
            icon={BarChart3}
            label="Nivel"
            value={level || ""}
            iconClass="bg-[hsl(var(--primary)/0.1)] text-primary"
          />
          <SelectionRow
            icon={BookMarked}
            label="Práctica"
            value={category ? CATEGORY_LABELS[category] : ""}
            iconClass="bg-[hsl(var(--maya)/0.1)] text-[hsl(var(--maya))]"
          />
          <SelectionRow
            icon={Tag}
            label="Tema"
            value={topic}
            iconClass="bg-[hsl(var(--rosa)/0.1)] text-[hsl(var(--rosa))]"
          />
          <SelectionRow
            icon={Clock3}
            label="Tiempo verbal"
            value={tense}
            iconClass="bg-[hsl(var(--oro)/0.14)] text-[hsl(var(--oro))]"
          />
        </ul>

        <div className="space-y-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Pedido para tu IA
          </p>
          <pre className="whitespace-pre-wrap rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground">
            {prompt || "Elige nivel, práctica, tema y tiempo verbal para armar tu pedido."}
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
  const [topic, setTopic] = React.useState("");
  const [tense, setTense] = React.useState("");

  const topics = React.useMemo(
    () => (level && category ? getTopics(level, category) : []),
    [level, category]
  );

  const tenses = React.useMemo(
    () => (level && category && topic ? getTenses(level, category, topic) : []),
    [level, category, topic]
  );

  /* Qué hay disponible de cada categoría en el nivel elegido. */
  const offerByCategory = React.useMemo(() => {
    const map: Record<Category, Reading[]> = {
      gramatica: [],
      vocabulario: [],
    };
    if (level) {
      for (const r of readings) {
        if (r.level === level) map[r.category].push(r);
      }
    }
    return map;
  }, [level]);

  const reading = React.useMemo(
    () =>
      level && category && topic && tense
        ? findReading(level, category, topic, tense)
        : undefined,
    [level, category, topic, tense]
  );

  // Al cambiar nivel o categoría, el tema se conserva solo si sigue disponible.
  React.useEffect(() => {
    setTopic((prev) => {
      if (!level || !category) return "";
      return prev && getTopics(level, category).includes(prev) ? prev : "";
    });
  }, [level, category]);

  // Al cambiar el tema, el tiempo verbal se conserva solo si sigue disponible.
  React.useEffect(() => {
    setTense((prev) => {
      if (!level || !category || !topic) return "";
      return prev && getTenses(level, category, topic).includes(prev)
        ? prev
        : "";
    });
  }, [level, category, topic]);

  function clearSelection() {
    setLevel("");
    setCategory("");
    setTopic("");
    setTense("");
  }

  function surpriseMe() {
    const random = readings[Math.floor(Math.random() * readings.length)];
    setLevel(random.level);
    setCategory(random.category);
    setTopic(random.topic);
    setTense(random.tense);
  }

  function selectReading(r: Reading) {
    setLevel(r.level);
    setCategory(r.category);
    setTopic(r.topic);
    setTense(r.tense);
  }

  return (
    <div className="space-y-8">
      <section className="animate-fade-in-up space-y-3">
        <div
          className="h-1.5 w-24 rounded-full bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--oro))]"
          aria-hidden
        />
        <h1 className="text-3xl font-bold tracking-tight">
          Elige tu lectura en inglés
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Combina nivel, práctica, tema y tiempo verbal. Toca las palabras
          resaltadas y guárdalas en tu{" "}
          <Link
            href="/lista"
            className="font-medium text-primary underline underline-offset-4 transition-opacity hover:opacity-80"
          >
            lista
          </Link>
          ; si el catálogo se queda corto, copia tu combinación y pídele un
          texto a tu IA.
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8">
        <Card className="animate-fade-in-up">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Buscar lectura</CardTitle>
              <div className="flex gap-2">
                {(level || category || topic || tense) && (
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
              {readings.length} lecturas del catálogo · también puedes generar
              la tuya con tu IA
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Paso 1: nivel */}
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium leading-none">
                <span
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
                  aria-hidden
                >
                  1
                </span>
                Nivel (CEFR)
              </span>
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

            {/* Paso 2: tipo de práctica, con lo que hay disponible */}
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium leading-none">
                <span
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
                  aria-hidden
                >
                  2
                </span>
                Tipo de práctica
              </span>
              <div className="grid gap-3 sm:grid-cols-2">
                {CATEGORY_META.map(
                  ({ id, label, icon: Icon, description }) => {
                    const offer = offerByCategory[id];
                    const active = category === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setCategory(id)}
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
                          {active && (
                            <Check
                              className="ml-auto h-4 w-4 text-primary"
                              aria-hidden
                            />
                          )}
                        </span>
                        <span className="text-xs leading-relaxed text-muted-foreground">
                          {description}
                        </span>
                        <span
                          className={cn(
                            "text-xs leading-snug",
                            offer.length
                              ? "text-muted-foreground"
                              : "italic text-muted-foreground/60"
                          )}
                        >
                          {level &&
                            (offer.length
                              ? `En ${level}: ${offer
                                  .map((r) => `${r.topic} — ${r.tense}`)
                                  .join(" · ")}`
                              : `Aún no hay lecturas en ${level}`)}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            {/* Pasos 3 y 4: tema y tiempo verbal */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="tema">
                  <span
                    className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
                    aria-hidden
                  >
                    3
                  </span>
                  Tema
                </Label>
                <Select
                  id="tema"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  disabled={!category || topics.length === 0}
                >
                  <option value="">
                    {category ? "Elige un tema" : "Elige primero la práctica"}
                  </option>
                  {topics.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tiempo">
                  <span
                    className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
                    aria-hidden
                  >
                    4
                  </span>
                  Tiempo verbal
                </Label>
                <Select
                  id="tiempo"
                  value={tense}
                  onChange={(e) => setTense(e.target.value)}
                  disabled={!topic || tenses.length === 0}
                >
                  <option value="">
                    {topic ? "Elige un tiempo verbal" : "Elige primero el tema"}
                  </option>
                  {tenses.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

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
                            {CATEGORY_LABELS[r.category]} · {r.topic} ·{" "}
                            {r.tense}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </details>
          </CardContent>
        </Card>

        <PromptPanel
          level={level}
          category={category}
          topic={topic}
          tense={tense}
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
      ) : (
        <Card className="animate-fade-in border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <BookOpenText className="h-10 w-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">
              Selecciona nivel, tipo, tema y tiempo verbal.
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              Elige una lectura del catálogo, o copia tu combinación y pídele a
              tu IA un texto nuevo para leer en Texto propio.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button
                onClick={() => {
                  setLevel("A1");
                  setCategory("gramatica");
                  setTopic("Vida diaria");
                  setTense("Presente simple");
                }}
              >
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
    </div>
  );
}
