"use client";

import * as React from "react";
import { ArrowLeft, FileText, Pencil } from "lucide-react";

import { ReadingView } from "@/components/reading-view";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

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
  const [text, setText] = React.useState("");
  /** Cuando es true, el texto se muestra como página de lectura. */
  const [reading, setReading] = React.useState(false);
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
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;

      let extracted = "";
      for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
        const page = await doc.getPage(pageNum);
        const content = await page.getTextContent();
        extracted += joinPdfItems(content.items as PdfTextItem[]) + "\n\n";
      }
      const clean = extracted.trim();
      if (!clean) {
        setError("Este PDF no tiene texto seleccionable. Si es un escaneo, no se puede leer aquí.");
        return;
      }
      setText(clean);
      setReading(true);
    } catch {
      setError("No pudimos leer ese PDF. Revisa que no tenga contraseña.");
    } finally {
      setExtracting(false);
    }
  }

  if (reading) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setReading(false)}>
          <ArrowLeft aria-hidden />
          Editar texto
        </Button>
        <ReadingView
          title="Tu texto"
          text={text}
          source="Texto propio"
          variant="libro"
          useDictionary
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Texto propio</h1>
        <p className="text-sm text-muted-foreground">Pega un texto en inglés o sube un PDF.</p>
      </header>

      <div className="space-y-2">
        <Label htmlFor="texto" className="sr-only">
          Tu texto en inglés
        </Label>
        <Textarea
          id="texto"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Pega aquí tu texto…"
          className="min-h-[52dvh] resize-y rounded-2xl p-4 text-base leading-relaxed sm:min-h-[60dvh] sm:p-6"
        />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button
          variant="outline"
          disabled={extracting}
          onClick={() => fileRef.current?.click()}
          className="w-full sm:w-auto"
        >
          <FileText aria-hidden />
          {extracting ? "Leyendo PDF…" : "Subir PDF"}
        </Button>
        <Button
          disabled={!text.trim()}
          onClick={() => setReading(true)}
          className="w-full sm:w-auto sm:min-w-40"
        >
          <Pencil aria-hidden />
          Leer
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
    </div>
  );
}
