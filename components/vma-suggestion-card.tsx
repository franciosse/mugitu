"use client";

import { Check, TrendingUp, X } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { decideVmaSuggestion } from "@/lib/actions";

const fmt = (v: number) => v.toFixed(1).replace(".", ",");

export function VmaSuggestionCard({
  id,
  currentVma,
  suggestedVma,
  reason,
}: {
  id: string;
  currentVma: number;
  suggestedVma: number;
  reason: string;
}) {
  const [pending, start] = useTransition();
  const decide = (accept: boolean) =>
    start(async () => {
      const res = await decideVmaSuggestion({ id, accept });
      if (!res.ok) toast.error(res.error);
      else toast.success(accept ? `VMA passée à ${fmt(suggestedVma)} km/h` : "Suggestion refusée");
    });

  return (
    <section className="mb-6 rounded-2xl border border-primary/50 bg-primary/10 p-4" aria-label="Suggestion de VMA">
      <h2 className="flex items-center gap-2 font-semibold">
        <TrendingUp className="size-5 text-primary" aria-hidden /> Suggestion : VMA {fmt(currentVma)} → {fmt(suggestedVma)} km/h
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">{reason}</p>
      <p className="mt-1 text-xs text-muted-foreground">Rien ne change tant que tu n&apos;as pas accepté.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="ghost" size="touch" disabled={pending} onClick={() => decide(false)}>
          <X aria-hidden /> Refuser
        </Button>
        <Button size="touch" disabled={pending} onClick={() => decide(true)}>
          <Check aria-hidden /> Accepter
        </Button>
      </div>
    </section>
  );
}
