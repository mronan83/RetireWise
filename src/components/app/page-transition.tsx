import { ViewTransition } from "react";

/**
 * How one page gives way to the next: a fade between tabs, which sit side by
 * side, and a slide when going deeper or coming back. The styles are in
 * globals.css. A navigation that says nothing about its direction, such as
 * the phone's own swipe back, which already animates, is left alone.
 */
const DIRECTIONS = {
  "nav-tab": "nav-tab",
  "nav-forward": "nav-forward",
  "nav-back": "nav-back",
  default: "none",
};

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition default="none" update={DIRECTIONS}>
      <div>{children}</div>
    </ViewTransition>
  );
}
