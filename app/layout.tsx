import type { Metadata } from "next";
import { Inter } from "next/font/google";

import { FullscreenFab } from "@/components/fullscreen-fab";
import { SiteHeader } from "@/components/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

/*
 * Inter: tipografía sans de uso libre (OFL), pensada para leer en pantalla.
 * Es la fuente de toda la interfaz, incluidos los textos de las lecturas.
 */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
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
      className={`${inter.variable} scroll-smooth`}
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
            className="mx-auto w-full max-w-6xl flex-1 px-4 pb-12 pt-16 sm:px-6 lg:px-8"
          >
            {children}
          </main>
          <FullscreenFab />
          <footer className="border-t">
            <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-1 px-4 py-5 text-xs text-muted-foreground sm:px-6 lg:px-8">
              <span>Linguae</span>
              <span aria-hidden>·</span>
              <span>Tus datos se quedan en tu navegador</span>
            </div>
          </footer>
        </ThemeProvider>
      </body>
    </html>
  );
}
