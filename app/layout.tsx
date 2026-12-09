import type { Metadata } from "next";
import Link from "next/link";

import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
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

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-MX" className="scroll-smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="flex min-h-screen flex-col bg-background font-sans antialiased">
        <ThemeProvider>
          <a
            href="#contenido"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
          >
            Saltar al contenido
          </a>
          <SiteHeader />
          <main
            id="contenido"
            className="mx-auto w-full max-w-4xl flex-1 px-4 py-8"
          >
            {children}
          </main>
          <footer className="border-t">
            <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-2 px-4 py-5 text-center text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5" aria-hidden>
                <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--maya))]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--rosa))]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--primary))]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--oro))]" />
              </div>
              <p>
                Linguae v0.0.1 · Tu lista de palabras se guarda solo en este
                navegador · Contenido original con licencia{" "}
                <Link
                  href="https://creativecommons.org/licenses/by/4.0/deed.es"
                  className="underline underline-offset-2 hover:text-foreground"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  CC BY 4.0
                </Link>
              </p>
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
