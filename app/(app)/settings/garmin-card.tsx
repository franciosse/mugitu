"use client";

import { ExternalLink, Link2Off, RefreshCw, Watch } from "lucide-react";
import { useActionState, useEffect, useTransition } from "react";
import { toast } from "sonner";
import { FitUpload } from "@/components/fit-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { disconnectGarminAction, saveGarminKey, syncGarminNow, type ActionResult } from "@/lib/actions";

export interface GarminState {
  connected: boolean;
  lastSyncAt: string | null;
  status: "ok" | "error" | null;
  lastError: string | null;
}

export function GarminCard({ state, timeZone }: { state: GarminState; timeZone: string }) {
  const [saveState, save, saving] = useActionState<ActionResult | null, FormData>(saveGarminKey, null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!saveState) return;
    if (saveState.ok) toast.success("Garmin connecté", { description: "Lance une synchronisation pour importer tes courses." });
    else toast.error(saveState.error);
  }, [saveState]);

  const lastSync = state.lastSyncAt
    ? new Intl.DateTimeFormat("fr-FR", { timeZone, dateStyle: "short", timeStyle: "short" }).format(new Date(state.lastSyncAt))
    : null;

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Watch className="size-5 text-primary" aria-hidden /> Garmin
      </h2>

      {state.connected ? (
        <>
          <p className="text-sm">
            Connecté{lastSync ? ` · dernière synchro ${lastSync}` : " · jamais synchronisé"}. Synchro automatique chaque matin.
          </p>
          {state.status === "error" && state.lastError ? (
            <p role="alert" className="rounded-lg bg-destructive/15 p-3 text-sm text-destructive">
              {state.lastError}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="touch"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await syncGarminNow();
                  if (res.ok) toast.success(res.data);
                  else toast.error(res.error);
                })
              }
            >
              <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden /> Synchroniser
            </Button>
            <Button
              variant="ghost"
              size="touch"
              disabled={pending}
              onClick={() => {
                if (!confirm("Déconnecter Garmin ? La clé enregistrée sera supprimée (les activités importées restent).")) return;
                start(async () => {
                  await disconnectGarminAction();
                  toast.success("Garmin déconnecté");
                });
              }}
            >
              <Link2Off aria-hidden /> Déconnecter
            </Button>
          </div>
        </>
      ) : null}

      <form action={save} className="space-y-2">
        <Label htmlFor="apiKey">{state.connected ? "Remplacer la clé API" : "Clé API personnelle Garmin"}</Label>
        <Input
          id="apiKey"
          name="apiKey"
          type="password"
          autoComplete="off"
          placeholder="Colle ta clé ici"
          className="h-12 text-base"
          required
        />
        <p className="text-xs text-muted-foreground">
          Crée-la dans Garmin Connect (accès en lecture seule à tes propres données). Elle est chiffrée avant d&apos;être
          enregistrée.{" "}
          <a
            href="https://connect.garmin.com/app/settings/personalApiToken"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 underline"
          >
            Créer une clé <ExternalLink className="size-3" aria-hidden />
          </a>
        </p>
        <Button type="submit" variant={state.connected ? "outline" : "default"} size="touch" className="w-full" disabled={saving}>
          {saving ? "Vérification…" : state.connected ? "Enregistrer la nouvelle clé" : "Connecter Garmin"}
        </Button>
      </form>

      <div className="border-t border-border pt-4">
        <p className="mb-2 text-sm text-muted-foreground">Sans clé API : exporte le fichier original d&apos;une activité dans Garmin Connect, puis :</p>
        <FitUpload />
      </div>
    </section>
  );
}
