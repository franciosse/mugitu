import { Suspense } from "react";
import { PageSkeleton } from "@/components/page-skeleton";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FeedbackForm } from "@/components/feedback-form";
import { PageHeader } from "@/components/page-header";
import { getSessionDetail, ratableItems } from "@/lib/data/sessions";
import { shortDateLabel, weekdayLabel } from "@/lib/domain/dates";
import { isRunSession, SESSION_TYPE_LABELS } from "@/lib/domain/types";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Fin de séance" };

async function LogContent({ params }: PageProps<"/session/[id]/log">) {
  const { id } = await params;
  const user = await getCurrentUser();
  const detail = await getSessionDetail(user.id, id);
  if (!detail) notFound();
  const log = detail.log;

  return (
    <>
      <Link href={`/session/${id}`} className="mb-3 inline-flex min-h-12 items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Retour à la séance
      </Link>
      <PageHeader
        title="Comment ça s'est passé ?"
        subtitle={
          <span className="inline-block first-letter:uppercase">
            {SESSION_TYPE_LABELS[detail.sessionType]} · {weekdayLabel(detail.date)} {shortDateLabel(detail.date)}
          </span>
        }
      />
      <FeedbackForm
        sessionId={id}
        items={ratableItems(detail)}
        isRun={isRunSession(detail.sessionType)}
        initial={
          log
            ? {
                rpe: log.rpe,
                notes: log.notes,
                durationSec: log.durationSec,
                distanceM: log.distanceM,
                avgHr: log.avgHr,
                ratings: Object.fromEntries(log.feedback.map((f) => [f.sessionItemId, f.rating])),
              }
            : undefined
        }
      />
    </>
  );
}

export default function LogPage(props: PageProps<"/session/[id]/log">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <LogContent {...props} />
    </Suspense>
  );
}
