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

/** La portada solo coincide exacta; las demás, por prefijo. */
function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

/**
 * Encabezado fijo que se oculta al bajar y reaparece al subir. Solo tiene
 * las tres secciones y el cambio de tema.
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
      <div className="mx-auto flex h-12 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
        <nav aria-label="Secciones" className="flex min-w-0 items-center gap-1">
          {NAV_LINKS.map(({ href, icon: Icon, label }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
