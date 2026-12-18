"use client";

import { Save } from "lucide-react";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateSettings, type ActionResult } from "@/lib/actions";
import { paceTarget } from "@/lib/domain/pace";
import { EQUIPMENT, EQUIPMENT_LABELS, type Equipment } from "@/lib/domain/types";

export interface SettingsValues {
  vmaKmh: number;
  hiitWorkSec: number;
  hiitRestSec: number;
  longRunBaseMin: number;
  equipment: Equipment[];
  vmaSplit: boolean;
  vmaPyramid: boolean;
  soundOn: boolean;
  voiceOn: boolean;
  vibrationOn: boolean;
  hrMax: number | null;
  timezone: string;
}

function SwitchRow({ name, label, hint, defaultChecked }: { name: string; label: string; hint?: string; defaultChecked: boolean }) {
  return (
    <label className="flex min-h-14 items-center justify-between gap-4 rounded-xl border border-border bg-card px-4 py-2">
      <span>
        <span className="block font-medium">{label}</span>
        {hint ? <span className="block text-sm text-muted-foreground">{hint}</span> : null}
      </span>
      <Switch name={name} defaultChecked={defaultChecked} value="on" className="mr-2 scale-150" />
    </label>
  );
}

export function SettingsForm({ initial }: { initial: SettingsValues }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(updateSettings, null);

  useEffect(() => {
    if (!state) return;
    if (state.ok) toast.success("Réglages enregistrés", { description: "Les semaines déjà générées gardent leurs durées : régénère-les si besoin." });
    else toast.error(state.error);
  }, [state]);

  const vmaPace = paceTarget(initial.vmaKmh, { pctMin: 1, pctMax: 1 });

  return (
    <form action={action} className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Course</h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="vmaKmh">VMA (km/h)</Label>
            <Input id="vmaKmh" name="vmaKmh" type="number" step="0.1" min="8" max="30" defaultValue={initial.vmaKmh} className="h-12 text-lg" required />
            <p className="text-xs text-muted-foreground">100 % VMA = {vmaPace.paceLabel}</p>
          </div>
          <div className="space-y-1">
            <Label htmlFor="longRunBaseMin">Sortie longue (min)</Label>
            <Input id="longRunBaseMin" name="longRunBaseMin" type="number" min="20" max="240" defaultValue={initial.longRunBaseMin} className="h-12 text-lg" required />
            <p className="text-xs text-muted-foreground">Durée de base du cycle</p>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="hrMax">FC max (optionnel)</Label>
          <Input id="hrMax" name="hrMax" type="number" min="120" max="230" defaultValue={initial.hrMax ?? ""} className="h-12 text-lg" />
          <p className="text-xs text-muted-foreground">Sert à vérifier que la FC reste maîtrisée avant de suggérer une hausse de VMA.</p>
        </div>
        <SwitchRow name="vmaSplit" label="VMA en 2 × 10 min" hint="Récup de 2–3 min entre les deux blocs" defaultChecked={initial.vmaSplit} />
        <SwitchRow name="vmaPyramid" label="Format pyramide" hint="5 min de 15/15, 30/30, 45/45 et 1/1 dans la même séance" defaultChecked={initial.vmaPyramid} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">HIIT par défaut</h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label htmlFor="hiitWorkSec">Effort (s)</Label>
            <Input id="hiitWorkSec" name="hiitWorkSec" type="number" min="10" max="120" defaultValue={initial.hiitWorkSec} className="h-12 text-lg" required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="hiitRestSec">Repos (s)</Label>
            <Input id="hiitRestSec" name="hiitRestSec" type="number" min="5" max="120" defaultValue={initial.hiitRestSec} className="h-12 text-lg" required />
          </div>
        </div>
      </section>

      <fieldset className="space-y-3">
        <legend className="mb-3 text-lg font-semibold">Matériel disponible</legend>
        <div className="grid grid-cols-2 gap-2">
          {EQUIPMENT.filter((e) => e !== "none").map((e) => (
            <label key={e} className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-card px-4 has-checked:border-primary has-checked:bg-primary/10">
              <input type="checkbox" name="equipment" value={e} defaultChecked={initial.equipment.includes(e)} className="size-5 accent-[var(--primary)]" />
              {EQUIPMENT_LABELS[e]}
            </label>
          ))}
        </div>
      </fieldset>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Mode séance</h2>
        <SwitchRow name="soundOn" label="Bips" hint="3-2-1 et changement de phase" defaultChecked={initial.soundOn} />
        <SwitchRow name="voiceOn" label="Annonce vocale" hint="Nom de l'exercice, en français" defaultChecked={initial.voiceOn} />
        <SwitchRow name="vibrationOn" label="Vibration" hint="Si le téléphone le permet" defaultChecked={initial.vibrationOn} />
      </section>

      <section className="space-y-1">
        <Label htmlFor="timezone">Fuseau horaire</Label>
        <Input id="timezone" name="timezone" defaultValue={initial.timezone} className="h-12" required />
      </section>

      <Button type="submit" size="xl" className="w-full" disabled={pending}>
        <Save aria-hidden /> {pending ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </form>
  );
}
