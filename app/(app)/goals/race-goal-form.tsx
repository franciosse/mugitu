"use client";

import { Plus } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addRaceGoal, type ActionResult } from "@/lib/actions";

const PRESETS = [
  { label: "5 km", km: "5" },
  { label: "10 km", km: "10" },
  { label: "20 km", km: "20" },
  { label: "Semi", km: "21,1" },
  { label: "Marathon", km: "42,195" },
];

export function RaceGoalForm({ minDate }: { minDate: string }) {
  const [open, setOpen] = useState(false);
  const [distance, setDistance] = useState("");
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(addRaceGoal, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success("Objectif ajouté", { description: "Les semaines à venir ont été adaptées." });
      formRef.current?.reset();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the form after a successful submit
      setDistance("");
      setOpen(false);
    } else toast.error(state.error);
  }, [state]);

  if (!open) {
    return (
      <Button variant="outline" size="touch" className="w-full" onClick={() => setOpen(true)}>
        <Plus aria-hidden /> Ajouter un objectif de course
      </Button>
    );
  }

  return (
    <form ref={formRef} action={action} className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <div className="space-y-1">
        <Label htmlFor="race-name">Nom</Label>
        <Input id="race-name" name="name" placeholder="20 km de Paris" className="h-12 text-base" required maxLength={80} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="race-date">Date</Label>
        <Input id="race-date" name="date" type="date" min={minDate} className="h-12 text-base" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="race-distance">Distance (km)</Label>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.km}
              type="button"
              onClick={() => setDistance(p.km)}
              className="h-10 rounded-full border border-border px-3 text-sm hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/15"
              aria-pressed={distance === p.km}
            >
              {p.label}
            </button>
          ))}
        </div>
        <Input
          id="race-distance"
          name="distanceKm"
          inputMode="decimal"
          value={distance}
          onChange={(e) => setDistance(e.target.value)}
          className="h-12 text-base"
          required
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="race-target">Temps visé (optionnel)</Label>
        <Input id="race-target" name="targetTime" placeholder="1:45:00" className="h-12 text-base" />
        <p className="text-xs text-muted-foreground">Sert à calculer ton allure course. Sinon, elle est estimée depuis ta VMA.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="ghost" size="touch" onClick={() => setOpen(false)}>
          Annuler
        </Button>
        <Button type="submit" size="touch" disabled={pending}>
          {pending ? "Ajout…" : "Ajouter"}
        </Button>
      </div>
    </form>
  );
}
