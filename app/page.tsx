"use client";

import * as React from "react";
import { BookOpenText, SearchX } from "lucide-react";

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
import { Select } from "@/components/ui/select";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  LEVELS,
  findReading,
  getTenses,
  getTopics,
  readings,
  type Category,
  type Level,
} from "@/lib/content";

export default function HomePage() {
  const [level, setLevel] = React.useState<Level | "">("");
  const [category, setCategory] = React.useState<Category | "">("");
  const [topic, setTopic] = React.useState("");
  const [tense, setTense] = React.useState("");

  const topics = React.useMemo(
    () =>
      level && category
        ? getTopics(level, category)
        : [],
    [level, category]
  );

  const tenses = React.useMemo(
    () => (level && category && topic ? getTenses(level, category, topic) : []),
    [level, category, topic]
  );

  const reading = React.useMemo(
    () =>
      level && category && topic && tense
        ? findReading(level, category, topic, tense)
        : undefined,
    [level, category, topic, tense]
  );

  // Al cambiar nivel o categoría, el tema se conserva solo si sigue disponible.
  React.useEffect(() => {
    setTopic((prev) => {
      if (!level || !category) return "";
      return prev && getTopics(level, category).includes(prev) ? prev : "";
    });
  }, [level, category]);

  // Al cambiar el tema, el tiempo verbal se conserva solo si sigue disponible.
  React.useEffect(() => {
    setTense((prev) => {
      if (!level || !category || !topic) return "";
      return prev && getTenses(level, category, topic).includes(prev)
        ? prev
        : "";
    });
  }, [level, category, topic]);

  const allSelected = Boolean(level && category && topic && tense);

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">
          Elige tu lectura en inglés
        </h1>
        <p className="text-muted-foreground">
          Combina tu nivel, el tipo de práctica, el tema y el tiempo verbal. Toca
          las palabras resaltadas para ver su sinónimo, definición y traducción, y
          guárdalas en tu lista personal.
        </p>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Buscar lectura</CardTitle>
          <CardDescription>
            {readings.length} lecturas precargadas · todo funciona sin conexión a
            internet
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <Label htmlFor="nivel">Nivel (CEFR)</Label>
            <Select
              id="nivel"
              value={level}
              onChange={(e) => setLevel(e.target.value as Level | "")}
            >
              <option value="">Elige un nivel</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="categoria">Tipo de práctica</Label>
            <Select
              id="categoria"
              value={category}
              onChange={(e) => setCategory(e.target.value as Category | "")}
              disabled={!level}
            >
              <option value="">Elige un tipo</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tema">Tema de lectura</Label>
            <Select
              id="tema"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              disabled={!category || topics.length === 0}
            >
              <option value="">Elige un tema</option>
              {topics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="tiempo">Tiempo verbal</Label>
            <Select
              id="tiempo"
              value={tense}
              onChange={(e) => setTense(e.target.value)}
              disabled={!topic || tenses.length === 0}
            >
              <option value="">Elige un tiempo verbal</option>
              {tenses.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
        </CardContent>
      </Card>

      {reading ? (
        <ReadingView
          title={reading.title}
          text={reading.text}
          source={reading.title}
          keywords={reading.keywords}
          badges={[
            reading.level,
            CATEGORY_LABELS[reading.category],
            reading.topic,
            reading.tense,
          ]}
        />
      ) : allSelected ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <SearchX className="h-10 w-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">
              Todavía no hay una lectura para esa combinación.
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              El catálogo empieza con pocas lecturas y crece poco a poco. Prueba
              con otro tema o tiempo verbal para este nivel.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <BookOpenText className="h-10 w-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">
              Selecciona nivel, tipo, tema y tiempo verbal para empezar.
            </p>
            <p className="max-w-md text-sm text-muted-foreground">
              Sugerencia: si es tu primera vez, prueba A1 · Gramática · Vida
              diaria · Presente simple.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLevel("A1");
                setCategory("gramatica");
                setTopic("Vida diaria");
                setTense("Presente simple");
              }}
            >
              Empezar con una lectura fácil (A1)
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
