"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenText, FileUp, ListPlus, type LucideIcon } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const NAV_LINKS: { href: string; icon: LucideIcon; label: string }[] = [
  { href: "/", icon: BookOpenText, label: "Lecturas" },
  { href: "/texto-propio", icon: FileUp, label: "Texto propio" },
  { href: "/lista", icon: ListPlus, label: "Mi lista" },
];

/** Mismo criterio de activo en escritorio y móvil: la portada solo coincide exacta. */
function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/**
 * Encabezado fijo que se oculta al bajar y reaparece al subir, para leer sin
 * distracciones. En escritorio, las secciones van a la derecha de la marca.
 * En móvil, van en una fila deslizable debajo de la marca, al alcance del pulgar.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 64) {
        setHidden(false);
      } else if (Math.abs(y - last) > 8) {
        setHidden(y > last);
        last = y;
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 border-b bg-background/90 backdrop-blur-md transition-transform duration-300",
        hidden && "-translate-y-full"
      )}
    >
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
          <span
            aria-hidden
            className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-xs font-bold text-primary-foreground"
          >
            L
          </span>
          Linguae
        </Link>

        <nav aria-label="Navegación principal" className="hidden items-center gap-1 sm:flex">
          {NAV_LINKS.map(({ href, icon: Icon, label }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>

        <ThemeToggle />
      </div>

      <nav
        aria-label="Secciones"
        className="scrollbar-none flex gap-2 overflow-x-auto px-4 pb-2.5 sm:hidden"
      >
        {NAV_LINKS.map(({ href, icon: Icon, label }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-transparent bg-muted/60 text-muted-foreground"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
