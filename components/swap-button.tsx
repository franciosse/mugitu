"use client";

import { Repeat } from "lucide-react";
import { cloneElement, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { swapExercise } from "@/lib/actions";
import type { ExerciseCard } from "@/lib/data/sessions";

export function SwapButton({
  itemId,
  currentName,
  alternatives,
  onSwapped,
  trigger,
}: {
  itemId: string;
  currentName: string;
  alternatives: ExerciseCard[];
  onSwapped?: (exercise: ExerciseCard) => void;
  trigger?: React.ReactElement<{ onClick?: () => void }>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  function choose(ex: ExerciseCard) {
    start(async () => {
      try {
        const res = await swapExercise({ itemId, exerciseId: ex.id });
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
      } catch {
        // Offline in the Player: keep the local swap only.
        if (!onSwapped) {
          toast.error("Impossible de changer l'exercice hors ligne");
          return;
        }
      }
      onSwapped?.(ex);
      setOpen(false);
      toast.success(`Remplacé par ${ex.name}`);
    });
  }

  const triggerElement = trigger ?? (
    <Button variant="ghost" size="icon-touch" aria-label={`Changer ${currentName}`}>
      <Repeat aria-hidden />
    </Button>
  );

  // The dialog is only mounted once opened: Base UI generates random ids, which must not run
  // during server prerendering (Cache Components).
  return (
    <>
      {cloneElement(triggerElement, { onClick: () => setOpen(true) })}
      {open ? (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Changer d&apos;exercice</DialogTitle>
              <DialogDescription>Remplacer « {currentName} » par :</DialogDescription>
            </DialogHeader>
            <ul className="grid gap-2">
              {alternatives.map((ex) => (
                <li key={ex.id}>
                  <Button
                    variant="outline"
                    size="touch"
                    className="h-auto min-h-14 w-full flex-col items-start gap-0.5 py-3 text-left whitespace-normal"
                    disabled={pending}
                    onClick={() => choose(ex)}
                  >
                    <span className="font-semibold">{ex.name}</span>
                    <span className="text-xs text-muted-foreground">
                      Niveau {ex.level}
                      {ex.unilateral ? " · unilatéral" : ""}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
