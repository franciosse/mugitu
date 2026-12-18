import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { AlertTriangle, ArrowLeft, Wind } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { getExerciseLibrary } from "@/lib/data/exercises";
import { CATEGORY_LABELS, EQUIPMENT_LABELS, GOAL_LABELS } from "@/lib/domain/types";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Exercice" };

async function ExerciseContent({ params }: PageProps<"/exercises/[slug]">) {
  await getCurrentUser();
  const { slug } = await params;
  const list = await getExerciseLibrary();
  const e = list.find((x) => x.slug === slug);
  if (!e) notFound();
  const equipment = e.equipment.filter((q) => q !== "none");

  return (
    <>
      <Link href="/exercises" className="mb-3 inline-flex min-h-12 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Exercices
      </Link>
      <PageHeader title={e.name} />
      <div className="mb-6 flex flex-wrap gap-2">
        <Badge variant="secondary">{CATEGORY_LABELS[e.category]}</Badge>
        <Badge variant="outline">Niveau {e.level}/5</Badge>
        {e.unilateral ? <Badge variant="outline">Unilatéral</Badge> : null}
        {e.goals.map((g) => (
          <Badge key={g}>{GOAL_LABELS[g]}</Badge>
        ))}
      </div>

      {e.mediaUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={e.mediaUrl} alt="" className="mb-6 w-full rounded-2xl" />
      ) : null}

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold">Consignes</h2>
        <ul className="space-y-2">
          {e.cues.map((c) => (
            <li key={c} className="rounded-xl border border-border bg-card p-3 text-lg">
              {c}
            </li>
          ))}
        </ul>
      </section>

      <section className="mb-6 flex items-start gap-3 rounded-xl bg-sky-500/10 p-4 text-sky-100">
        <Wind className="mt-1 size-5 shrink-0" aria-hidden />
        <div>
          <h2 className="font-semibold">Respiration</h2>
          <p>{e.breathing}</p>
        </div>
      </section>

      <section className="mb-6">
        <h2 className="mb-2 text-lg font-semibold">Matériel</h2>
        <p className="text-muted-foreground">{equipment.length ? equipment.map((q) => EQUIPMENT_LABELS[q]).join(", ") : "Aucun"}</p>
      </section>

      {e.contraindications ? (
        <section className="flex items-start gap-3 rounded-xl bg-amber-500/10 p-4 text-amber-100">
          <AlertTriangle className="mt-1 size-5 shrink-0" aria-hidden />
          <p>{e.contraindications}</p>
        </section>
      ) : null}
    </>
  );
}

export default function ExercisePage(props: PageProps<"/exercises/[slug]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExerciseContent {...props} />
    </Suspense>
  );
}
