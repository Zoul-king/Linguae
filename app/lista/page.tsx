"use client";

import * as React from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, BookOpenText, ListPlus, Search, SearchX, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export default function ListaPage() {
  const [query, setQuery] = React.useState("");

  const words = useLiveQuery(() =>
    db.words.orderBy("savedAt").reverse().toArray()
  );

  const filtered = React.useMemo(() => {
    if (!words) return undefined;
    const q = normalize(query.trim());
    if (!q) return words;
    return words.filter((w) =>
      [w.word, w.spanish ?? "", w.synonym ?? ""].some((field) =>
        normalize(field).includes(q)
      )
    );
  }, [words, query]);

  async function removeWord(id?: number) {
    if (id == null) return;
    await db.words.delete(id);
  }

  async function clearList() {
    if (window.confirm("¿Seguro que quieres vaciar toda tu lista de palabras?")) {
      await db.words.clear();
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">
          Mi lista de palabras
        </h1>
        <p className="text-muted-foreground">
          Las palabras que guardas mientras lees, con su oración de origen y la
          fecha en que las guardaste.
        </p>
      </section>

      <Card className="border-[hsl(var(--oro))]/60 bg-[hsl(var(--oro))]/10">
        <CardContent className="flex gap-3 pt-6 text-sm">
          <AlertTriangle
            className="h-5 w-5 shrink-0 text-[hsl(var(--oro))]"
            aria-hidden
          />
          <p>
            Esta lista vive únicamente en este navegador (no hay cuenta de
            usuario todavía). Si cambias de equipo, usas otro navegador o borras
            los datos de navegación, la lista se pierde. Cuando llegue el inicio
            de sesión, se guardará en la nube.
          </p>
        </CardContent>
      </Card>

      {words === undefined ? (
        <p className="text-muted-foreground">Cargando tu lista…</p>
      ) : words.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <ListPlus className="h-10 w-10 text-muted-foreground" aria-hidden />
            <p className="font-medium">Todavía no guardas ninguna palabra.</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Ve a una lectura, toca una palabra resaltada y elige «Guardar en mi
              lista».
            </p>
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <BookOpenText className="h-4 w-4" aria-hidden />
              Ir a las lecturas
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {filtered?.length === words.length
                ? `${words.length} ${
                    words.length === 1 ? "palabra guardada" : "palabras guardadas"
                  }`
                : `${filtered?.length ?? 0} de ${words.length} palabras`}
            </p>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              <div className="relative min-w-44 flex-1 sm:max-w-64">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar palabra…"
                  aria-label="Buscar en mi lista"
                  className="pl-9"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={clearList}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 aria-hidden />
                Vaciar lista
              </Button>
            </div>
          </div>

          {filtered?.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
                <SearchX className="h-8 w-8 text-muted-foreground" aria-hidden />
                <p className="text-sm text-muted-foreground">
                  Ninguna palabra coincide con «{query.trim()}». Prueba con otra
                  búsqueda.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {filtered?.map((w) => (
                <Card key={w.id} className="transition-shadow hover:shadow-md">
                  <CardContent className="space-y-3 pt-6">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="text-lg font-bold">{w.word}</h2>
                      {w.spanish ? (
                        <p className="text-sm text-muted-foreground">
                          {w.spanish}
                        </p>
                      ) : null}
                    </div>
                    {w.synonym && (
                      <p className="text-sm">
                        <span className="text-muted-foreground">Sinónimo: </span>
                        {w.synonym}
                      </p>
                    )}
                    {w.definition && (
                      <p className="text-sm">
                        <span className="text-muted-foreground">
                          Definición: {" "}
                        </span>
                        {w.definition}
                      </p>
                    )}
                    {w.translation && (
                      <p className="text-sm italic">{w.translation}</p>
                    )}
                    {w.sentence && (
                      <p className="text-sm italic text-muted-foreground">
                        Oración de origen: “{w.sentence}”
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{w.source}</Badge>
                        <span className="text-xs text-muted-foreground">
                          Guardada el {formatDate(w.savedAt)}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeWord(w.id)}
                        aria-label={`Quitar ${w.word} de mi lista`}
                      >
                        <Trash2 aria-hidden />
                        Quitar
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
