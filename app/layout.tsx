import type { Metadata, Viewport } from "next";
import { BRAND } from "@/lib/brand";
import { SETUP_BOOT_SCRIPT } from "@/lib/setup";
import "./globals.css";

export const metadata: Metadata = {
  title: BRAND.name,
  description:
    BRAND.line + ". Scan a barcode or photograph a plate, menu or label to see which foods interact with an immunosuppressant or carry a higher infection risk.",
  applicationName: BRAND.name,
  appleWebApp: { title: BRAND.name },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The color of the counter, so the phone's browser bar blends into it.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#C9B6FF" },
    { media: "(prefers-color-scheme: dark)", color: "#1E1033" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The script below may mark this element before React takes over, which React would otherwise report as a mismatch.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Decides before the first paint whether to show the first-time welcome or the first screen. It reads this phone's saved answers and sends nothing. */}
        <script dangerouslySetInnerHTML={{ __html: SETUP_BOOT_SCRIPT }} />
        {/* Served from this site, so nobody else hears about a visit. The big words use these two, so they are asked for first. */}
        <link rel="preload" href="/fonts/mono.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/next.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
