"use client";

import * as React from "react";
import { Maximize2, Minimize2 } from "lucide-react";

/**
 * Botón flotante de pantalla completa. Solo aparece en tablet y teléfono
 * (en escritorio no hace falta). Entrar y salir es el mismo botón.
 *
 * Donde el navegador no permite pantalla completa (iPhone de Safari), el
 * botón oculta el encabezado y los pies de página, que da el mismo efecto.
 */
export function FullscreenFab() {
  const [active, setActive] = React.useState(false);
  const [api, setApi] = React.useState(false);

  React.useEffect(() => {
    const supported = typeof document.documentElement.requestFullscreen === "function";
    setApi(supported);
    const sync = () => {
      if (supported) setActive(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  function toggle() {
    if (api) {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen();
      return;
    }
    const next = !document.body.classList.contains("modo-inmersivo");
    document.body.classList.toggle("modo-inmersivo", next);
    setActive(next);
  }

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
