import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "KisanSaathi | Farmer Advisory",
  description: "A farmer-first advisory workspace for crop guidance, soil health, government schemes, weather and mandi prices.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
