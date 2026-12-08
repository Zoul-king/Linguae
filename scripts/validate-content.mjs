/**
 * Lista de verificación de contenido para Linguae.
 *
 * Verifica que, para cada lectura del catálogo:
 *  1. Cada palabra clave aparezca en el texto (con límite de palabra).
 *  2. La traducción con hueco contenga la palabra en inglés.
 *  3. El sinónimo no sea igual a la palabra (debe ser más simple).
 *  4. No falte ningún campo (sinónimo, definición, traducción, español).
 *  5. No haya identificadores ni combinaciones nivel/categoría duplicadas.
 *  6. Cada palabra clave del catálogo exista en el diccionario local.
 *
 * Uso: npm run validate
 */

import { readFileSync } from "node:fs";

const readingsFile = JSON.parse(
  readFileSync(new URL("../content/readings.json", import.meta.url), "utf8")
);
const dictionaryFile = JSON.parse(
  readFileSync(new URL("../content/dictionary.json", import.meta.url), "utf8")
);

const readings = readingsFile.readings;
const errors = [];

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const seenIds = new Set();
const seenCombos = new Set();

for (const reading of readings) {
  const tag = `[${reading.id}]`;

  if (seenIds.has(reading.id)) {
    errors.push(`${tag} id duplicado`);
  }
  seenIds.add(reading.id);

  const combo = `${reading.level}/${reading.category}/${reading.topic}/${reading.tense}`;
  if (seenCombos.has(combo)) {
    errors.push(`${tag} combinación duplicada: ${combo}`);
  }
  seenCombos.add(combo);

  if (!reading.title || !reading.text) {
    errors.push(`${tag} falta título o texto`);
    continue;
  }

  const words = new Set(
    reading.text
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
  );

  if (!reading.keywords || reading.keywords.length === 0) {
    errors.push(`${tag} la lectura no tiene palabras clave`);
    continue;
  }

  for (const k of reading.keywords) {
    const ktag = `${tag} «${k.word}»`;

    if (!k.word || !k.synonym || !k.definition || !k.translation || !k.spanish) {
      errors.push(`${ktag} campo faltante (word, synonym, definition, translation, spanish)`);
      continue;
    }

    // 1. la palabra aparece en el texto
    if (!new RegExp(`\\b${escapeRegExp(k.word.toLowerCase())}\\b`).test(reading.text.toLowerCase())) {
      errors.push(`${ktag} no aparece en el texto de la lectura`);
    }

    // 2. la traducción con hueco contiene la palabra en inglés
    if (!k.translation.toLowerCase().includes(k.word.toLowerCase())) {
      errors.push(`${ktag} la traducción no contiene la palabra en inglés`);
    }

    // 3. el sinónimo debe ser distinto de la palabra
    if (k.synonym.toLowerCase() === k.word.toLowerCase()) {
      errors.push(`${ktag} el sinónimo es igual a la palabra; debe ser más simple`);
    }

    // 6. la palabra existe en el diccionario local
    const dictEntry = dictionaryFile[k.word.toLowerCase()];
    if (!dictEntry) {
      errors.push(`${ktag} no está en content/dictionary.json`);
    } else {
      // la oración con la palabra debe aparecer en el texto de la lectura
      if (!words.has(k.word.toLowerCase())) {
        // ya se reportó arriba; aquí solo verificamos presencia de diccionario
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`✗ Se encontraron ${errors.length} problema(s):\n`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

const totalKeywords = readings.reduce((acc, r) => acc + r.keywords.length, 0);
console.log(
  `✓ Contenido validado: ${readings.length} lecturas, ${totalKeywords} palabras clave, ${Object.keys(dictionaryFile).length - 1} entradas en el diccionario local.`
);
