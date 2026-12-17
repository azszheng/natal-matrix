import type { Metadata, Viewport } from "next";
import { Newsreader, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

// Newsreader as a variable font with its optical-size axis, so the same face
// stays readable from 13px labels up to the 60px folio headline.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  variable: "--font-ibm-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const SITE_URL = "https://www.natalmatrix.com";
const DESCRIPTION = "Rigorously accurate Western + Vedic natal charts with on-demand AI interpretation.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Natal Matrix",
  description: DESCRIPTION,
  keywords: [
    "natal chart",
    "birth chart",
    "astrology",
    "vedic astrology",
    "western astrology",
    "synastry",
    "human design",
    "AI astrology reading",
  ],
  openGraph: {
    title: "Natal Matrix",
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: "Natal Matrix",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Natal Matrix",
    description: DESCRIPTION,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Natal Matrix",
  },
};

export const viewport: Viewport = {
  themeColor: "#15100c",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${ibmPlexMono.variable} h-full`}
    >
      <body className="min-h-full flex flex-col antialiased">
        {children}
      </body>
    </html>
  );
}
