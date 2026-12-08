import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenText, FileUp, ListPlus } from "lucide-react";

import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Linguae — Lectura en inglés",
    template: "%s · Linguae",
  },
  description:
    "Lecturas guiadas en inglés por nivel CEFR, con diccionario local, lista personal de palabras, texto propio y lectura en voz alta. Todo funciona en tu navegador.",
};

const themeInit = `(function(){try{var t=localStorage.getItem("linguae-theme");if(t!=="light"&&t!=="dark"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.classList.toggle("dark",t==="dark");}catch(e){}})();`;

function NavLink({
  href,
  icon,
  label,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </Link>
  );
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-MX" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="flex min-h-screen flex-col bg-background font-sans antialiased">
        <ThemeProvider>
          <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
            <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-2 px-4 py-3">
              <Link
                href="/"
                className="flex items-center gap-2 text-lg font-bold tracking-tight"
              >
                <BookOpenText className="h-5 w-5 text-primary" aria-hidden />
                Linguae
              </Link>
              <nav className="flex items-center gap-1">
                <NavLink
                  href="/"
                  icon={<BookOpenText className="h-4 w-4" aria-hidden />}
                  label="Lecturas"
                />
                <NavLink
                  href="/texto-propio"
                  icon={<FileUp className="h-4 w-4" aria-hidden />}
                  label="Texto propio"
                />
                <NavLink
                  href="/lista"
                  icon={<ListPlus className="h-4 w-4" aria-hidden />}
                  label="Mi lista"
                />
                <ThemeToggle />
              </nav>
            </div>
          </header>
          <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
            {children}
          </main>
          <footer className="border-t">
            <div className="mx-auto w-full max-w-4xl px-4 py-4 text-center text-xs text-muted-foreground">
              Linguae v0.0.1 · Tu lista de palabras se guarda solo en este
              navegador · Contenido original con licencia CC BY 4.0
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
