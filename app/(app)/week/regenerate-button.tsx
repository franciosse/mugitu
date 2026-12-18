"use client";

import { RefreshCw } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { regenerateWeek } from "@/lib/actions";

export function RegenerateWeekButton({ weekKey }: { weekKey: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="touch"
      className="w-full text-muted-foreground"
      disabled={pending}
      onClick={() => {
        if (!confirm("Régénérer cette semaine avec les réglages actuels ?")) return;
        start(async () => {
          const res = await regenerateWeek(weekKey);
          if (res.ok) toast.success("Semaine régénérée");
          else toast.error(res.error);
        });
      }}
    >
      <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden />
      Régénérer la semaine
    </Button>
  );
}
