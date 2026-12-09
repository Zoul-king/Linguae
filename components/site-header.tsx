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

function NavLink({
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
      title={label}
      className={cn(
        "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      )}
    >
      <Icon className="h-4 w-4" aria-hidden />
      <span className="hidden sm:inline">{label}</span>
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2 px-4 py-3">
        <Link
          href="/"
          className="group flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm transition-transform group-hover:scale-105">
            <BookOpenText className="h-5 w-5" aria-hidden />
          </span>
          <span className="text-lg font-bold tracking-tight">Linguae</span>
        </Link>
        <nav
          className="flex items-center gap-1"
          aria-label="Navegación principal"
        >
          {NAV_LINKS.map(({ href, icon, label, exact }) => (
            <NavLink
              key={href}
              href={href}
              icon={icon}
              label={label}
              exact={exact}
              active={exact ? pathname === href : pathname.startsWith(href)}
            />
          ))}
          <div className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden />
          <ThemeToggle />
        </nav>
      </div>
      {/* Franja de acentos: guiño a los listones del papel picado */}
      <div
        className="h-0.5 w-full bg-gradient-to-r from-[hsl(var(--maya))] via-[hsl(var(--rosa))] to-[hsl(var(--primary))]"
        aria-hidden
      />
    </header>
  );
}
