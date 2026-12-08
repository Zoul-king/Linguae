import Dexie, { type Table } from "dexie";

/**
 * Palabra guardada en la lista personal del usuario.
 * La lista vive en el navegador (IndexedDB) y NO se sincroniza con la nube:
 * si el usuario cambia de equipo o borra los datos de navegación, se pierde.
 * La interfaz lo advierte en la página /lista.
 */
export interface SavedWord {
  id?: number;
  /** Palabra en inglés tal como se guardó. */
  word: string;
  synonym?: string;
  definition?: string;
  /** Oración traducida con la palabra en inglés (traducción con hueco). */
  translation?: string;
  /** Traducción de la palabra al español. */
  spanish?: string;
  /** Oración de origen: la frase de la lectura donde apareció la palabra. */
  sentence?: string;
  /** Título de la lectura de origen, o "Texto propio". */
  source: string;
  /** Fecha de guardado en ISO 8601. */
  savedAt: string;
}

class LinguaeDB extends Dexie {
  words!: Table<SavedWord, number>;

  constructor() {
    super("linguae");
    this.version(1).stores({
      // índices: id autogenerado + búsquedas por palabra y por fecha
      words: "++id, word, savedAt",
    });
  }
}

export const db = new LinguaeDB();
