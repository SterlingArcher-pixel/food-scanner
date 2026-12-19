import type { Metadata, Viewport } from "next";
import { SETUP_BOOT_SCRIPT } from "@/lib/setup";
import "./globals.css";

export const metadata: Metadata = {
  title: "Food scanner",
  description:
    "Scan a product label or a menu and see which foods interact with an immunosuppressant medication or carry a higher infection risk.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Matches the blue of the header, so the phone's browser bar blends into it.
  themeColor: "#1450F0",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The script below may mark this element before React takes over, which React would otherwise report as a mismatch.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Decides before the first paint whether to show the first-time welcome or the scanner. It reads this phone's saved answers and sends nothing. */}
        <script dangerouslySetInnerHTML={{ __html: SETUP_BOOT_SCRIPT }} />
        {/* Loaded by the browser at view time. next/font would fetch at build time, which the build machine may not allow. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
