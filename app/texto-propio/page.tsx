"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, FileText, Sparkles } from "lucide-react";

import { ReadingView } from "@/components/reading-view";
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
import { cn } from "@/lib/utils";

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

export default function TextoPropioPage() {
  const [step, setStep] = React.useState<Step>("entrada");
  const [text, setText] = React.useState("");
  const [extracting, setExtracting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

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
        const items = content.items as { str?: string }[];
        extracted += items.map((item) => item.str ?? "").join(" ") + "\n\n";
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
          navegador.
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
        <Card className="animate-fade-in-up">
          <CardHeader>
            <CardTitle>Vista previa</CardTitle>
            <CardDescription>Toca cualquier palabra para consultarla.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="scroll-fina max-h-[45dvh] overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-4 font-serif text-sm leading-relaxed sm:text-base">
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
      )}

      {step === "lectura" && (
        <ReadingView
          title="Tu texto"
          description="Toca cualquier palabra para consultarla en el catálogo local."
          text={text}
          source="Texto propio"
          useDictionary
        />
      )}
    </div>
  );
}
