/**
 * Análisis de texto propio: detección de gramática y temas de vocabulario.
 *
 * Todo corre en el navegador del usuario, sin llamadas a ningún servicio.
 * La detección es heurística (patrones y léxicos): es útil para dar un mapa
 * de qué contiene un texto, no un veredicto gramatical exhaustivo.
 *
 * Las etiquetas detectadas coinciden con las del catálogo (lib/topics.ts),
 * así que lo que se detecta aquí se puede practicar directamente en
 * «Lecturas».
 */

import { GRAMMAR_GROUPS, VOCAB_GROUPS } from "@/lib/topics";
import type { Level } from "@/lib/content";

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

/** Coincidencias de uno o varios patrones sobre el texto, con ejemplos. */
interface RuleMatch {
  count: number;
  /** Fragmentos de ejemplo, para mostrar de dónde sale el hallazgo. */
  examples: string[];
}

type Rule = { patterns: RegExp[] };

/** Escapa una lista de palabras para usarla dentro de una expresión. */
function wordsToPattern(words: string[]): RegExp[] {
  // Las frases multi-palabra (p. ej. «wake up») se agrupan primero para que
  // el alternado las respete; los límites \b funcionan igual con espacios.
  const escaped = words
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .sort((a, b) => b.length - a.length);
  return [new RegExp(`\\b(${escaped.join("|")})\\b`, "gi")];
}

function matchRule(text: string, rule: Rule, maxExamples = 3): RuleMatch {
  let count = 0;
  const examples: string[] = [];
  for (const re of rule.patterns) {
    const regex = new RegExp(re.source, re.flags);
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text))) {
      count += 1;
      const fragment = m[0].trim();
      if (fragment && !examples.includes(fragment) && examples.length < maxExamples) {
        examples.push(fragment);
      }
      // Evitar bucles infinitos con patrones de ancho cero.
      if (m.index === regex.lastIndex) regex.lastIndex += 1;
    }
  }
  return { count, examples };
}

/* ------------------------------------------------------------------ */
/* Reglas de gramática (etiquetas = catálogo de lib/topics.ts)          */
/* ------------------------------------------------------------------ */

/** Participios irregulares frecuentes, para perfecto y pasiva. */
const PARTICIPLES = [
  "been", "done", "gone", "seen", "eaten", "written", "taken", "given",
  "known", "made", "said", "told", "thought", "bought", "brought", "taught",
  "caught", "left", "kept", "slept", "felt", "met", "paid", "built", "sent",
  "spent", "lent", "lost", "sold", "found", "heard", "held", "chosen",
  "broken", "driven", "fallen", "forgotten", "grown", "hidden", "proven",
  "risen", "shown", "shaken", "sung", "spoken", "stood", "stolen", "thrown",
  "understood", "woken", "worn", "won", "begun", "become", "cut", "hit",
  "put", "read", "set", "let",
].join("|");

/** Pasados irregulares frecuentes, para el pasado simple. */
const PAST_IRREGULAR = [
  "was", "were", "went", "had", "did", "said", "saw", "came", "took", "got",
  "made", "found", "left", "thought", "told", "brought", "bought", "taught",
  "caught", "sought", "fought", "kept", "slept", "felt", "met", "paid",
  "built", "sent", "spent", "sold", "held", "heard", "won", "lost", "ran",
  "sat", "stood", "began", "became", "broke", "chose", "drove", "ate",
  "fell", "forgot", "gave", "grew", "hid", "knew", "rose", "shook", "sang",
  "spoke", "stole", "swam", "threw", "understood", "woke", "wore", "wrote",
  "read", "put", "cut", "hit", "let", "set",
].join("|");

/** Phrasal verbs frecuentes. */
const PHRASAL = [
  "give up", "look after", "run out of", "turn on", "turn off", "pick up",
  "get up", "wake up", "grow up", "find out", "figure out", "come back",
  "go back", "call back", "put on", "take off", "put off", "bring up",
  "look for", "look forward to", "look up", "take care of", "get along",
  "get over", "run away", "show up", "set off", "check in", "check out",
  "come up with", "deal with", "hang out", "hold on", "let down",
  "look around", "make up", "pass away", "run into", "set up", "sort out",
  "take over", "throw away", "try on", "turn around", "work out",
  "break down", "bring back", "calm down", "carry on", "come on",
  "come out", "count on", "cut down on", "drop off", "end up", "fill in",
  "get back", "get through", "give back", "go on", "go out", "go over",
  "hand in", "keep on", "look out", "move on", "pay back", "point out",
  "put away", "put down", "put up with", "sit down", "stand up",
  "take away", "take out", "talk over", "think over", "try out",
  "turn down", "turn up", "use up", "write down", "hurry up", "stay up",
].join("|");

/** Adjetivos acabados en -ed que NO son participios de pasiva. */
const ED_ADJECTIVES = [
  "tired", "bored", "excited", "interested", "surprised", "worried",
  "annoyed", "embarrassed", "frightened", "relaxed", "shocked",
  "confused", "amazed", "delighted", "exhausted", "frustrated",
  "married", "scared", "crowded", "located", "dedicated", "used",
  "pleased", "impressed", "qualified", "aged", "advanced", "dried",
].map((w) => `${w}\\b`).join("|");

/**
 * Reglas por etiqueta de gramática. Solo se listan los puntos que se
 * pueden detectar de forma razonable con patrones; los que dependen de
 * una elección del usuario («Presente simple o continuo») no aplican.
 */
const GRAMMAR_RULES: Record<string, Rule> = {
  /* --- Tiempos verbales --- */
  "Presente simple": {
    patterns: [
      /\b(he|she|it)\s+(?!is\b|was\b|has\b)[a-z]+(s|es)\b/gi,
      /\b(don't|doesn't|do not|does not)\b/gi,
    ],
  },
  "Presente continuo": {
    patterns: [/\b(am|is|are)\s+(not\s+)?[a-z]+ing\b/gi],
  },
  "Have got": {
    patterns: [/\b(have|has)\s+got\b/gi],
  },
  "Presente perfecto": {
    patterns: [
      new RegExp(
        `\\b(have|has)\\s+(not\\s+|never\\s+|just\\s+|already\\s+|yet\\s+)?(${PARTICIPLES}|[a-z]+ed|[a-z]+en)\\b`,
        "gi"
      ),
    ],
  },
  "Presente perfecto continuo": {
    patterns: [/\b(have|has)\s+been\s+[a-z]+ing\b/gi],
  },
  "Pasado simple": {
    patterns: [
      new RegExp(`\\b(didn't|did not|did)\\b`, "gi"),
      new RegExp(`\\b(i|you|he|she|it|we|they|there)\\s+(${PAST_IRREGULAR})\\b`, "gi"),
      /\b(i|you|he|she|it|we|they|there)\s+[a-z]+ed\b/gi,
    ],
  },
  "Pasado continuo": {
    patterns: [/\b(was|were)\s+(not\s+)?[a-z]+ing\b/gi],
  },
  "Pasado perfecto": {
    patterns: [
      new RegExp(
        `\\bhad\\s+(not\\s+|never\\s+|just\\s+|already\\s+)?(${PARTICIPLES}|[a-z]+ed)\\b`,
        "gi"
      ),
    ],
  },
  "Tiempos narrativos": {
    patterns: [/\bused to\b/gi, /\bwould\s+(always|often|never)\b/gi],
  },
  "Futuro con will": {
    patterns: [/\b(will|won't|will not|shall)\b/gi],
  },
  "Be going to": {
    patterns: [/\bgoing to\b/gi],
  },
  "Presente continuo con valor de futuro": {
    patterns: [
      /\b(am|is|are)\s+[a-z]+ing\b[^.!?]*\b(tomorrow|tonight|next week|next month|next year|this weekend)\b/gi,
      /\b(tomorrow|tonight|next week|next month|next year|this weekend)\b[^.!?]*\b(am|is|are)\s+[a-z]+ing\b/gi,
    ],
  },
  "Futuro continuo y perfecto": {
    patterns: [
      /\bwill\s+be\s+[a-z]+ing\b/gi,
      new RegExp(`\\bwill\\s+have\\s+(${PARTICIPLES}|[a-z]+ed)\\b`, "gi"),
    ],
  },

  /* --- Modales --- */
  "Can, could, be able to": {
    patterns: [/\b(can|can't|cannot|could|couldn't|be able to|able to)\b/gi],
  },
  "Must, have to": {
    patterns: [/\b(must|mustn't|have to|has to|had to)\b/gi],
  },
  "Should, shouldn't": {
    patterns: [/\bshould(n't)?\b/gi],
  },
  "May, might": {
    patterns: [/\b(may|might)\b/gi],
  },
  "Modales de deducción": {
    patterns: [
      /\b(must|can't|cannot|could|may|might)\s+be\b/gi,
      /\bmust\s+have\s+been\b/gi,
    ],
  },
  "Would you like…? I'd like…": {
    patterns: [
      /\bwould you like\b/gi,
      /\bi'd like\b/gi,
      /\bwould like\b/gi,
    ],
  },
  "Had better, it's time": {
    patterns: [/\b(had better|'d better|it's time|it is time)\b/gi],
  },

  /* --- Condicionales y deseos --- */
  "Condicional cero": {
    patterns: [
      /\bif\s+[^.!?]{0,60}\b(is|are|am)\b[^.!?]{0,60}\b(is|are|am)\b/gi,
      /\bif\s+[^.!?]{0,60}\b(he|she|it)\s+[a-z]+s\b[^.!?]{0,60}\b(he|she|it|\w+)\s+[a-z]+s\b/gi,
    ],
  },
  "Primer condicional": {
    patterns: [
      /\bif\b[^.!?]{0,80}\b(will|won't|can|may|might|'ll)\b/gi,
    ],
  },
  "Segundo condicional": {
    patterns: [
      /\bif\s+(i|he|she|it|we|they|you)\s+(was|were|had|knew|lived|did|could|felt|looked|won|had)\b/gi,
      /\bwere\b[^.!?]{0,80}\bwould\b/gi,
    ],
  },
  "Tercer condicional": {
    patterns: [
      new RegExp(
        `\\bif\\b[^.!?]{0,100}\\bhad\\s+(${PARTICIPLES}|[a-z]+ed)\\b[^.!?]{0,100}\\bwould\\s+have\\b`,
        "gi"
      ),
    ],
  },
  "Condicionales mixtos": {
    patterns: [
      new RegExp(
        `\\bhad\\s+(${PARTICIPLES}|[a-z]+ed)\\b[^.!?]{0,100}\\bwould\\s+(be|feel|do|have)\\b`,
        "gi"
      ),
    ],
  },
  "Condicionales": {
    patterns: [/\bwould\b/gi],
  },
  "Condicional perfecto": {
    patterns: [/\bwould\s+have\s+(been|[a-z]+ed)\b/gi],
  },
  "Alternativas a if": {
    patterns: [
      /\b(unless|as long as|even if|provided that|on condition that|in case)\b/gi,
    ],
  },
  "Wishes y regrets": {
    patterns: [/\b(i wish|we wish|he wishes|she wishes|if only)\b/gi],
  },

  /* --- Voz pasiva y causativo --- */
  "Voz pasiva": {
    patterns: [
      new RegExp(
        `\\b(am|is|are|was|were|be|been|being)\\s+(not\\s+)?(?!${ED_ADJECTIVES})(${PARTICIPLES}|[a-z]+ed)\\b`,
        "gi"
      ),
    ],
  },
  "Pasiva con verbos de reporte": {
    patterns: [
      /\bit\s+is\s+(said|believed|known|thought|reported|expected|considered)\b/gi,
      /\b(is|are|was|were)\s+(said|believed|thought|reported)\s+to\b/gi,
    ],
  },
  "Have something done": {
    patterns: [
      /\b(had|have|has|get|got)\s+(my|your|his|her|its|our|their)\s+\w+\s+\w+(ed|en)\b/gi,
    ],
  },

  /* --- Estilo indirecto --- */
  "Estilo indirecto": {
    patterns: [
      /\b(said|told)\s+(that|me|him|her|us|them)\b/gi,
      /\bsaid that\b/gi,
      /\b(asked|wanted to know|wondered)\s+(if|whether|what|where|when|why|how|who)\b/gi,
    ],
  },
  "Verbos de reporte": {
    patterns: [
      /\b(admitted|denied|refused|offered|promised|suggested|agreed|apologized|apologised|complained|warned|advised|reminded|explained)\b/gi,
    ],
  },

  /* --- Verbos y sus patrones --- */
  "Gerundio vs infinitivo": {
    patterns: [
      /\b(enjoy|finish|mind|suggest|avoid|consider|practise|practice|keep|imagine|miss|risk|quit)\s+[a-z]+ing\b/gi,
      /\b(want|decide|hope|plan|learn|agree|offer|promise|refuse|manage|need|afford|seem|tend|would like)\s+to\s+[a-z]+\b/gi,
    ],
  },
  "Verbo + objeto + infinitivo": {
    patterns: [
      /\b(want|ask|tell|expect|invite|allow|encourage|remind|advise|teach|order|persuade|warn)\s+(me|you|him|her|us|them)\s+to\s+[a-z]+\b/gi,
    ],
  },
  "Would rather, would prefer": {
    patterns: [/\b(would rather|would prefer|prefer)\b/gi],
  },
  "El verbo get": {
    patterns: [/\bget(s|ting)?\b/gi],
  },
  "Do o make": {
    patterns: [
      /\b(do|doing|did)\s+(my|your|his|her|our|their|the|some)\s+(homework|housework|dishes|business|shopping|cleaning|cooking)\b/gi,
      /\b(do|doing|did)\s+(a favor|exercise|research|damage|harm)\b/gi,
      /\b(make|making|made)\s+(my|your|his|her|our|their|the|a|some)\s?(plans|decision|decisions|mistake|mistakes|money|friends|progress|dinner|noise|effort|sense|difference|bed|coffee)\b/gi,
      /\b(make|making|made)\s+(a decision|a mistake|a plan|progress|sense|friends|money)\b/gi,
    ],
  },
  "Verbos de los sentidos": {
    patterns: [
      /\b(look|looked|looks|sound|sounded|sounds|feel|felt|feels|taste|tasted|tastes|smell|smelled|smells)\s+like\b/gi,
    ],
  },

  /* --- Phrasal verbs --- */
  "Phrasal verbs": { patterns: wordsToPattern(PHRASAL.split("|")) },
  "Phrasal verbs separables e inseparables": {
    patterns: [
      /\b(turn|pick|put|take|give|bring|call|switch|throw|write)\s+(it|them|him|her|me|you|us)\s+(on|off|up|down|away|back|in|out|over)\b/gi,
      /\b(look after|run out of|look forward to|put up with|come up with|get along with|take care of)\s+(it|them|him|her|me|you|us)\b/gi,
    ],
  },

  /* --- Artículos, sustantivos y determinantes --- */
  "Artículos": {
    patterns: [/\b(a|an|the)\b/gi],
  },
  "Contables e incontables": {
    patterns: [
      /\b(a few|few|a little|little)\b/gi,
      /\bhow (much|many)\b/gi,
    ],
  },
  "Cuantificadores": {
    patterns: [
      /\b(much|many|few|little|plenty of|a lot of|lots of|a bit of|a great deal of|enough|most|some|any)\b/gi,
    ],
  },
  "Some, any, no": {
    patterns: [
      /\b(some|any|no)(body|thing|where|one)\b/gi,
      /\b(some|any)\b/gi,
    ],
  },
  "Demostrativos y pronombres": {
    patterns: [
      /\b(this|that|these|those)\b/gi,
      /\b(mine|yours|hers|ours|theirs)\b/gi,
    ],
  },
  "Posesivos y reflexivos": {
    patterns: [
      /\b(my|your|his|her|its|our|their)\s+own\b/gi,
      /\b(myself|yourself|himself|herself|itself|ourselves|themselves)\b/gi,
    ],
  },
  "There is / there are": {
    patterns: [
      /\bthere\s+(is|are|was|were|will be|has been|have been)\b/gi,
    ],
  },
  "Both, either, neither": {
    patterns: [/\b(both|either|neither)\b/gi],
  },

  /* --- Relativas --- */
  "Relativas especificativas": {
    patterns: [
      /\b(who|whom|which|whose)\b/gi,
      /\bthat\s+(lives|lived|works|worked|has|had|is|was|are|were|makes|made|took|takes|gave|gives)\b/gi,
    ],
  },
  "Relativas explicativas": {
    patterns: [/,\s*(who|which|where|whose)\b/gi],
  },
  "Whatever, wherever, whenever": {
    patterns: [
      /\b(whatever|wherever|whenever|whoever|whichever)\b/gi,
    ],
  },

  /* --- Adjetivos y adverbios --- */
  "Comparativos y superlativos": {
    patterns: [
      /\b[a-z]+er\s+than\b/gi,
      /\bmore\s+[a-z]+\s+than\b/gi,
      /\bless\s+[a-z]+\s+than\b/gi,
      /\bthe\s+(most|best|worst)\b/gi,
      /\bthe\s+[a-z]+est\b/gi,
    ],
  },
  "Adjetivos -ed / -ing": {
    patterns: wordsToPattern([
      "amazed", "amazing", "bored", "boring", "confused", "confusing",
      "excited", "exciting", "interested", "interesting", "surprised",
      "surprising", "tired", "tiring", "worried", "worrying", "annoyed",
      "annoying", "embarrassed", "embarrassing", "frightened", "frightening",
      "relaxed", "relaxing", "shocked", "shocking", "terrified",
      "terrifying", "exhausted", "exhausting", "fascinated", "fascinating",
      "frustrated", "frustrating",
    ]),
  },
  "So y such": {
    patterns: [
      /\bso\s+[a-z]+(ed|ing)\b/gi,
      /\bso\s+(much|many|little|few)\b/gi,
      /\bsuch\s+(a|an)\b/gi,
    ],
  },
  "Adverbios de frecuencia y modo": {
    patterns: wordsToPattern([
      "always", "usually", "normally", "often", "sometimes",
      "occasionally", "rarely", "seldom", "never", "hardly ever",
      "slowly", "quickly", "carefully", "quietly", "loudly", "easily",
      "happily", "sadly", "badly", "suddenly", "fortunately",
      "unfortunately", "hard", "well", "badly",
    ]),
  },
  "Already, still, yet": {
    patterns: [/\b(already|still|yet)\b/gi],
  },
  "Too y enough": {
    patterns: [
      /\btoo\s+[a-z]+\b/gi,
      /\b[a-z]+\s+enough\b/gi,
      /\benough\s+[a-z]+\b/gi,
    ],
  },
  "Cuanto más… cuanto más…": {
    patterns: [
      /\bthe\s+[a-z]+(er|more|less)\b[^.!?]{0,80}\bthe\s+[a-z]+(er|more|less)\b/gi,
    ],
  },

  /* --- Conectores --- */
  "Conectores": {
    patterns: wordsToPattern([
      "however", "although", "though", "even though", "because", "since",
      "therefore", "moreover", "furthermore", "besides", "in addition",
      "nevertheless", "on the other hand", "whereas", "while", "despite",
      "in spite of",
    ]),
  },
  "Propósito y razón": {
    patterns: wordsToPattern([
      "in order to", "so as to", "so that", "in order that", "because of",
      "due to", "owing to",
    ]),
  },
  "Cláusulas de participio": {
    patterns: [
      /\b[A-Z][a-z]+ing\s+[a-z]+\s*,/g,
      /^\s*Having\s+[a-z]+ed\b/gm,
    ],
  },

  /* --- Preposiciones --- */
  "Preposiciones de tiempo": {
    patterns: [
      /\b(at night|at the weekend|at noon|at midnight|at christmas|at easter|in the morning|in the afternoon|in the evening|in \d{4})\b/gi,
      /\b(on|in)\s+(january|february|march|april|may|june|july|august|september|october|november|december)\b/gi,
      /\bon\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi,
    ],
  },
  "Preposiciones de lugar": {
    patterns: [
      /\b(in front of|next to|between|behind|under|above|below|among|opposite|near|inside|outside|across from)\b/gi,
      /\bat\s+(home|school|work|the station|the airport|university)\b/gi,
    ],
  },
  "Preposiciones de movimiento": {
    patterns: wordsToPattern([
      "into", "onto", "across", "along", "through", "throughout", "towards",
      "toward", "out of", "past",
    ]),
  },
  "Verbo + preposición": {
    patterns: wordsToPattern([
      "depend on", "rely on", "wait for", "listen to", "look at",
      "belong to", "laugh at", "pay for", "ask for", "apologize for",
      "apologise for", "believe in", "take care of", "look for", "think about",
      "dream of", "hear about", "complain about", "talk about", "worry about",
    ]),
  },
  "Adjetivo + preposición": {
    patterns: wordsToPattern([
      "good at", "great at", "bad at", "brilliant at", "terrible at",
      "afraid of", "scared of", "frightened of", "terrified of", "full of",
      "proud of", "typical of", "fond of", "interested in", "involved in",
      "married to", "engaged to", "famous for", "known for", "responsible for",
      "different from", "similar to", "keen on", "worried about",
      "excited about", "angry with", "crowded with",
    ]),
  },

  /* --- Preguntas --- */
  "Preguntas y palabras interrogativas": {
    patterns: [
      /\b(what|where|when|why|how|who|which|whose|whom)\b/gi,
      /\?/g,
    ],
  },
  "Preguntas indirectas": {
    patterns: wordsToPattern([
      "could you tell me", "can you tell me", "do you know", "i wonder",
      "would you mind telling", "do you remember",
    ]),
  },
  "Question tags": {
    patterns: [
      /,\s*(isn't|aren't|wasn't|weren't|don't|doesn't|didn't|haven't|hasn't|won't|can't|couldn't|shouldn't|will you|shall we|do you|did you|are you)\s*\?/gi,
    ],
  },
  "So do I, neither do I": {
    patterns: [
      /\b(so|neither|nor)\s+(do|does|did|am|is|are|was|were|can|will|would|have|has)\s+(i|you|he|she|we|they)\b/gi,
    ],
  },

  /* --- Énfasis y estilo avanzado --- */
  "Inversión": {
    patterns: [
      /\b(never|rarely|seldom|not only|no sooner|hardly|scarcely)\s+(have|has|had|do|does|did|was|were|is|are|can|could|would|will)\s+\w+\b/gi,
    ],
  },
  "Oraciones hendidas": {
    patterns: [
      /\bit\s+(was|is)\s+\w+\s+(who|that|which)\b/gi,
    ],
  },
  "Subjuntivo": {
    patterns: [
      /\b(suggest|recommend|insist|demand|propose|request|advise)\s+that\s+\w+\s+[a-z]+\b/gi,
      /\bif\s+i\s+were\b/gi,
      /\bwish\s+(i|he|she|they|we|you)\s+\w+ed\b/gi,
    ],
  },
  "Registro formal e informal": {
    patterns: [
      /\b(gotta|wanna|gonna|kinda|dunno|ya|gimme|ain't)\b/gi,
      /\b(i would like to|i am writing to|furthermore|therefore)\b/gi,
    ],
  },
};

/* ------------------------------------------------------------------ */
/* Léxico de vocabulario por tema (etiquetas = lib/topics.ts)           */
/* ------------------------------------------------------------------ */

const VOCAB_LEXICON: Record<string, string[]> = {
  /* Personas y relaciones */
  "Familia": [
    "family", "mother", "mom", "mum", "father", "dad", "parents", "brother",
    "sister", "son", "daughter", "grandmother", "grandma", "grandfather",
    "grandpa", "aunt", "uncle", "cousin", "nephew", "niece", "husband",
    "wife", "siblings", "relative", "relatives", "married", "marriage",
    "in-laws",
  ],
  "Amistades y relaciones": [
    "friend", "friends", "friendship", "buddy", "neighbor", "neighbour",
    "colleague", "classmate", "girlfriend", "boyfriend", "partner", "date",
    "dating", "relationship", "best friend", "hang out", "get along",
    "argue", "argument", "fight", "forgive",
  ],
  "Describir personas": [
    "tall", "short", "slim", "overweight", "curly", "wavy", "beard",
    "moustache", "mustache", "blonde", "hair", "appearance", "handsome",
    "pretty", "beautiful", "ugly", "height", "skin", "face", "eyes", "young",
    "old", "middle-aged", "tattoo", "earrings", "look like",
  ],
  "Emociones y carácter": [
    "happy", "sad", "angry", "excited", "bored", "nervous", "worried",
    "scared", "afraid", "tired", "surprised", "proud", "jealous", "shy",
    "confident", "friendly", "funny", "serious", "kind", "lazy",
    "hard-working", "generous", "selfish", "honest", "mood", "feeling",
    "feelings", "emotion", "emotions", "upset", "delighted", "annoyed",
    "frustrated", "calm", "anxious",
  ],

  /* Vida diaria y hogar */
  "Vida diaria": [
    "wake up", "get up", "brush", "shower", "have breakfast", "have lunch",
    "have dinner", "go to bed", "fall asleep", "alarm", "alarm clock",
    "routine", "daily", "everyday", "get dressed", "commute", "errands",
    "free time",
  ],
  "Hogar y muebles": [
    "house", "home", "apartment", "flat", "bedroom", "kitchen", "bathroom",
    "living room", "garden", "yard", "garage", "balcony", "furniture",
    "table", "chair", "sofa", "couch", "bed", "wardrobe", "shelf", "mirror",
    "carpet", "curtain", "sink", "fridge", "oven", "stove", "tidy", "cozy",
  ],
  "Quehaceres domésticos": [
    "chores", "do the dishes", "dishes", "do the laundry", "laundry",
    "vacuum", "sweep", "mop", "dust", "take out the trash", "trash",
    "rubbish", "garbage", "do the ironing", "ironing", "tidy up", "clean up",
    "make the bed", "water the plants",
  ],

  /* Comida y bebida */
  "Comida": [
    "food", "meal", "rice", "bread", "pasta", "meat", "chicken", "beef",
    "pork", "fish", "fruit", "apple", "banana", "orange", "vegetables",
    "salad", "cheese", "eggs", "milk", "juice", "hungry", "thirsty",
    "delicious", "tasty", "snack", "sweets", "chocolate", "cake", "dessert",
  ],
  "Cocina y recetas": [
    "cook", "cooking", "recipe", "ingredient", "ingredients", "boil", "fry",
    "bake", "roast", "grill", "chop", "stir", "mix", "spoon", "fork",
    "knife", "pan", "pot", "plate", "bowl", "teaspoon", "tablespoon",
  ],
  "Restaurantes": [
    "restaurant", "menu", "waiter", "waitress", "order", "bill", "tip",
    "reserve", "reservation", "booking", "starter", "main course",
    "dessert", "waiter", "cafe", "coffee shop", "takeaway", "fast food",
    "snack bar",
  ],

  /* Viajes y lugares */
  "Viajes": [
    "travel", "trip", "journey", "tourist", "tourism", "guide", "backpack",
    "luggage", "suitcase", "passport", "visa", "ticket", "flight", "fly",
    "abroad", "sightseeing", "explore", "adventure", "map", "travel agency",
  ],
  "Vacaciones y playa": [
    "holiday", "holidays", "vacation", "beach", "sea", "ocean", "sand",
    "sunbathe", "sunbathing", "sunglasses", "swimsuit", "towel", "wave",
    "island", "resort", "cruise", "tan", "sunscreen", "sunscreen", "sun",
    "sunshine", "seaside",
  ],
  "Hoteles": [
    "hotel", "reception", "check in", "check out", "guest", "room service",
    "key card", "lobby", "book a room", "double room", "single room",
    "en suite", "breakfast included", "stay", "receptionist",
  ],
  "Direcciones": [
    "turn left", "turn right", "go straight", "straight ahead", "on the left",
    "on the right", "corner", "at the corner", "traffic lights", "cross the street",
    "crossing", "go past", "roundabout", "junction", "avenue", "crossroads",
  ],
  "Países y nacionalidades": [
    "country", "countries", "nationality", "nationalities", "language",
    "spain", "mexico", "united states", "england", "france", "germany",
    "italy", "japan", "china", "canada", "brazil", "argentina", "spanish",
    "english", "french", "german", "italian", "japanese", "chinese",
    "american", "british", "mexican", "canadian", "brazilian",
  ],

  /* Trabajo y estudios */
  "Trabajo": [
    "job", "boss", "employee", "employer", "office", "worker", "salary",
    "wage", "promotion", "career", "interview", "cv", "resume", "hire",
    "hired", "be fired", "resign", "retire", "unemployed", "overtime",
    "deadline", "shift", "part-time", "full-time", "colleague",
  ],
  "Negocios y reuniones": [
    "business", "company", "market", "deal", "profit", "loss", "client",
    "customer", "contract", "invest", "investment", "manager", "manage",
    "meeting", "negotiate", "negotiation", "agreement", "launch", "brand",
    "competitor", "sales", "startup",
  ],
  "Educación y estudios": [
    "school", "student", "teacher", "class", "classroom", "lesson",
    "college", "university", "study", "studies", "learn", "teach", "subject",
    "math", "maths", "mathematics", "science", "history", "geography",
    "notebook", "pencil", "pen", "eraser", "course", "library", "semester",
    "term",
  ],
  "Exámenes y títulos": [
    "exam", "exams", "test", "quiz", "pass", "fail", "marks", "grade",
    "revision", "review", "certificate", "diploma", "degree", "bachelor",
    "master", "phd", "doctorate", "graduate", "graduation", "qualification",
    "coursework",
  ],

  /* Tecnología y medios */
  "Tecnología": [
    "technology", "computer", "laptop", "phone", "mobile", "smartphone",
    "tablet", "device", "app", "screen", "keyboard", "mouse", "battery",
    "charger", "wifi", "software", "hardware", "update", "download",
    "upload", "file", "folder", "printer", "gadget", "digital", "code",
  ],
  "Internet y redes": [
    "internet", "online", "website", "web", "email", "message", "chat",
    "post", "comment", "share", "follow", "follower", "social media",
    "network", "profile", "password", "username", "account", "log in",
    "log out", "browse", "browser", "search engine", "viral", "hashtag",
    "streaming",
  ],
  "Medios de comunicación": [
    "news", "newspaper", "magazine", "journalist", "reporter", "article",
    "headline", "press", "media", "broadcast", "radio", "channel",
    "documentary", "advertisement", "ad",
  ],
  "Cine y series": [
    "movie", "film", "cinema", "series", "show", "episode", "season",
    "actor", "actress", "character", "plot", "scene", "director",
    "premiere", "popcorn", "comedy", "drama", "thriller", "horror movie",
    "watch a movie",
  ],

  /* Salud y cuerpo */
  "Salud y bienestar": [
    "health", "healthy", "exercise", "gym", "workout", "diet", "balanced",
    "vitamin", "habit", "stress", "stressed", "well-being", "wellbeing",
    "meditation", "yoga", "jogging", "fit", "smoking", "give up smoking",
  ],
  "Cuerpo humano": [
    "body", "head", "face", "eye", "eyes", "ear", "ears", "nose", "mouth",
    "tooth", "teeth", "tongue", "neck", "shoulder", "arm", "elbow", "hand",
    "finger", "leg", "knee", "foot", "feet", "toe", "back", "chest",
    "stomach", "heart", "brain", "skin", "bone", "blood",
  ],
  "Enfermedades y medicina": [
    "sick", "ill", "illness", "disease", "pain", "hurt", "ache", "headache",
    "stomachache", "stomach ache", "catch a cold", "flu", "fever", "cough",
    "sneeze", "allergy", "allergic", "injury", "injured", "wound",
    "medicine", "medication", "pill", "ambulance", "emergency",
    "appointment", "prescription", "treatment", "therapy", "surgeon",
    "surgery", "dentist", "pharmacy", "wheelchair", "crutches",
  ],

  /* Compras y dinero */
  "Compras": [
    "shopping", "buy", "sell", "price", "cost", "expensive", "cheap",
    "discount", "sale", "store", "shop assistant", "queue", "pay in cash",
    "cash", "receipt", "refund", "exchange", "size", "fitting room",
    "try on", "mall", "supermarket", "bargain", "on sale",
  ],
  "Ropa y moda": [
    "clothes", "clothing", "shirt", "t-shirt", "trousers", "pants", "jeans",
    "skirt", "dress", "jacket", "coat", "sweater", "jumper", "hoodie",
    "shoes", "trainers", "sneakers", "boots", "socks", "hat", "cap",
    "scarf", "gloves", "belt", "handbag", "wear", "wearing", "outfit",
    "fashion", "trendy", "style", "cotton", "leather", "wool",
  ],
  "Dinero y banca": [
    "money", "cash", "coin", "bank", "bank account", "savings", "save money",
    "spend", "loan", "debt", "interest", "credit card", "debit card",
    "transfer", "withdraw", "atm", "exchange rate", "currency", "euro",
    "dollar", "peso", "income", "budget", "tax",
  ],
  "Regalos": [
    "gift", "present", "birthday", "wrap", "wrapping paper", "surprise",
    "party", "celebrate", "celebration", "invitation", "ribbon", "bouquet",
    "flowers", "souvenir", "anniversary", "greetings card",
  ],

  /* Naturaleza y clima */
  "Naturaleza": [
    "nature", "tree", "trees", "forest", "river", "lake", "mountain",
    "mountains", "hill", "valley", "field", "flower", "leaf", "leaves",
    "grass", "sky", "stars", "moon", "landscape", "waterfall", "desert",
    "jungle", "cave",
  ],
  "Clima y estaciones": [
    "weather", "rain", "rainy", "snow", "snowy", "sunny", "cloudy", "cloud",
    "wind", "windy", "storm", "thunder", "lightning", "fog", "foggy",
    "temperature", "degrees", "forecast", "spring", "summer", "autumn",
    "fall", "winter", "season", "ice", "icy", "hail", "humid", "breeze",
    "heatwave", "freezing",
  ],
  "Animales": [
    "animal", "animals", "dog", "cat", "bird", "horse", "cow", "pig",
    "sheep", "lion", "tiger", "elephant", "monkey", "bear", "fox", "rabbit",
    "mouse", "snake", "insect", "spider", "bee", "butterfly", "whale",
    "dolphin", "shark", "turtle", "penguin", "eagle", "wild", "wildlife",
    "zoo", "pet", "puppy", "kitten",
  ],
  "Medio ambiente": [
    "environment", "pollution", "polluted", "recycle", "recycling", "waste",
    "plastic", "climate change", "global warming", "carbon", "emissions",
    "energy", "renewable", "solar power", "protect", "conservation",
    "endangered", "extinct", "species", "deforestation", "reuse", "reduce",
    "sustainability", "sustainable", "eco-friendly",
  ],

  /* Tiempo libre y cultura */
  "Deportes": [
    "sport", "sports", "football", "soccer", "basketball", "tennis",
    "volleyball", "baseball", "golf", "swimming", "running", "cycling",
    "boxing", "rugby", "match", "game", "team", "player", "coach", "referee",
    "goal", "score", "win", "lose", "champion", "championship", "league",
    "medal", "race", "stadium", "fan", "fitness", "training",
  ],
  "Música": [
    "music", "song", "songs", "singer", "band", "concert", "guitar",
    "piano", "drums", "violin", "flute", "melody", "rhythm", "lyrics",
    "album", "track", "playlist", "pop", "rock", "jazz", "hip hop",
    "orchestra", "choir", "instrument", "listen to music",
  ],
  "Juegos y hobbies": [
    "game", "games", "board game", "chess", "puzzle", "video game", "gamer",
    "hobby", "hobbies", "leisure", "collect", "collection", "painting",
    "drawing", "photography", "knitting", "camping", "picnic", "kite",
    "doll", "toy", "cards", "dice",
  ],
  "Arte y museos": [
    "art", "museum", "gallery", "exhibition", "painter", "sculpture",
    "artist", "masterpiece", "portrait", "sketch", "canvas", "paint",
    "artistic", "statue", "guided tour",
  ],
  "Libros y lectura": [
    "book", "books", "read", "reading", "novel", "story", "stories", "tale",
    "author", "writer", "chapter", "page", "cover", "library", "bookstore",
    "bestseller", "fiction", "poetry", "poem", "poet", "comic", "e-book",
    "narrator",
  ],
  "Cultura": [
    "culture", "cultural", "tradition", "traditions", "custom", "customs",
    "festival", "heritage", "folk", "dance", "dancing", "carnival", "parade",
    "ritual", "belief", "typical", "regional", "identity",
  ],

  /* Ciudad y transporte */
  "Ciudad y transporte": [
    "city", "town", "building", "buildings", "skyscraper", "square", "park",
    "bridge", "traffic", "car", "taxi", "bike", "bicycle", "motorcycle",
    "drive", "driving", "downtown", "neighborhood", "neighbourhood",
    "crosswalk", "sidewalk", "pavement", "crowd", "crowded", "street",
  ],
  "Transporte público": [
    "bus", "train", "tram", "subway", "underground", "metro", "station",
    "platform", "fare", "route", "schedule", "timetable", "delay", "delayed",
    "passenger", "monthly pass", "get on", "get off", "bus stop",
  ],
  "El aeropuerto": [
    "airport", "plane", "airplane", "take off", "landing", "boarding pass",
    "boarding", "gate", "customs", "security", "baggage", "baggage claim",
    "arrival", "departure", "duty free", "terminal", "hand luggage",
    "window seat", "aisle seat", "turbulence", "pilot", "flight attendant",
  ],
};

/* ------------------------------------------------------------------ */
/* Resultados                                                          */
/* ------------------------------------------------------------------ */

export interface GrammarHit {
  /** Etiqueta del punto de gramática (coincide con el catálogo). */
  label: string;
  /** Grupo del catálogo al que pertenece. */
  groupLabel: string;
  /** Sección del catálogo (p. ej. «Tiempos verbales»), si aplica. */
  groupSection?: string;
  /** Número de coincidencias encontradas. */
  count: number;
  /** Fragmentos de ejemplo (hasta 3). */
  examples: string[];
}

export interface VocabHit {
  /** Tema de vocabulario (coincide con el catálogo). */
  label: string;
  /** Grupo del catálogo al que pertenece. */
  groupLabel: string;
  /** Palabras del tema que aparecen en el texto. */
  words: string[];
  /** Número total de apariciones. */
  count: number;
}

export interface TextAnalysis {
  wordCount: number;
  uniqueWordCount: number;
  sentenceCount: number;
  /** Nivel MCER estimado a partir de lo detectado. */
  estimatedLevel: Level | "";
  grammar: GrammarHit[];
  vocab: VocabHit[];
}

/* Puntos que indican nivel avanzado (C1–C2). */
const C1_LABELS = new Set([
  "Inversión",
  "Oraciones hendidas",
  "Tercer condicional",
  "Condicionales mixtos",
  "Subjuntivo",
  "Pasiva con verbos de reporte",
  "Condicional perfecto",
  "Cláusulas de participio",
]);
/* Puntos típicos de B2. */
const B2_LABELS = new Set([
  "Voz pasiva",
  "Estilo indirecto",
  "Segundo condicional",
  "Wishes y regrets",
  "Have something done",
  "Relativas explicativas",
  "Phrasal verbs",
  "Alternativas a if",
  "Propósito y razón",
]);
/* Puntos típicos de B1. */
const B1_LABELS = new Set([
  "Presente perfecto",
  "Presente perfecto continuo",
  "Pasado perfecto",
  "Primer condicional",
  "Verbos de reporte",
  "Gerundio vs infinitivo",
  "Verbo + objeto + infinitivo",
  "Conectores",
]);
/* Puntos típicos de A2. */
const A2_LABELS = new Set([
  "Pasado simple",
  "Pasado continuo",
  "Futuro con will",
  "Be going to",
  "Comparativos y superlativos",
  "Tiempos narrativos",
  "Have got",
]);

export function analyzeText(text: string): TextAnalysis {
  const trimmed = text.trim();

  /* Estadísticas básicas. */
  const words = trimmed.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
  const sentences = trimmed
    .split(/[.!?]+(?:\s|$)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const uniqueWordCount = new Set(words.map((w) => w.toLowerCase())).size;

  /* Gramática: se recorre el catálogo en orden para que los resultados
   * salgan agrupados y ordenados igual que en la página principal. */
  const grammar: GrammarHit[] = [];
  for (const group of GRAMMAR_GROUPS) {
    for (const item of group.items) {
      const rule = GRAMMAR_RULES[item.label];
      if (!rule) continue;
      const { count, examples } = matchRule(trimmed, rule);
      if (count > 0) {
        grammar.push({
          label: item.label,
          groupLabel: group.label,
          groupSection: group.section,
          count,
          examples,
        });
      }
    }
  }

  /* Vocabulario: mismo criterio, orden del catálogo. */
  const vocab: VocabHit[] = [];
  for (const group of VOCAB_GROUPS) {
    for (const item of group.items) {
      const lexicon = VOCAB_LEXICON[item.label];
      if (!lexicon) continue;
      const { count, examples } = matchRule(trimmed, {
        patterns: wordsToPattern(lexicon),
      }, 10);
      if (count > 0) {
        vocab.push({
          label: item.label,
          groupLabel: group.label,
          count,
          words: examples,
        });
      }
    }
  }

  /* Nivel estimado: el punto más avanzado detectado manda. */
  const labels = new Set(grammar.map((g) => g.label));
  let estimatedLevel: Level | "" = "";
  if (words.length >= 5) {
    if ([...C1_LABELS].some((l) => labels.has(l))) estimatedLevel = "C1";
    else if ([...B2_LABELS].some((l) => labels.has(l))) estimatedLevel = "B2";
    else if ([...B1_LABELS].some((l) => labels.has(l))) estimatedLevel = "B1";
    else if ([...A2_LABELS].some((l) => labels.has(l))) estimatedLevel = "A2";
    else estimatedLevel = "A1";
  }

  return {
    wordCount: words.length,
    uniqueWordCount,
    sentenceCount: sentences.length,
    estimatedLevel,
    grammar,
    vocab,
  };
}
