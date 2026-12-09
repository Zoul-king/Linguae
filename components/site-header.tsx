"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpenText, FileUp, ListPlus } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  {
    href: "/",
    icon: BookOpenText,
    label: "Lecturas",
    /** La portada es "/": solo coincide exactamente para no lucir activa en las demás páginas. */
    exact: true,
  },
  { href: "/texto-propio", icon: FileUp, label: "Texto propio", exact: false },
  { href: "/lista", icon: ListPlus, label: "Mi lista", exact: false },
] as const;

function RailLink({
  href,
  icon: Icon,
  label,
  active,
  exact,
}: {
  href: string;
  icon: typeof BookOpenText;
  label: string;
  active: boolean;
  exact: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-label={label}
      className={cn(
        "group relative flex h-10 w-10 items-center justify-center rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-90",
        active
          ? "bg-primary text-primary-foreground shadow-md"
          : "text-muted-foreground hover:scale-105 hover:bg-accent hover:text-accent-foreground"
      )}
    >
      <Icon
        className="h-[1.15rem] w-[1.15rem] transition-transform duration-300 group-hover:-translate-y-px"
        aria-hidden
      />
      {/* Etiqueta flotante al pasar el puntero, a la derecha del botón. */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-md border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground opacity-0 shadow-md transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
      >
        {label}
      </span>
    </Link>
  );
}

/**
 * Barra de navegación lateral: un riel minimalista fijo a la izquierda y
 * centrado en vertical, solo con botones de icono (Lecturas, Texto propio,
 * Mi lista y el cambio de tema). El nombre del sitio vive en el pie.
 */
export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="fixed left-3 top-1/2 z-40 -translate-y-1/2 sm:left-4">
      <nav
        className="flex flex-col items-center gap-1.5 rounded-full border bg-background/80 p-1.5 shadow-[0_6px_28px_-14px_hsl(var(--foreground)/0.4)] backdrop-blur-md supports-[backdrop-filter]:bg-background/65"
        aria-label="Navegación principal"
      >
        {NAV_LINKS.map(({ href, icon, label, exact }) => (
          <RailLink
            key={href}
            href={href}
            icon={icon}
            label={label}
            exact={exact}
            active={exact ? pathname === href : pathname.startsWith(href)}
          />
        ))}
        <div className="my-0.5 h-px w-5 bg-border" aria-hidden />
        <ThemeToggle />
      </nav>
    </header>
  );
}
