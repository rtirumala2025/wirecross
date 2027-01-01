import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { InlineScript } from "@/components/InlineScript";
import { OfflineWorker } from "@/components/OfflineWorker";
import { SITE_URL } from "@/lib/site";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const TITLE = "WireCross — TryHackMe for Hardware";
const DESCRIPTION =
  "The hands-on hardware & IoT security lab. Intercept UART signals, exploit weak SSH configs, and patch simulated firmware—right in your browser.";

// metadataBase makes the relative og/twitter URLs absolute to the public domain,
// so no build falls back to localhost.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "WireCross",
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script sets data-theme before React hydrates.
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <InlineScript html={THEME_SCRIPT} />
      </head>
      <body className="font-sans">
        {children}
        <OfflineWorker />
      </body>
    </html>
  );
}
