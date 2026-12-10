import readingsData from "@/content/readings.json";
import dictionaryData from "@/content/dictionary.json";

export type Level = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type Category = "gramatica" | "vocabulario";

/** Palabra clave de una lectura del catálogo. */
export interface Keyword {
  /** La palabra tal como aparece en el texto de la lectura. */
  word: string;
  /** Sinónimo más simple que la palabra original. */
  synonym: string;
  /** Definición en inglés sencillo. */
  definition: string;
  /** Oración en español que conserva la palabra en inglés (traducción con hueco). */
  translation: string;
  /** Traducción de la palabra al español. */
  spanish: string;
}

export interface Reading {
  id: string;
  level: Level;
  category: Category;
  topic: string;
  tense: string;
  title: string;
  text: string;
  keywords: Keyword[];
}

/** Entrada del diccionario local (para lecturas y para texto propio). */
export interface DictEntry {
  synonym?: string;
  definition?: string;
  translation?: string;
  spanish: string;
  /** Palabra básica (artículos, pronombres, verbos comunes): se traduce, pero no se resalta en negritas. */
  basica?: boolean;
}

interface ReadingsFile {
  readings: Reading[];
}

export const readings: Reading[] = (
  readingsData as unknown as ReadingsFile
).readings;

/*
 * El archivo del diccionario guarda documentación en claves que empiezan
 * por «$» (p. ej. $comentario). Esas claves no son palabras y se filtran
 * para que nunca aparezcan como resultados de búsqueda.
 */
export const dictionary: Record<string, DictEntry> = Object.fromEntries(
  Object.entries(
    dictionaryData as unknown as Record<string, DictEntry>
  ).filter(([key]) => !key.startsWith("$"))
);

export const LEVELS: Level[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const CATEGORIES: Category[] = ["gramatica", "vocabulario"];

export const CATEGORY_LABELS: Record<Category, string> = {
  gramatica: "Gramática",
  vocabulario: "Vocabulario",
};

/** Temas disponibles para un nivel y categoría. */
export function getTopics(level: Level, category: Category): string[] {
  return [
    ...new Set(
      readings
        .filter((r) => r.level === level && r.category === category)
        .map((r) => r.topic)
    ),
  ];
}

/** Tiempos verbales disponibles para un nivel, categoría y tema. */
export function getTenses(level: Level, category: Category, topic: string): string[] {
  return [
    ...new Set(
      readings
        .filter(
          (r) =>
            r.level === level && r.category === category && r.topic === topic
        )
        .map((r) => r.tense)
    ),
  ];
}

/** Busca la lectura que coincide con la combinación elegida. */
export function findReading(
  level: Level,
  category: Category,
  topic: string,
  tense: string
): Reading | undefined {
  return readings.find(
    (r) =>
      r.level === level &&
      r.category === category &&
      r.topic === topic &&
      r.tense === tense
  );
}
