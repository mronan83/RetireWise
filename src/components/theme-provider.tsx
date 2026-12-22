"use client";

import { useSyncExternalStore } from "react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";

/** --background in globals.css, as the phone's status bar needs it. */
const PAGE_COLOUR = { light: "#f4f4f7", dark: "#000000" };

/**
 * The colour a phone paints behind its clock: the page's, in the theme chosen
 * here rather than the phone's own. Without it iOS takes the manifest's.
 */
function StatusBarColour() {
  const { resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  return <meta name="theme-color" content={mounted && resolvedTheme === "light" ? PAGE_COLOUR.light : PAGE_COLOUR.dark} />;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
    >
      <StatusBarColour />
      {children}
    </NextThemesProvider>
  );
}
