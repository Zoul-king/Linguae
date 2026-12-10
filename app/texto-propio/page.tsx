"use client";

import * as React from "react";
import { FileText } from "lucide-react";

import { ReadingView } from "@/components/reading-view";
import { Button } from "@/components/ui/button";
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
  /** Cuando es true, el texto se muestra solo como lectura. */
  const [reading, setReading] = React.useState(false);
  const [extracting, setExtracting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  /** Cambia cada vez que se abre un texto nuevo: reinicia la lectura por completo. */
  const [readKey, setReadKey] = React.useState(0);
  const fileRef = React.useRef<HTMLInputElement>(null);

  /* Mientras se lee, la página se queda sin encabezado ni pie. */
  React.useEffect(() => {
    document.body.classList.toggle("modo-lectura", reading);
    return () => document.body.classList.remove("modo-lectura");
  }, [reading]);

  async function extractPdf(file: File) {
    setError(null);
    setExtracting(true);
    try {
      const pdfjs = await import("pdfjs-dist");
      // El worker es un archivo estático (public/pdf.worker.min.mjs, copiado
      // al instalar): la extracción ocurre en tu navegador, sin CDN.
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

      const buffer = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;

      const pages: string[] = [];
      for (let pageNum = 1; pageNum <= doc.numPages; pageNum++) {
        const page = await doc.getPage(pageNum);
        const content = await page.getTextContent();
        pages.push(joinPdfItems(content.items as PdfTextItem[]).trim());
      }
      const clean = pages.filter(Boolean).join("\n\n").trim();
      if (!clean) {
        setError("Este PDF no tiene texto seleccionable. Si es un escaneo, no se puede leer aquí.");
        return;
      }
      setText(clean);
      setReadKey((k) => k + 1);
      setReading(true);
    } catch {
      setError("No pudimos leer ese PDF. Revisa que no tenga contraseña.");
    } finally {
      setExtracting(false);
    }
  }

  if (reading) {
    return (
      <ReadingView
        key={readKey}
        title="Tu texto"
        text={text}
        source="Texto propio"
        variant="libro"
        useDictionary
        onBack={() => setReading(false)}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-xs flex-col gap-3 pt-6 sm:max-w-sm md:max-w-md sm:pt-12">
      <h1 className="text-center text-lg font-semibold tracking-tight">Texto propio</h1>

      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Pega aquí tu texto…"
        aria-label="Tu texto en inglés"
        rows={5}
        className="min-h-28 resize-none rounded-md text-sm leading-relaxed"
      />

      {error && <p className="text-xs text-destructive">{error}</p>}

      <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        o
        <span className="h-px flex-1 bg-border" />
      </div>

      <Button
        variant="outline"
        size="sm"
        disabled={extracting}
        onClick={() => fileRef.current?.click()}
        className="h-9 w-full"
      >
        <FileText aria-hidden />
        {extracting ? "Leyendo PDF…" : "Subir PDF"}
      </Button>
      <Button
        size="sm"
        disabled={!text.trim()}
        onClick={() => {
          setReadKey((k) => k + 1);
          setReading(true);
        }}
        className="h-9 w-full"
      >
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
  );
}
