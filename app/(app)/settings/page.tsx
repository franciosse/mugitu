import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { ChevronRight, History, Target, Watch } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { getSettings } from "@/lib/data/settings";
import { isDevBypassEnabled } from "@/lib/allowlist";
import { getCurrentUser } from "@/lib/session";
import { SettingsForm } from "./settings-form";
import { SignOutButton } from "./sign-out-button";

export const metadata = { title: "Réglages" };

async function SettingsContent() {
  const user = await getCurrentUser();
  const s = await getSettings(user.id);

  return (
    <>
      <PageHeader title="Réglages" subtitle={user.email} />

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
          timezone: s.timezone,
        }}
      />

      <section className="mt-10 rounded-2xl border border-dashed border-border p-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <Watch className="size-5" aria-hidden /> Garmin
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Import des activités et suggestion d&apos;ajustement de VMA : prévu en phase 2. En attendant, saisis le réalisé à la main depuis chaque séance de course.
        </p>
      </section>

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
