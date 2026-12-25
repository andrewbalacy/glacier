"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "cn";

function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border bg-muted transition-colors outline-none data-[checked]:border-glacier-end/50 data-[checked]:bg-glacier-end/80 focus-visible:ring-2 focus-visible:ring-ring/50",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="block size-3.5 translate-x-0.5 rounded-full bg-foreground transition-transform data-[checked]:translate-x-[18px] data-[checked]:bg-background"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
