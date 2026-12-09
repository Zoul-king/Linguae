// Copia el worker de pdf.js a public/ para servirlo como archivo estático.
// Así la extracción de PDF no depende de un CDN ni del empaquetador.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs");
const dest = join(root, "public/pdf.worker.min.mjs");

mkdirSync(join(root, "public"), { recursive: true });
copyFileSync(src, dest);
console.log("worker de pdf.js copiado a public/");
