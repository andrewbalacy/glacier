"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";

export function RefreshSnapshot() {
  const router = useRouter();
  const [pending,start] = useTransition();
  return <button className="ice-link" disabled={pending} onClick={()=>start(()=>router.refresh())}>
    <RefreshCw className={pending ? "motion-safe:animate-spin" : ""} size={15}/>
    {pending ? "Refreshing" : "Refresh"}
  </button>;
}
