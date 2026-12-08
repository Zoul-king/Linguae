"use client";

import * as React from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, ListPlus, Trash2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { db } from "@/lib/db";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export default function ListaPage() {
  const words = useLiveQuery(() =>
    db.words.orderBy("savedAt").reverse().toArray()
  );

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

      <Card className="border-amber-500/40 bg-amber-500/10">
        <CardContent className="flex gap-3 pt-6 text-sm">
          <AlertTriangle
            className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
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
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              {words.length}{" "}
              {words.length === 1 ? "palabra guardada" : "palabras guardadas"}
            </p>
            <Button variant="outline" size="sm" onClick={clearList}>
              <Trash2 aria-hidden />
              Vaciar lista
            </Button>
          </div>
          <div className="space-y-4">
            {words.map((w) => (
              <Card key={w.id}>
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
                        Definición:{" "}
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
                      <Badge variant="secondary">{w.source}</Badge>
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
        </>
      )}
    </div>
  );
}
