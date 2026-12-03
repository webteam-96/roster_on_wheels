import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-11 w-full rounded-[12px] px-3.5 py-2 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground border border-(--color-border-emphasized) bg-(--color-background-surface) text-sm text-(--color-text-primary) transition-[border-color] placeholder:text-(--color-text-secondary) focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
