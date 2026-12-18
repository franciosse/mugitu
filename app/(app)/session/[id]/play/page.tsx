import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Player } from "@/components/player/player";
import { alternativesFor, getSessionDetail, playerData, ratableItems } from "@/lib/data/sessions";
import { getLevels, getSettings } from "@/lib/data/settings";
import { isRunSession, SESSION_TYPE_LABELS } from "@/lib/domain/types";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Mode séance" };

async function PlayContent({ params }: PageProps<"/session/[id]/play">) {
  const { id } = await params;
  const user = await getCurrentUser();
  const [detail, settings, { levels }] = await Promise.all([
    getSessionDetail(user.id, id),
    getSettings(user.id),
    getLevels(user.id),
  ]);
  if (!detail) notFound();

  const alternatives = alternativesFor(detail, { equipment: settings.equipment, levels });
  const { steps, exercises } = playerData(detail, alternatives);
  if (steps.length === 0) notFound();

  return (
    <Player
      sessionId={detail.id}
      title={SESSION_TYPE_LABELS[detail.sessionType]}
      steps={steps}
      exercises={exercises}
      alternatives={alternatives}
      ratableItems={ratableItems(detail)}
      isRun={isRunSession(detail.sessionType)}
      vmaKmh={settings.vmaKmh}
      settings={{ soundOn: settings.soundOn, voiceOn: settings.voiceOn, vibrationOn: settings.vibrationOn }}
    />
  );
}

export default function PlayPage(props: PageProps<"/session/[id]/play">) {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-background" />}>
      <PlayContent {...props} />
    </Suspense>
  );
}
