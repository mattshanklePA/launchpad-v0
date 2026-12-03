"use client"

// FIX-21: free-text fields on steps 2 to 5 keep their own text and push it to
// the form on a short pause, on blur and when the field goes away. Typing then
// only re-renders this one field; the whole step, the Plumb panel and the draft
// save no longer run on every keystroke.

import * as React from "react"
import TextareaAutosize from "react-textarea-autosize"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"

export const TEXT_PUSH_DELAY_MS = 250

export function useBufferedText(value: string | undefined, onCommit: (v: string) => void, delay = TEXT_PUSH_DELAY_MS) {
  const [local, setLocal] = React.useState(value ?? "")
  // Text typed but not yet pushed to the form; null when nothing is waiting.
  const pending = React.useRef<string | null>(null)
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const commitRef = React.useRef(onCommit)
  commitRef.current = onCommit

  const flush = React.useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
    }
    if (pending.current !== null) {
      const v = pending.current
      pending.current = null
      commitRef.current(v)
    }
  }, [])

  // The form changed from outside (Plumb applied a draft, a reset, a loaded
  // draft): take it, unless the person has typed something not yet pushed.
  React.useEffect(() => {
    if (pending.current === null) setLocal(value ?? "")
  }, [value])

  // Never lose text when the field goes away mid-pause (Next, Previous, step rail).
  React.useEffect(() => flush, [flush])

  const onChange = (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    const v = e.target.value
    setLocal(v)
    pending.current = v
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, delay)
  }

  return { value: local, onChange, onBlur: flush }
}

type FieldProps<T> = Omit<T, "value" | "onChange" | "defaultValue"> & {
  value: string | undefined
  onValueChange: (v: string) => void
}

export const BufferedTextarea = React.forwardRef<HTMLTextAreaElement, FieldProps<React.ComponentProps<"textarea">>>(
  ({ value, onValueChange, onBlur, ...rest }, ref) => {
    const b = useBufferedText(value, onValueChange)
    return (
      <Textarea
        ref={ref}
        {...rest}
        value={b.value}
        onChange={b.onChange}
        onBlur={(e) => {
          b.onBlur()
          onBlur?.(e)
        }}
      />
    )
  },
)
BufferedTextarea.displayName = "BufferedTextarea"

export const BufferedInput = React.forwardRef<HTMLInputElement, FieldProps<React.ComponentProps<"input">>>(
  ({ value, onValueChange, onBlur, ...rest }, ref) => {
    const b = useBufferedText(value, onValueChange)
    return (
      <Input
        ref={ref}
        {...rest}
        value={b.value}
        onChange={b.onChange}
        onBlur={(e) => {
          b.onBlur()
          onBlur?.(e)
        }}
      />
    )
  },
)
BufferedInput.displayName = "BufferedInput"

export const BufferedTextareaAutosize = React.forwardRef<
  HTMLTextAreaElement,
  FieldProps<React.ComponentProps<typeof TextareaAutosize>>
>(({ value, onValueChange, onBlur, ...rest }, ref) => {
  const b = useBufferedText(value, onValueChange)
  return (
    <TextareaAutosize
      ref={ref}
      {...rest}
      value={b.value}
      onChange={b.onChange}
      onBlur={(e) => {
        b.onBlur()
        onBlur?.(e)
      }}
    />
  )
})
BufferedTextareaAutosize.displayName = "BufferedTextareaAutosize"
