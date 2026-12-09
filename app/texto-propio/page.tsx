"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BookMarked,
  FileText,
  Sparkles,
  Tags,
  Timer,
  Type,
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
import { Textarea } from "@/components/ui/textarea";
import { analyzeText } from "@/lib/analyze";
import { GRAMMAR_GROUPS, VOCAB_GROUPS } from "@/lib/topics";
import { cn } from "@/lib/utils";

/* Totales del catálogo, para poner los hallazgos en contexto. */
const GRAMMAR_TOTAL = GRAMMAR_GROUPS.reduce(
  (n, g) => n + g.items.length,
  0
);
const VOCAB_TOTAL = VOCAB_GROUPS.reduce((n, g) => n + g.items.length, 0);

type Step = "entrada" | "vista-previa" | "lectura";

const STEPS: { id: Step; label: string; number: number }[] = [
  { id: "entrada", label: "Elegir texto", number: 1 },
  { id: "vista-previa", label: "Vista previa", number: 2 },
  { id: "lectura", label: "Leer y escuchar", number: 3 },
];

function StepIndicator({ current }: { current: Step }) {
  const currentIndex = STEPS.findIndex((s) => s.id === current);
  return (
    <ol
      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"
      aria-label="Pasos del proceso"
    >
      {STEPS.map((step, i) => {
        const active = i === currentIndex;
        const done = i < currentIndex;
        return (
          <React.Fragment key={step.id}>
            {i > 0 && (
              <span
                aria-hidden
                className={cn(
                  "h-px w-6 transition-colors duration-300",
                  done ? "bg-primary/60" : "bg-border"
                )}
              />
            )}
            <li
              className={cn(
                "flex items-center gap-1.5 font-medium transition-colors duration-300",
                active
                  ? "text-foreground"
                  : done
                    ? "text-muted-foreground"
                    : "text-muted-foreground/60"
              )}
              aria-current={active ? "step" : undefined}
            >
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold transition-colors duration-300",
                  active
                    ? "bg-primary text-primary-foreground"
                    : done
                      ? "bg-secondary text-secondary-foreground"
                      : "bg-muted text-muted-foreground"
                )}
                aria-hidden
              >
                {step.number}
              </span>
              {step.label}
            </li>
          </React.Fragment>
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Análisis del texto                                                  */
/* ------------------------------------------------------------------ */

/** Métricas del texto: palabras, oraciones, variedad y tiempo de lectura. */
function StatChip({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Type;
  label: string;
  value: string;
}) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1.5 text-sm">
      <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </span>
  );
}

/**
 * Tarjeta con todo lo detectado en el texto: gramática y temas de
 * vocabulario, agrupados igual que el catálogo de la página principal.
 */
function AnalysisCard({
  grammarCount,
  vocabCount,
  wordCount,
  sentenceCount,
  uniqueWordCount,
  estimatedLevel,
  grammarGroups,
  vocabGroups,
}: {
  grammarCount: number;
  vocabCount: number;
  wordCount: number;
  sentenceCount: number;
  uniqueWordCount: number;
  estimatedLevel: string;
  grammarGroups: {
    section?: string;
    groupLabel: string;
    items: { label: string; count: number; examples: string[] }[];
  }[];
  vocabGroups: {
    groupLabel: string;
    items: { label: string; count: number; words: string[] }[];
  }[];
}) {
  const readingMinutes = Math.max(1, Math.round(wordCount / 130));

  return (
    <Card className="animate-fade-in-up">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>Qué contiene tu texto</CardTitle>
          {estimatedLevel && (
            <Badge title="Estimación a partir de la gramática detectada; no es un examen.">
              Nivel estimado: {estimatedLevel}
            </Badge>
          )}
        </div>
        <CardDescription>
          Detección automática de gramática y temas de vocabulario, con las
          mismas categorías del catálogo: lo que aparezca aquí lo puedes
          practicar en{" "}
          <Link
            href="/"
            className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
          >
            Lecturas
          </Link>
          .
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Métricas */}
        <div className="flex flex-wrap gap-2">
          <StatChip icon={Type} label="Palabras" value={String(wordCount)} />
          <StatChip
            icon={Type}
            label="Únicas"
            value={String(uniqueWordCount)}
          />
          <StatChip
            icon={FileText}
            label="Oraciones"
            value={String(sentenceCount)}
          />
          <StatChip
            icon={Timer}
            label="Lectura"
            value={`~${readingMinutes} min`}
          />
        </div>

        {/* Gramática detectada */}
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <BookMarked
              className="h-4 w-4 text-[hsl(var(--rosa))]"
              aria-hidden
            />
            Gramática detectada
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {grammarCount} de {GRAMMAR_TOTAL}
            </span>
          </h3>
          {grammarGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No detectamos puntos de gramática reconocibles. Añade más
              texto o revisa que esté en inglés.
            </p>
          ) : (
            <div className="space-y-4">
              {grammarGroups.map((group, i) => (
                <div
                  key={`${group.groupLabel}-${i}`}
                  className="rounded-lg border bg-background/60 p-3"
                >
                  <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.section && (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-primary/70"
                        aria-hidden
                      />
                    )}
                    {group.section
                      ? `${group.section} · ${group.groupLabel}`
                      : group.groupLabel}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.items.map((item) => (
                      <span
                        key={item.label}
                        title={
                          item.examples.length
                            ? `Ejemplos: ${item.examples.join(", ")}`
                            : undefined
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-input bg-background px-3 py-1 text-[13px] text-foreground transition-colors hover:border-primary/50"
                      >
                        {item.label}
                        <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-semibold tabular-nums text-primary">
                          {item.count}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Temas de vocabulario */}
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Tags className="h-4 w-4 text-[hsl(var(--maya))]" aria-hidden />
            Temas de vocabulario
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {vocabCount} de {VOCAB_TOTAL}
            </span>
          </h3>
          {vocabGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No detectamos vocabulario de los temas del catálogo. Puede que
              el texto use un léxico muy específico.
            </p>
          ) : (
            <div className="space-y-4">
              {vocabGroups.map((group, i) => (
                <div
                  key={`${group.groupLabel}-${i}`}
                  className="rounded-lg border bg-background/60 p-3"
                >
                  <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.groupLabel}
                  </p>
                  <ul className="space-y-2">
                    {group.items.map((item) => (
                      <li key={item.label} className="min-w-0">
                        <p className="text-sm font-medium">
                          {item.label}
                          <span className="ml-2 text-xs font-normal tabular-nums text-muted-foreground">
                            {item.count}{" "}
                            {item.count === 1
                              ? "aparición"
                              : "apariciones"}
                          </span>
                        </p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.words.map((w) => (
                            <span
                              key={w}
                              className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                            >
                              {w}
                            </span>
                          ))}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

/** Fragmento de texto que devuelve pdf.js (posición, ancho y fin de línea). */
interface PdfTextItem {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  hasEOL?: boolean;
}

/**
 * Une los fragmentos de una página respetando su posición. pdf.js parte
 * muchas palabras en varios fragmentos: unirlos siempre con espacio rompía
 * las palabras («kit chen»). Aquí solo se añade espacio cuando hay un hueco
 * real entre fragmentos, y un guion de fin de línea se une con la siguiente
 * línea («pro-» + «duct» → «product»).
 */
function joinPdfItems(items: PdfTextItem[]): string {
  let out = "";
  let prevEnd: number | null = null;
  let prevY: number | null = null;
  for (const item of items) {
    const str = item.str ?? "";
    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const size = item.height && item.height > 0 ? item.height : 10;
    if (str) {
      if (prevY !== null && Math.abs(y - prevY) > size * 0.5) {
        if (/[A-Za-z]-\n?$/.test(out) && /^[a-z]/.test(str)) {
          out = out.replace(/-\n?$/, "");
        } else if (!/\n$/.test(out)) {
          out += "\n";
        }
      } else if (
        prevEnd !== null &&
        x - prevEnd > size * 0.15 &&
        !/\s$/.test(out) &&
        !/^\s/.test(str)
      ) {
        out += " ";
      }
      out += str;
      prevEnd = x + (item.width ?? 0);
      prevY = y;
    }
    if (item.hasEOL) {
      if (!/\n$/.test(out)) out += "\n";
      // Se conserva la posición Y: el siguiente fragmento la compara para
      // saber si cambió de línea y poder unir un guion de fin de línea.
      prevEnd = null;
    }
  }
  return out;
}

export default function TextoPropioPage() {
  const [step, setStep] = React.useState<Step>("entrada");
  const [text, setText] = React.useState("");
  const [extracting, setExtracting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  /*
   * El análisis se hace en cuanto cambia el texto, pero diferido para no
   * frenar la escritura en textos largos.
   */
  const deferredText = React.useDeferredValue(text);
  const analysis = React.useMemo(
    () => analyzeText(deferredText),
    [deferredText]
  );
  const analyzed = deferredText.trim().length > 0;

  /* Gramática agrupada por grupo del catálogo (y sección si aplica). */
  const grammarGroups = React.useMemo(() => {
    const out: {
      section?: string;
      groupLabel: string;
      items: { label: string; count: number; examples: string[] }[];
    }[] = [];
    for (const hit of analysis.grammar) {
      const last = out[out.length - 1];
      if (last && last.groupLabel === hit.groupLabel) {
        last.items.push({
          label: hit.label,
          count: hit.count,
          examples: hit.examples,
        });
      } else {
        out.push({
          section: hit.groupSection,
          groupLabel: hit.groupLabel,
          items: [
            { label: hit.label, count: hit.count, examples: hit.examples },
          ],
        });
      }
    }
    return out;
  }, [analysis]);

  /* Vocabulario agrupado por grupo del catálogo. */
  const vocabGroups = React.useMemo(() => {
    const out: {
      groupLabel: string;
      items: { label: string; count: number; words: string[] }[];
    }[] = [];
    for (const hit of analysis.vocab) {
      const last = out[out.length - 1];
      if (last && last.groupLabel === hit.groupLabel) {
        last.items.push({
          label: hit.label,
          count: hit.count,
          words: hit.words,
        });
      } else {
        out.push({
          groupLabel: hit.groupLabel,
          items: [{ label: hit.label, count: hit.count, words: hit.words }],
        });
      }
    }
    return out;
  }, [analysis]);

  async function extractPdf(file: File) {
    setError(null);
    setExtracting(true);
    try {
      const pdfjs = await import("pdfjs-dist");
      // El worker se descarga de un CDN con la versión exacta del paquete;
      // la extracción del texto ocurre por completo en tu navegador.
      pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

      const buffer = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(buffer),
      }).promise;

      let extracted = "";
      for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
        const page = await doc.getPage(pageNum);
        const content = await page.getTextContent();
        extracted += joinPdfItems(
          content.items as PdfTextItem[]
        ) + "\n\n";
      }
      const clean = extracted.trim();
      if (!clean) {
        setError(
          "No encontramos texto en ese PDF. Si es un escaneo o una imagen, esta versión no puede extraerlo (no incluye reconocimiento óptico de caracteres)."
        );
        return;
      }
      setText(clean);
      setStep("vista-previa");
    } catch {
      setError(
        "No pudimos leer ese PDF. Verifica que el archivo no esté protegido con contraseña e inténtalo de nuevo."
      );
    } finally {
      setExtracting(false);
    }
  }

  function resetToInput() {
    setStep("entrada");
    setError(null);
  }

  return (
    <div className="space-y-6">
      <section className="animate-fade-in-up space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Texto propio</h1>
        <p className="text-muted-foreground">
          Escribe, pega o sube un PDF en inglés. Todo se procesa en tu
          navegador: al pasar a la vista previa, el texto se analiza y se
          cataloga punto por punto.
        </p>
      </section>

      <StepIndicator current={step} />

      <div className="animate-fade-in-up rounded-lg border bg-[hsl(var(--maya)/0.08)] px-4 py-2.5">
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Sparkles
            className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--maya))]"
            aria-hidden
          />
          <span>
            ¿Sin texto a la mano? Copia un pedido listo para tu IA en{" "}
            <Link
              href="/"
              className="font-medium text-primary underline underline-offset-2 hover:opacity-80"
            >
              Lecturas
            </Link>{" "}
            y pega aquí el texto que te regrese.
          </span>
        </p>
      </div>

      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--oro))]"
          aria-hidden
        />
        El texto propio no se adapta a tu nivel; la traducción con hueco solo
        existe en las lecturas del catálogo.
      </p>

      {step === "entrada" && (
        <Card className="animate-fade-in-up">
          <CardHeader>
            <CardTitle>Tu texto en inglés</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="texto" className="sr-only">
                Tu texto en inglés
              </Label>
              <Textarea
                id="texto"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Pega aquí tu texto en inglés…"
                className="min-h-[38dvh] resize-y text-base leading-relaxed sm:min-h-[42dvh]"
              />
            </div>
            {/* Resumen del análisis en vivo, mientras se escribe. */}
            {analyzed && (
              <p className="animate-fade-in flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                <Sparkles
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden
                />
                Detectado: {analysis.grammar.length} puntos de gramática y{" "}
                {analysis.vocab.length} temas de vocabulario
                {analysis.estimatedLevel && (
                  <>
                    {" "}
                    · nivel estimado{" "}
                    <span className="font-semibold text-foreground">
                      {analysis.estimatedLevel}
                    </span>
                  </>
                )}
                . El detalle completo aparece en la vista previa.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                disabled={!text.trim()}
                onClick={() => setStep("vista-previa")}
              >
                Ver vista previa
              </Button>
              <Button
                variant="outline"
                disabled={extracting}
                onClick={() => fileRef.current?.click()}
              >
                <FileText aria-hidden />
                {extracting ? "Extrayendo texto…" : "Subir PDF"}
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void extractPdf(file);
                  e.target.value = "";
                }}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </CardContent>
        </Card>
      )}

      {step === "vista-previa" && (
        <div className="space-y-6">
          <Card className="animate-fade-in-up">
            <CardHeader>
              <CardTitle>Vista previa</CardTitle>
              <CardDescription>
                Toca cualquier palabra para consultarla.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="scroll-fina max-h-[45dvh] overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-4 text-sm leading-relaxed sm:text-base">
                {text}
              </div>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => setStep("lectura")}>
                  Leer este texto
                </Button>
                <Button variant="outline" onClick={resetToInput}>
                  Cambiar el texto
                </Button>
              </div>
            </CardContent>
          </Card>

          <AnalysisCard
            grammarCount={analysis.grammar.length}
            vocabCount={analysis.vocab.length}
            wordCount={analysis.wordCount}
            sentenceCount={analysis.sentenceCount}
            uniqueWordCount={analysis.uniqueWordCount}
            estimatedLevel={analysis.estimatedLevel}
            grammarGroups={grammarGroups}
            vocabGroups={vocabGroups}
          />
        </div>
      )}

      {step === "lectura" && (
        <ReadingView
          title="Tu texto"
          description="Toca cualquier palabra para consultarla en el catálogo local."
          text={text}
          source="Texto propio"
          variant="libro"
          useDictionary
        />
      )}
    </div>
  );
}
