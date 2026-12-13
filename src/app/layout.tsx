import type { Metadata } from "next";
import "./globals.css";
import "./access.css";

export const metadata: Metadata = {
  title: "Norte Student · Tu espacio de estudio",
  description: "Agenda privada, planning y biblioteca oficial PAU de Andalucía.",
  robots: { index: false, follow: false },
  icons: {
    icon: "/norte-compass.svg",
    shortcut: "/norte-compass.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased">{children}</body>
    </html>
  );
}
