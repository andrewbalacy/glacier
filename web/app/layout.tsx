import type { Metadata } from "next";
import localFont from "next/font/local";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

// One variable file covers every weight the interface uses, 300 to 900.
const figtree = localFont({
  src: "../fonts/figtree/Figtree-Variable.woff2",
  variable: "--font-figtree",
  weight: "300 900",
  display: "swap",
});

// IBM Plex Mono ships only as static TTFs (no variable/woff2 build), so
// only the two weights the brief actually specifies are loaded.
const plexMono = localFont({
  src: [
    { path: "../fonts/ibm-plex-mono/IBMPlexMono-Regular.ttf", weight: "400", style: "normal" },
    { path: "../fonts/ibm-plex-mono/IBMPlexMono-Medium.ttf", weight: "500", style: "normal" },
  ],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://glacier-markets.vercel.app"),
  alternates: { canonical: "./" },
  title: "GLACIER | Digital Asset Market Intelligence",
  description:
    "Independent digital asset market intelligence for cryptocurrency liquidity and technical analysis.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`dark ${figtree.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {process.env.NODE_ENV === "development" && process.env.GLACIER_LOCAL === "1" && <div className="local-notice">Local development · Kraken market data</div>}
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
