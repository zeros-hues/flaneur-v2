import type { Metadata } from "next";
import { IBM_Plex_Mono, Inter, Lora } from "next/font/google";
import type { ReactNode } from "react";
import { MOTION_BOOT_SCRIPT } from "@/lib/prefs-keys";
import { Nav } from "./nav";
import "./globals.css";
import "./frame.css";
import "@/components/provenance/provenance.css";

export const metadata: Metadata = { title: "Flaneur." };

const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600"], display: "swap", variable: "--font-inter" });
const lora = Lora({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-lora",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  variable: "--font-mono",
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The boot script may set data-motion before hydration.
    <html lang="en" className={`${inter.variable} ${lora.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MOTION_BOOT_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        <div className="grain" aria-hidden="true" />
        <Nav />
        {children}
      </body>
    </html>
  );
}
