import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Range nativo con el aspecto de shadcn/ui (sin dependencia de Radix).
 */
interface SliderProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "onChange" | "value" | "type"
  > {
  value: number;
  onChange?: (value: number) => void;
}

const Slider = React.forwardRef<HTMLInputElement, SliderProps>(
  ({ className, value, onChange, ...props }, ref) => (
    <input
      ref={ref}
      type="range"
      value={value}
      onChange={(event) => onChange?.(Number(event.target.value))}
      className={cn(
        "h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
);
Slider.displayName = "Slider";

export { Slider };
