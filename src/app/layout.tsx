import type { Metadata, Viewport } from "next";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import "./globals.css";

/*
 * No web font: the device's own system font, which on Apple devices is San
 * Francisco with its optical sizes and tracking tables built in, and loads
 * nothing (ADR-033).
 */

export const metadata: Metadata = {
  title: "RetireWise — AI-Powered Retirement Investment Modeling",
  description:
    "Track, analyze, and model your retirement investments with AI-powered insights and recommendations.",
  appleWebApp: {
    capable: true,
    // Not "black-translucent". It puts the page under the clock, and since
    // iOS 26 the phone blurs whatever is there, our own bar included. The
    // style is read when the app is added to the Home Screen, so an app added
    // before this change keeps the old one until it is added again.
    statusBarStyle: "default",
    title: "RetireWise",
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

/**
 * `viewport-fit=cover` lets the page reach the screen's edges, which is what
 * makes the phone report how much of them it keeps for the clock and the home
 * indicator. The bars make room for both themselves, whichever status-bar
 * style the installed app was added with.
 *
 * No `maximumScale` or `userScalable`: pinch-zoom is how someone with poor
 * eyesight reads a number on a phone, and iOS auto-zoom is already avoided by
 * keeping form controls at 16px.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
