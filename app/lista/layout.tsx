import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mi lista de palabras",
};

export default function ListaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
