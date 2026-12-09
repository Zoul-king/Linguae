"use client";

import * as React from "react";
import { AlertTriangle, FileText } from "lucide-react";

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
                className="h-px w-6 bg-border"
                aria-hidden
              />
            )}
            <li
              className={cn(
                "flex items-center gap-1.5 font-medium",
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
                  "flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold",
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
      <section className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">Texto propio</h1>
        <p className="text-muted-foreground">
          Lee cualquier texto en inglés: escríbelo, pégalo o súbelo en PDF. El
          texto se procesa en tu navegador y no se envía a ningún servidor.
        </p>
      </section>

      <StepIndicator current={step} />

      <Card className="border-[hsl(var(--oro))]/60 bg-[hsl(var(--oro))]/10">
        <CardContent className="flex gap-3 pt-6 text-sm">
          <AlertTriangle
            className="h-5 w-5 shrink-0 text-[hsl(var(--oro))]"
            aria-hidden
          />
          <p>
            Ten en cuenta: el texto propio no se ajusta a tu nivel, así que puede
            ser difícil si estás en niveles bajos. Tampoco incluye traducción con
            hueco: esa traducción se escribe a mano para cada lectura del
            catálogo, y no se puede generar automáticamente sin inteligencia
            artificial. Al tocar una palabra verás su sinónimo y definición solo
            si ya existen en el catálogo local.
          </p>
        </CardContent>
      </Card>

      {step === "entrada" && (
        <Card>
          <CardHeader>
            <CardTitle>Escribe, pega o sube tu texto</CardTitle>
            <CardDescription>
              En inglés. Máximo unas cuantas páginas para que la lectura en voz
              alta funcione bien.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="texto">Tu texto en inglés</Label>
              <Textarea
                id="texto"
                rows={8}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Pega aquí tu texto en inglés…"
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
        <Card>
          <CardHeader>
            <CardTitle>Vista previa</CardTitle>
            <CardDescription>
              Revisa el texto antes de leerlo. Toca cualquier palabra para ver si
              está en el catálogo local.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="max-h-96 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/30 p-4 font-serif text-sm leading-relaxed">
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
          description="Palabras del catálogo: resaltadas. Toca cualquier palabra para consultarla."
          text={text}
          source="Texto propio"
          useDictionary
        />
      )}
    </div>
  );
}
