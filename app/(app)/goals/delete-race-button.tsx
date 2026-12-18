"use client";

import { Trash2 } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteRaceGoal } from "@/lib/actions";

export function DeleteRaceButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon-touch"
      aria-label={`Supprimer ${name}`}
      disabled={pending}
      onClick={() => {
        if (!confirm(`Supprimer l'objectif « ${name} » ? Les semaines à venir non entamées seront recalculées.`)) return;
        start(async () => {
          const res = await deleteRaceGoal(id);
          if (res.ok) toast.success("Objectif supprimé");
          else toast.error(res.error);
        });
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
