"use client";

import { useId, useState } from "react";
import { Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function InfoTooltip({ label = "Methodology", children }: { label?: string; children: React.ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <Tooltip triggerId={id} open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        id={id}
        aria-describedby={open ? `${id}-tip` : undefined}
        className="inline-flex size-6 -m-1 shrink-0 cursor-help rounded-full focus-visible:ring-2 focus-visible:ring-glacier-mid items-center justify-center text-muted-foreground/90 hover:text-foreground focus-visible:text-foreground"
        aria-label={`About ${label}`}
        closeOnClick={false}
        onClick={() => setOpen(true)}
      >
        <Info className="size-3.5" strokeWidth={1.75} />
      </TooltipTrigger>
      <TooltipContent id={`${id}-tip`} role="tooltip" className="max-w-[min(17rem,90vw)] px-3 py-2 text-xs leading-relaxed">{children}</TooltipContent>
    </Tooltip>
  );
}
