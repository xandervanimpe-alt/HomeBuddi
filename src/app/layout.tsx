import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "HomeBuddi", template: "%s · HomeBuddi" },
  description:
    "Organiseer het huishouden: ruimtes, taken, planning en voortgang.",
};

export const viewport: Viewport = {
  themeColor: "#1e8a4c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="nl-BE">
      <body>{children}</body>
    </html>
  );
}
