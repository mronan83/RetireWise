"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

type Option<V extends string> = { value: V; label: string }

type SegmentedControlProps<V extends string> = {
  /** The choices, two or three, with their full wording. */
  options: readonly Option<V>[]
  value?: V
  defaultValue?: V
  onValueChange?: (value: V) => void
  /** Posted with the form, with the chosen value, as a drop-down of the same name posted it. */
  name?: string
  disabled?: boolean
  className?: string
  "aria-label"?: string
  "aria-labelledby"?: string
  "data-testid"?: string
}

/**
 * A choice of two or three, all in view: iOS's segmented control (ADR-033).
 *
 * To assistive technology it is a radio group named by the label the
 * drop-down it replaces had, and each segment is a radio. Left and Right (and
 * Up and Down) move the choice, Home and End go to the ends, and Tab reaches
 * only the chosen segment, as a group of radios behaves. The form gets the
 * value from a hidden input of the same `name`.
 *
 * A segment's words are never cut short: they wrap onto a second line when a
 * narrow screen needs it, and the segments stay equal in width.
 */
function SegmentedControl<V extends string>({
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  disabled,
  className,
  ...props
}: SegmentedControlProps<V>) {
  const [own, setOwn] = React.useState(defaultValue)
  const chosen = value !== undefined ? value : own
  const segments = React.useRef<(HTMLButtonElement | null)[]>([])

  const choose = (next: V) => {
    if (next === chosen) return
    setOwn(next)
    onValueChange?.(next)
  }

  const onKeyDown = (e: React.KeyboardEvent, at: number) => {
    const last = options.length - 1
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? at === last ? 0 : at + 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? at === 0 ? last : at - 1
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? last
              : -1
    if (to < 0) return
    e.preventDefault()
    choose(options[to].value)
    segments.current[to]?.focus()
  }

  // Tab lands on the chosen segment, or on the first when nothing is chosen.
  const tabStop = Math.max(0, options.findIndex((o) => o.value === chosen))

  return (
    <div
      role="radiogroup"
      data-slot="segmented-control"
      aria-disabled={disabled || undefined}
      className={cn(
        // The track's inset is the segments' margin, not padding here, so a
        // group whose segments are all hidden takes up no room at all.
        "grid w-full auto-cols-fr grid-flow-col rounded-[10px] bg-muted",
        disabled && "opacity-50",
        className
      )}
      {...props}
    >
      {options.map((option, at) => {
        const on = option.value === chosen
        return (
          <button
            key={option.value}
            ref={(el) => {
              segments.current[at] = el
            }}
            type="button"
            role="radio"
            aria-checked={on}
            data-value={option.value}
            tabIndex={at === tabStop ? 0 : -1}
            disabled={disabled}
            onClick={() => choose(option.value)}
            onKeyDown={(e) => onKeyDown(e, at)}
            className={cn(
              "m-0.5 min-h-9 min-w-0 rounded-lg px-1 py-1.5 text-center text-sm leading-tight whitespace-normal transition-[background-color,box-shadow,color] outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed motion-reduce:transition-none",
              on
                ? "bg-background font-medium text-foreground shadow-sm dark:bg-foreground/20"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {option.label}
          </button>
        )
      })}
      {name && <input type="hidden" name={name} value={chosen ?? ""} disabled={disabled} />}
    </div>
  )
}

export { SegmentedControl }
