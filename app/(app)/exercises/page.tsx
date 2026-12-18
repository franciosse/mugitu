import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { getExerciseLibrary } from "@/lib/data/exercises";
import { CATEGORIES, CATEGORY_LABELS, GOAL_LABELS, GOALS, type Category, type Goal } from "@/lib/domain/types";
import { getCurrentUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "Exercices" };

function FilterChip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border hover:bg-muted",
      )}
    >
      {children}
    </Link>
  );
}

async function ExercisesContent({ searchParams }: PageProps<"/exercises">) {
  await getCurrentUser();
  const { goal, category } = await searchParams;
  const g = GOALS.includes(goal as Goal) ? (goal as Goal) : null;
  const c = CATEGORIES.includes(category as Category) ? (category as Category) : null;
  const all = await getExerciseLibrary();
  const list = all.filter((e) => (!g || e.goals.includes(g)) && (!c || e.category === c));
  const categories = CATEGORIES.filter((cat) => all.some((e) => e.category === cat && (!g || e.goals.includes(g))));
  const href = (next: { goal?: string | null; category?: string | null }) => {
    const p = new URLSearchParams();
    const ng = next.goal === undefined ? g : next.goal;
    const nc = next.category === undefined ? c : next.category;
    if (ng) p.set("goal", ng);
    if (nc) p.set("category", nc);
    const s = p.toString();
    return s ? `/exercises?${s}` : "/exercises";
  };

  return (
    <>
      <PageHeader title="Exercices" subtitle={`${list.length} exercice${list.length > 1 ? "s" : ""} sur ${all.length}`} />

      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Filtrer par objectif">
        <FilterChip href={href({ goal: null, category: null })} active={!g}>
          Tous
        </FilterChip>
        {GOALS.map((goalKey) => (
          <FilterChip key={goalKey} href={href({ goal: goalKey, category: null })} active={g === goalKey}>
            {GOAL_LABELS[goalKey]}
          </FilterChip>
        ))}
      </div>
      <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Filtrer par catégorie">
        <FilterChip href={href({ category: null })} active={!c}>
          Toutes catégories
        </FilterChip>
        {categories.map((cat) => (
          <FilterChip key={cat} href={href({ category: cat })} active={c === cat}>
            {CATEGORY_LABELS[cat]}
          </FilterChip>
        ))}
      </div>

      <ul className="space-y-2">
        {list.map((e) => (
          <li key={e.id}>
            <Link
              href={`/exercises/${e.slug}`}
              className="flex min-h-16 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 hover:bg-muted"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{e.name}</span>
                <span className="mt-1 flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{CATEGORY_LABELS[e.category]}</Badge>
                  <Badge variant="outline">Niv. {e.level}</Badge>
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function ExercisesPage(props: PageProps<"/exercises">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExercisesContent {...props} />
    </Suspense>
  );
}
