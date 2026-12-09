import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Texto propio",
};

export default function TextoPropioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
