"use client";

import { Check } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { toggleMilestone } from "@/lib/actions";
import { cn } from "@/lib/utils";

export function MilestoneToggle({
  milestoneKey,
  label,
  detail,
  achieved,
}: {
  milestoneKey: string;
  label: string;
  detail: string;
  achieved: boolean;
}) {
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(achieved);
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={optimistic}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          const res = await toggleMilestone({ key: milestoneKey, achieved: !optimistic });
          if (!res.ok) toast.error(res.error);
        })
      }
      className={cn(
        "flex min-h-16 w-full items-center gap-4 rounded-xl border px-4 py-3 text-left transition-colors",
        optimistic ? "border-emerald-500/40 bg-emerald-500/10" : "border-border bg-card hover:bg-muted",
      )}
    >
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full border-2",
          optimistic ? "border-emerald-400 bg-emerald-500 text-black" : "border-muted-foreground",
        )}
      >
        {optimistic ? <Check className="size-5" aria-hidden /> : null}
      </span>
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-muted-foreground">{detail}</span>
      </span>
    </button>
  );
}
