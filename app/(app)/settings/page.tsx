import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { ChevronRight, History, Target } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { VmaSuggestionCard } from "@/components/vma-suggestion-card";
import { getGarminConnection, getPendingSuggestion } from "@/lib/data/activities";
import { getSettings } from "@/lib/data/settings";
import { isDevBypassEnabled } from "@/lib/allowlist";
import { getCurrentUser } from "@/lib/session";
import { GarminCard } from "./garmin-card";
import { SettingsForm } from "./settings-form";
import { SignOutButton } from "./sign-out-button";

export const metadata = { title: "Réglages" };

async function SettingsContent() {
  const user = await getCurrentUser();
  const [s, garmin, suggestion] = await Promise.all([
    getSettings(user.id),
    getGarminConnection(user.id),
    getPendingSuggestion(user.id),
  ]);

  return (
    <>
      <PageHeader title="Réglages" subtitle={user.email} />

      {suggestion ? (
        <VmaSuggestionCard
          id={suggestion.id}
          currentVma={suggestion.currentVma}
          suggestedVma={suggestion.suggestedVma}
          reason={suggestion.reason}
        />
      ) : null}

      <nav className="mb-8 grid gap-2">
        {[
          { href: "/goals", label: "Objectifs et niveaux", icon: Target },
          { href: "/history", label: "Historique", icon: History },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 hover:bg-muted">
            <Icon className="size-5 text-primary" aria-hidden />
            <span className="flex-1 font-medium">{label}</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </Link>
        ))}
      </nav>

      <SettingsForm
        initial={{
          vmaKmh: s.vmaKmh,
          hiitWorkSec: s.hiitWorkSec,
          hiitRestSec: s.hiitRestSec,
          longRunBaseMin: s.longRunBaseMin,
          equipment: s.equipment,
          vmaSplit: s.vmaSplit,
          vmaPyramid: s.vmaPyramid,
          soundOn: s.soundOn,
          voiceOn: s.voiceOn,
          vibrationOn: s.vibrationOn,
          hrMax: s.hrMax,
          timezone: s.timezone,
        }}
      />

      <div className="mt-10">
        <GarminCard
          timeZone={s.timezone}
          state={{
            connected: Boolean(garmin),
            lastSyncAt: garmin?.lastSyncAt?.toISOString() ?? null,
            status: garmin?.status ?? null,
            lastError: garmin?.lastError ?? null,
          }}
        />
      </div>

      {!isDevBypassEnabled() ? (
        <div className="mt-8">
          <SignOutButton />
        </div>
      ) : null}
    </>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
