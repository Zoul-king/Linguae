import type { Metadata } from "next";
import { Literata } from "next/font/google";
import Link from "next/link";

import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

/*
 * Literata: tipografía serif de uso libre (OFL) diseñada para lectura
 * prolongada en pantalla. Solo se usa en los textos de las lecturas.
 */
const literata = Literata({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-literata",
});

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
    <html
      lang="es-MX"
      className={`${literata.variable} scroll-smooth`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit }} />
      </head>
      <body className="flex min-h-dvh flex-col bg-background font-sans antialiased">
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
            className="mx-auto w-full max-w-6xl flex-1 py-8 pl-[4.5rem] pr-4 sm:pl-[5rem] sm:pr-6 lg:pr-8"
          >
            {children}
          </main>
          <footer className="border-t">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-2.5 gap-y-1 py-4 pl-[4.5rem] pr-4 text-xs text-muted-foreground sm:pl-[5rem] sm:pr-6">
              <span className="font-semibold tracking-tight text-foreground/70">
                Linguae
              </span>
              <span aria-hidden className="h-1 w-1 rounded-full bg-border" />
              <span>Tus datos viven en tu navegador</span>
              <span aria-hidden className="h-1 w-1 rounded-full bg-border" />
              <Link
                href="https://creativecommons.org/licenses/by/4.0/deed.es"
                className="underline underline-offset-2 transition-colors hover:text-foreground"
                target="_blank"
                rel="noopener noreferrer"
              >
                CC BY 4.0
              </Link>
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
