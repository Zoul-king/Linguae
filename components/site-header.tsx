"use client";

import * as React from "react";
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
        "group relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
      )}
    >
      <Icon
        className="h-4 w-4 transition-transform duration-300 group-hover:-translate-y-px"
        aria-hidden
      />
      <span className="hidden sm:inline">{label}</span>
    </Link>
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/65 transition-[box-shadow,border-color] duration-300",
        scrolled ? "border-border shadow-[0_1px_12px_-6px_hsl(var(--foreground)/0.25)]" : "border-transparent"
      )}
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm transition-all duration-300 group-hover:scale-105 group-hover:shadow-md">
            <BookOpenText className="h-5 w-5" aria-hidden />
          </span>
          <span className="text-lg font-bold tracking-tight transition-colors group-hover:text-primary">
            Linguae
          </span>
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
    </header>
  );
}
