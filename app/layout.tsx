import type { Metadata, Viewport } from "next";
import { SETUP_BOOT_SCRIPT } from "@/lib/setup";
import "./globals.css";

export const metadata: Metadata = {
  title: "Second Beet",
  description:
    "Food flags for people on transplant medicines. Scan a barcode or photograph a plate, menu or label to see which foods interact with an immunosuppressant or carry a higher infection risk.",
  applicationName: "Second Beet",
  appleWebApp: { title: "Second Beet" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // The color of the fridge door, so the phone's browser bar blends into it.
  themeColor: "#42665D",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The script below may mark this element before React takes over, which React would otherwise report as a mismatch.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Decides before the first paint whether to show the first-time welcome or the fridge. It reads this phone's saved answers and sends nothing. */}
        <script dangerouslySetInnerHTML={{ __html: SETUP_BOOT_SCRIPT }} />
        {/* Loaded by the browser at view time. next/font would fetch at build time, which the build machine may not allow. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
