"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

// Safari's switch attribute (17.4 and later). TypeScript's DOM types do not
// know it yet, so it is spread in; React writes an unknown attribute through
// as it is given.
const SWITCH_ATTRIBUTE = { switch: "" }

/** Whether this browser draws <input type="checkbox" switch> as a switch itself. */
const drawsItsOwnSwitch = () => "switch" in HTMLInputElement.prototype
const never = () => () => {}

type SwitchProps = Omit<React.ComponentProps<"input">, "type" | "role" | "size" | "onChange"> & {
  size?: "sm" | "default"
  onCheckedChange?: (checked: boolean) => void
}

/**
 * A switch: the browser's own tick box, told it is a switch (ADR-033).
 *
 * Safari 17.4 and later draws `<input type="checkbox" switch>` as the system
 * switch, and on iOS 18 it gives a haptic tap when turned. No other browser
 * knows the attribute, so everywhere else the same input is drawn as a
 * switch by the classes below. Either way it is one real form control: it
 * posts "on" when on and nothing when off, a `<label for>` names it and
 * turns it, and Space and Enter turn it, with no hidden copy to keep in step.
 *
 * `role="switch"` is said outright: a bare tick box has the role "checkbox",
 * and the tests and the capability record find switches by their role.
 */
function Switch({ className, size = "default", onCheckedChange, onKeyDown, ref, ...props }: SwitchProps) {
  const input = React.useRef<HTMLInputElement | null>(null)
  const { checked } = props

  // A form resets its fields after its action returns, a failed save
  // included, and the browser then puts a tick box back to how it started.
  // A switch whose state the app holds must not move with it: the fields it
  // reveals would stay while the form posted it as off. So after a reset it
  // is put back to what the app says.
  const held = React.useRef(checked)
  React.useEffect(() => {
    held.current = checked
  })
  React.useEffect(() => {
    const form = input.current?.form
    if (!form) return
    const restore = () => {
      // The reset happens after this event; wait for it.
      setTimeout(() => {
        if (input.current && held.current !== undefined) input.current.checked = held.current
      }, 0)
    }
    form.addEventListener("reset", restore)
    return () => form.removeEventListener("reset", restore)
  }, [])

  // False on the server and while hydrating, so the markup matches; a browser
  // that draws its own switch is given it before the first paint.
  const own = React.useSyncExternalStore(never, drawsItsOwnSwitch, () => false)
  return (
    <input
      type="checkbox"
      role="switch"
      {...SWITCH_ATTRIBUTE}
      data-slot="switch"
      data-size={size}
      ref={(el) => {
        input.current = el
        if (typeof ref === "function") ref(el)
        else if (ref) ref.current = el
      }}
      onChange={(e) => onCheckedChange?.(e.target.checked)}
      onKeyDown={(e) => {
        onKeyDown?.(e)
        // Enter turns the switch, as it did before it was a tick box. On a
        // tick box the browser would submit the form instead.
        if (e.key === "Enter" && !e.defaultPrevented) {
          e.preventDefault()
          e.currentTarget.click()
        }
      }}
      className={cn(
        "peer shrink-0 cursor-pointer outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
        own
          ? "accent-primary"
          : [
              "relative inline-block appearance-none rounded-full bg-input transition-colors checked:bg-primary motion-reduce:transition-none dark:bg-input/80 dark:checked:bg-primary",
              "aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
              // The thumb. It is part of the input, so a press on it is a press on the switch.
              "before:absolute before:top-0.5 before:left-0.5 before:rounded-full before:bg-background before:shadow-sm before:transition-transform before:content-[''] motion-reduce:before:transition-none dark:before:bg-foreground dark:checked:before:bg-primary-foreground",
              // Room around it for a finger, as the switch before it had.
              "after:absolute after:-inset-x-3 after:-inset-y-2 after:content-['']",
              size === "sm"
                ? "h-5 w-8 before:size-4 checked:before:translate-x-3"
                : "h-[31px] w-[51px] before:size-[27px] checked:before:translate-x-5",
            ],
        className
      )}
      {...props}
    />
  )
}

export { Switch }
