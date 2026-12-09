"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpenText, SearchX, Shuffle, Sparkles, X } from "lucide-react";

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
import { cn } from "@/lib/utils";

export default function HomePage() {
  const [level, setLevel] = React.useState<Level | "">("");
  const [category, setCategory] = React.useState<Category | "">("");
  const [topic, setTopic] = React.useState("");
  const [tense, setTense] = React.useState("");

  const topics = React.useMemo(
    () => (level && category ? getTopics(level, category) : []),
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

  function clearSelection() {
    setLevel("");
    setCategory("");
    setTopic("");
    setTense("");
  }

  function surpriseMe() {
    const random = readings[Math.floor(Math.random() * readings.length)];
    setLevel(random.level);
    setCategory(random.category);
    setTopic(random.topic);
    setTense(random.tense);
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div
          className="h-1.5 w-24 rounded-full bg-gradient-to-r from-[hsl(var(--primary))] to-[hsl(var(--oro))]"
          aria-hidden
        />
        <h1 className="text-3xl font-bold tracking-tight">
          Elige tu lectura en inglés
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Combina tu nivel, el tipo de práctica, el tema y el tiempo verbal. Toca
          las palabras resaltadas para ver su sinónimo, definición y traducción, y
          guárdalas en tu{" "}
          <Link
            href="/lista"
            className="font-medium text-primary underline underline-offset-4 hover:opacity-80"
          >
            lista personal
          </Link>
          .
        </p>
      </section>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Buscar lectura</CardTitle>
            <div className="flex gap-2">
              {(level || category || topic || tense) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearSelection}
                  aria-label="Limpiar la selección"
                >
                  <X aria-hidden />
                  Limpiar
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={surpriseMe}
                title="Abre una lectura al azar del catálogo"
              >
                <Shuffle aria-hidden />
                Sorpréndeme
              </Button>
            </div>
          </div>
          <CardDescription>
            {readings.length} lecturas precargadas · solo se ofrecen
            combinaciones que existen · todo funciona sin conexión a internet
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2.5">
            <span className="inline-flex items-center gap-1.5 text-sm font-medium leading-none">
              <span
                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
                aria-hidden
              >
                1
              </span>
              Nivel (CEFR)
            </span>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Nivel CEFR"
            >
              {LEVELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLevel(l)}
                  aria-pressed={level === l}
                  className={cn(
                    "h-10 min-w-12 rounded-full border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    level === l
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "border-input bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="categoria">
                <span
                  className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
                  aria-hidden
                >
                  2
                </span>
                Tipo de práctica
              </Label>
              <Select
                id="categoria"
                value={category}
                onChange={(e) => setCategory(e.target.value as Category | "")}
                disabled={!level}
              >
                <option value="">
                  {level ? "Elige un tipo" : "Elige primero el nivel"}
                </option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="tema">
                <span
                  className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
                  aria-hidden
                >
                  3
                </span>
                Tema
              </Label>
              <Select
                id="tema"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                disabled={!category || topics.length === 0}
              >
                <option value="">
                  {category ? "Elige un tema" : "Elige primero el tipo"}
                </option>
                {topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="tiempo">
                <span
                  className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground"
                  aria-hidden
                >
                  4
                </span>
                Tiempo verbal
              </Label>
              <Select
                id="tiempo"
                value={tense}
                onChange={(e) => setTense(e.target.value)}
                disabled={!topic || tenses.length === 0}
              >
                <option value="">
                  {topic ? "Elige un tiempo verbal" : "Elige primero el tema"}
                </option>
                {tenses.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>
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
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button
                onClick={() => {
                  setLevel("A1");
                  setCategory("gramatica");
                  setTopic("Vida diaria");
                  setTense("Presente simple");
                }}
              >
                <Sparkles aria-hidden />
                Empezar con una lectura fácil (A1)
              </Button>
              <Button variant="outline" onClick={surpriseMe}>
                <Shuffle aria-hidden />
                Sorpréndeme
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
