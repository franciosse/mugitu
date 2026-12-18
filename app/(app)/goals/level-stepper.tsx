"use client";

import { Minus, Plus } from "lucide-react";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setLevel } from "@/lib/actions";

export function LevelStepper({ category, level }: { category: string; level: number }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useOptimistic(level);
  const change = (delta: number) =>
    start(async () => {
      const next = Math.min(5, Math.max(1, value + delta));
      setValue(next);
      const res = await setLevel({ category, level: next });
      if (!res.ok) toast.error(res.error);
    });
  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="icon-touch" onClick={() => change(-1)} disabled={pending || value <= 1} aria-label="Baisser le niveau">
        <Minus />
      </Button>
      <span className="w-14 text-center font-mono text-lg font-bold" aria-live="polite">
        {value}/5
      </span>
      <Button variant="outline" size="icon-touch" onClick={() => change(1)} disabled={pending || value >= 5} aria-label="Monter le niveau">
        <Plus />
      </Button>
    </div>
  );
}
