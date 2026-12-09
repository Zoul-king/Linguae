/**
 * Catálogo completo de temas de gramática y vocabulario.
 *
 * La lista de gramática sigue la clasificación habitual de los temarios
 * CEFR A1–C2 (tiempos verbales, modales, condicionales, voz pasiva,
 * estilo indirecto, gerundio e infinitivo, phrasal verbs, etc.) y la de
 * vocabulario agrupa los temas léxicos más usados para aprender inglés.
 *
 * Las etiquetas en español también coinciden con las categorías del
 * catálogo local de lecturas (lib/content.ts) cuando aplica, para poder
 * empatar una lectura existente con la combinación elegida.
 */

export interface TopicItem {
  /** Etiqueta visible en español. */
  label: string;
  /** Pista breve en inglés, para reconocer el punto de un vistazo. */
  hint: string;
}

export interface TopicGroup {
  /** Identificador del grupo. */
  id: string;
  /** Nombre visible del grupo. */
  label: string;
  /**
   * Título de sección opcional que agrupa varios grupos consecutivos
   * (p. ej. «Tiempos verbales» agrupa Presente, Pasado y Futuro).
   */
  section?: string;
  items: TopicItem[];
}

/* ------------------------------------------------------------------ */
/* Gramática                                                           */
/* ------------------------------------------------------------------ */

export const GRAMMAR_GROUPS: TopicGroup[] = [
  {
    id: "presente",
    label: "Presente",
    section: "Tiempos verbales",
    items: [
      { label: "Presente simple", hint: "I work / I don't work" },
      { label: "Presente continuo", hint: "I am working" },
      { label: "Presente simple o continuo", hint: "I work / I am working" },
      { label: "Have got", hint: "I've got a car" },
      { label: "Presente perfecto", hint: "I have worked" },
      { label: "Presente perfecto continuo", hint: "I have been working" },
    ],
  },
  {
    id: "pasado",
    label: "Pasado",
    section: "Tiempos verbales",
    items: [
      { label: "Pasado simple", hint: "I worked" },
      { label: "Pasado continuo", hint: "I was working" },
      { label: "Pasado perfecto", hint: "I had worked" },
      { label: "Tiempos narrativos", hint: "used to, would" },
    ],
  },
  {
    id: "futuro",
    label: "Futuro",
    section: "Tiempos verbales",
    items: [
      { label: "Futuro con will", hint: "I will work" },
      { label: "Be going to", hint: "I am going to work" },
      { label: "Will o be going to", hint: "I will help / I am going to help" },
      {
        label: "Presente continuo con valor de futuro",
        hint: "I am meeting her tomorrow",
      },
      {
        label: "Futuro continuo y perfecto",
        hint: "I will be working / will have worked",
      },
    ],
  },
  {
    id: "modales",
    label: "Verbos modales",
    items: [
      { label: "Can, could, be able to", hint: "habilidad" },
      { label: "Must, have to", hint: "obligación" },
      { label: "Should, shouldn't", hint: "consejo" },
      { label: "May, might", hint: "posibilidad" },
      { label: "Modales de deducción", hint: "must be, can't be" },
      { label: "Would you like…? I'd like…", hint: "invitaciones y deseos" },
      { label: "Had better, it's time", hint: "You'd better go" },
    ],
  },
  {
    id: "condicionales",
    label: "Condicionales y deseos",
    items: [
      { label: "Condicional cero", hint: "If you heat water, it boils" },
      { label: "Primer condicional", hint: "If it rains, I will stay" },
      { label: "Segundo condicional", hint: "If I were you…" },
      { label: "Tercer condicional", hint: "If I had known…" },
      { label: "Condicionales mixtos", hint: "If I had studied, I would be…" },
      { label: "Condicionales", hint: "would + infinitivo" },
      { label: "Condicional perfecto", hint: "would have + participio" },
      { label: "Alternativas a if", hint: "unless, as long as, even if" },
      { label: "Wishes y regrets", hint: "I wish / If only" },
    ],
  },
  {
    id: "pasiva",
    label: "Voz pasiva y causativo",
    items: [
      { label: "Voz pasiva", hint: "The cake was made…" },
      { label: "Pasiva con verbos de reporte", hint: "It is said that…" },
      { label: "Have something done", hint: "I had my car fixed" },
    ],
  },
  {
    id: "estilo-indirecto",
    label: "Estilo indirecto",
    items: [
      { label: "Estilo indirecto", hint: "She said (that)…" },
      { label: "Verbos de reporte", hint: "admit doing, refuse to do" },
    ],
  },
  {
    id: "patrones",
    label: "Verbos y sus patrones",
    items: [
      {
        label: "Gerundio vs infinitivo",
        hint: "I enjoy doing / I want to do",
      },
      { label: "Verbo + objeto + infinitivo", hint: "I want you to go" },
      { label: "Would rather, would prefer", hint: "preferencias" },
      { label: "El verbo get", hint: "get up, get used to, get lost" },
      { label: "Do o make", hint: "do homework / make plans" },
      { label: "Verbos de los sentidos", hint: "look, sound, feel" },
    ],
  },
  {
    id: "phrasal",
    label: "Phrasal verbs y verbos compuestos",
    items: [
      {
        label: "Phrasal verbs",
        hint: "give up, look after, run out of",
      },
      {
        label: "Phrasal verbs separables e inseparables",
        hint: "turn it off / look after it",
      },
    ],
  },
  {
    id: "determinantes",
    label: "Artículos, sustantivos y determinantes",
    items: [
      { label: "Artículos", hint: "a / an / the" },
      { label: "Contables e incontables", hint: "money, information" },
      { label: "Cuantificadores", hint: "much, many, few, little" },
      { label: "Some, any, no", hint: "somebody, anywhere…" },
      { label: "Demostrativos y pronombres", hint: "this/that, me/mine" },
      { label: "Posesivos y reflexivos", hint: "my own, myself" },
      { label: "There is / there are", hint: "existencia" },
      { label: "Both, either, neither", hint: "opciones" },
    ],
  },
  {
    id: "relativas",
    label: "Oraciones de relativo",
    items: [
      { label: "Relativas especificativas", hint: "who, which, that, where" },
      { label: "Relativas explicativas", hint: "My brother, who lives…" },
      { label: "Whatever, wherever, whenever", hint: "-quiera" },
    ],
  },
  {
    id: "adjetivos",
    label: "Adjetivos y adverbios",
    items: [
      { label: "Comparativos y superlativos", hint: "older than, the most…" },
      { label: "Adjetivos -ed / -ing", hint: "bored / boring" },
      { label: "So y such", hint: "so tired, such a mess" },
      { label: "Orden de los adjetivos", hint: "a nice big old house" },
      { label: "Adverbios de frecuencia y modo", hint: "usually, slowly" },
      { label: "Already, still, yet", hint: "diferencias" },
      { label: "Too y enough", hint: "too hot / warm enough" },
      { label: "Cuanto más… cuanto más…", hint: "the… the…" },
    ],
  },
  {
    id: "conectores",
    label: "Conectores y subordinación",
    items: [
      { label: "Conectores", hint: "however, although, because" },
      { label: "Propósito y razón", hint: "in order to, so that" },
      { label: "Cláusulas de participio", hint: "Walking home, I saw…" },
    ],
  },
  {
    id: "preposiciones",
    label: "Preposiciones",
    items: [
      { label: "Preposiciones de tiempo", hint: "at, in, on" },
      { label: "Preposiciones de lugar", hint: "in, on, at, between" },
      { label: "Preposiciones de movimiento", hint: "along, across, into" },
      { label: "Verbo + preposición", hint: "depend on, wait for" },
      { label: "Adjetivo + preposición", hint: "good at, afraid of" },
    ],
  },
  {
    id: "preguntas",
    label: "Preguntas y auxiliares",
    items: [
      { label: "Preguntas y palabras interrogativas", hint: "what, where, how" },
      { label: "Preguntas indirectas", hint: "Could you tell me…?" },
      { label: "Question tags", hint: "…, isn't it?" },
      { label: "So do I, neither do I", hint: "acuerdo" },
    ],
  },
  {
    id: "enfasis",
    label: "Énfasis y estilo avanzado",
    items: [
      { label: "Inversión", hint: "Never have I seen…" },
      { label: "Oraciones hendidas", hint: "It was John who…" },
      { label: "Subjuntivo", hint: "I suggest he go" },
      { label: "Registro formal e informal", hint: "solicito / gotta" },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Vocabulario                                                         */
/* ------------------------------------------------------------------ */

export const VOCAB_GROUPS: TopicGroup[] = [
  {
    id: "personas",
    label: "Personas y relaciones",
    items: [
      { label: "Familia", hint: "family, relatives" },
      { label: "Amistades y relaciones", hint: "friends, dating" },
      { label: "Describir personas", hint: "appearance, personality" },
      { label: "Emociones y carácter", hint: "feelings, moods" },
    ],
  },
  {
    id: "vida-diaria",
    label: "Vida diaria y hogar",
    items: [
      { label: "Vida diaria", hint: "daily routines" },
      { label: "Hogar y muebles", hint: "house, furniture" },
      { label: "Quehaceres domésticos", hint: "chores, cleaning" },
    ],
  },
  {
    id: "comida",
    label: "Comida y bebida",
    items: [
      { label: "Comida", hint: "food, groceries" },
      { label: "Cocina y recetas", hint: "cooking, ingredients" },
      { label: "Restaurantes", hint: "ordering, menu" },
    ],
  },
  {
    id: "viajes",
    label: "Viajes y lugares",
    items: [
      { label: "Viajes", hint: "travel, trips" },
      { label: "Vacaciones y playa", hint: "holidays, beach" },
      { label: "Hoteles", hint: "check-in, rooms" },
      { label: "Direcciones", hint: "giving directions" },
      { label: "Países y nacionalidades", hint: "countries, languages" },
    ],
  },
  {
    id: "trabajo",
    label: "Trabajo y estudios",
    items: [
      { label: "Trabajo", hint: "jobs, office" },
      { label: "Negocios y reuniones", hint: "business, deals" },
      { label: "Educación y estudios", hint: "school, subjects" },
      { label: "Exámenes y títulos", hint: "exams, degrees" },
    ],
  },
  {
    id: "tecnologia",
    label: "Tecnología y medios",
    items: [
      { label: "Tecnología", hint: "devices, apps" },
      { label: "Internet y redes", hint: "online, social media" },
      { label: "Medios de comunicación", hint: "news, press" },
      { label: "Cine y series", hint: "movies, shows" },
    ],
  },
  {
    id: "salud",
    label: "Salud y cuerpo",
    items: [
      { label: "Salud y bienestar", hint: "health, habits" },
      { label: "Cuerpo humano", hint: "body parts" },
      { label: "Enfermedades y medicina", hint: "illness, treatment" },
    ],
  },
  {
    id: "compras",
    label: "Compras y dinero",
    items: [
      { label: "Compras", hint: "shopping, prices" },
      { label: "Ropa y moda", hint: "clothes, styles" },
      { label: "Dinero y banca", hint: "money, banking" },
      { label: "Regalos", hint: "presents, occasions" },
    ],
  },
  {
    id: "naturaleza",
    label: "Naturaleza y clima",
    items: [
      { label: "Naturaleza", hint: "nature, landscapes" },
      { label: "Clima y estaciones", hint: "weather, seasons" },
      { label: "Animales", hint: "animals, wildlife" },
      { label: "Medio ambiente", hint: "environment, recycling" },
    ],
  },
  {
    id: "tiempo-libre",
    label: "Tiempo libre y cultura",
    items: [
      { label: "Deportes", hint: "sports, exercise" },
      { label: "Música", hint: "music, instruments" },
      { label: "Juegos y hobbies", hint: "games, pastimes" },
      { label: "Arte y museos", hint: "art, exhibitions" },
      { label: "Libros y lectura", hint: "books, genres" },
      { label: "Cultura", hint: "traditions, customs" },
    ],
  },
  {
    id: "ciudad",
    label: "Ciudad y transporte",
    items: [
      { label: "Ciudad y transporte", hint: "city, getting around" },
      { label: "Transporte público", hint: "bus, subway, train" },
      { label: "El aeropuerto", hint: "airport, flights" },
    ],
  },
];

/** Tipos de vocabulario que puede pedir el usuario (paso extra). */
export const VOCAB_KINDS = [
  {
    id: "frecuentes",
    label: "Palabras frecuentes del tema",
    hint: "las más usadas al hablar del tema",
  },
  {
    id: "colocaciones",
    label: "Colocaciones",
    hint: "combinaciones naturales, como make a decision",
  },
  {
    id: "phrasal",
    label: "Phrasal verbs del tema",
    hint: "verbos compuestos, como set off",
  },
  {
    id: "idioms",
    label: "Expresiones e idioms",
    hint: "frases hechas, como piece of cake",
  },
  {
    id: "falsos-amigos",
    label: "Falsos amigos",
    hint: "actual, embarrassed, succeed…",
  },
  {
    id: "formacion",
    label: "Prefijos y sufijos",
    hint: "un-, -ful, -tion…",
  },
] as const;

/** Extensión del texto solicitado a la IA. */
export const LENGTHS = [
  { id: "corto", label: "Corto", words: "100 a 130 palabras" },
  { id: "medio", label: "Medio", words: "150 a 200 palabras" },
  { id: "largo", label: "Largo", words: "250 a 350 palabras" },
] as const;

/** Formato del texto solicitado a la IA. */
export const FORMATS = [
  { id: "historia", label: "Historia" },
  { id: "articulo", label: "Artículo informativo" },
  { id: "dialogo", label: "Diálogo" },
  { id: "correo", label: "Correo o carta" },
] as const;

export type LengthId = (typeof LENGTHS)[number]["id"];
export type FormatId = (typeof FORMATS)[number]["id"];

/** Lista plana de todas las etiquetas de gramática, para búsquedas. */
export const ALL_GRAMMAR_LABELS: string[] = GRAMMAR_GROUPS.flatMap((g) =>
  g.items.map((i) => i.label)
);

/** Lista plana de todas las etiquetas de vocabulario, para búsquedas. */
export const ALL_VOCAB_LABELS: string[] = VOCAB_GROUPS.flatMap((g) =>
  g.items.map((i) => i.label)
);
