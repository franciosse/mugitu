import { CircleCheck, CircleDashed, CircleSlash } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { SessionStatus } from "@/lib/db/schema";

export function SessionStatusBadge({ status, optional }: { status: SessionStatus; optional?: boolean }) {
  if (status === "done")
    return (
      <Badge className="gap-1 bg-emerald-500/15 text-emerald-300">
        <CircleCheck className="size-3.5" aria-hidden /> Fait
      </Badge>
    );
  if (status === "skipped")
    return (
      <Badge variant="secondary" className="gap-1">
        <CircleSlash className="size-3.5" aria-hidden /> Sautée
      </Badge>
    );
  return (
    <Badge variant="outline" className="gap-1">
      <CircleDashed className="size-3.5" aria-hidden /> {optional ? "Optionnel" : "À faire"}
    </Badge>
  );
}
