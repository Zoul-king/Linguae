"use client";

import * as React from "react";
import { Maximize2, Minimize2 } from "lucide-react";

/** Suscripción a los cambios de pantalla completa del navegador. */
function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

const isFullscreen = () => Boolean(document.fullscreenElement);
const noFullscreen = () => false;

/**
 * Botón flotante de pantalla completa. Solo aparece en tablet y teléfono
 * (en escritorio no hace falta). Entrar y salir es el mismo botón.
 *
 * Donde el navegador no permite pantalla completa (iPhone de Safari), el
 * botón oculta el encabezado y el pie, que da el mismo efecto.
 */
export function FullscreenFab() {
  const nativeActive = React.useSyncExternalStore(
    subscribeFullscreen,
    isFullscreen,
    noFullscreen
  );
  const [fallbackActive, setFallbackActive] = React.useState(false);

  function toggle() {
    if (typeof document.documentElement.requestFullscreen === "function") {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen();
      return;
    }
    const next = !fallbackActive;
    document.body.classList.toggle("modo-inmersivo", next);
    setFallbackActive(next);
  }

  const active = nativeActive || fallbackActive;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={active ? "Salir de pantalla completa" : "Pantalla completa"}
      title={active ? "Salir de pantalla completa" : "Pantalla completa"}
      className="fixed bottom-4 right-4 z-[60] flex h-11 w-11 items-center justify-center rounded-md border bg-background/95 text-foreground shadow-md backdrop-blur transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
    >
      {active ? <Minimize2 className="h-5 w-5" aria-hidden /> : <Maximize2 className="h-5 w-5" aria-hidden />}
    </button>
  );
}
