"use client"

// FIX-12: a text box for the submit form that keeps what is typed in its own
// state while it has focus. On live ES2 (1 Dec) a typed letter was sometimes
// put back by React from the form's shared value before that value had caught
// up, so letters dropped on form steps 3 and 4. Here the box shows its own
// copy while you type, sends every change up as before, and takes the shared
// value again only when it is not being typed in (an AI draft, "Start a new
// form", a reload).

import * as React from "react"
import { Textarea } from "@/components/ui/textarea"

type Props = Omit<React.ComponentProps<"textarea">, "value"> & { value?: string | null }

export const FormTextarea = React.forwardRef<HTMLTextAreaElement, Props>(function FormTextarea(
  { value, onChange, onFocus, onBlur, ...rest },
  ref,
) {
  const outside = value ?? ""
  const [local, setLocal] = React.useState(outside)
  const typing = React.useRef(false)

  React.useEffect(() => {
    if (!typing.current) setLocal(outside)
  }, [outside])

  return (
    <Textarea
      {...rest}
      ref={ref}
      value={local}
      onFocus={(e) => {
        typing.current = true
        onFocus?.(e)
      }}
      onBlur={(e) => {
        typing.current = false
        onBlur?.(e)
      }}
      onChange={(e) => {
        setLocal(e.target.value)
        onChange?.(e)
      }}
    />
  )
})
