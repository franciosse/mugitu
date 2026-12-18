import { Badge } from "@/components/ui/badge";
import { PHASE_LABELS, type Phase } from "@/lib/domain/periodization";
import { cn } from "@/lib/utils";

const PHASE_STYLES: Record<Phase, string> = {
  base: "bg-secondary text-secondary-foreground",
  specific: "bg-sky-500/20 text-sky-200",
  peak: "bg-fuchsia-500/20 text-fuchsia-200",
  taper: "bg-emerald-500/20 text-emerald-200",
  race: "bg-primary text-primary-foreground",
  recovery: "bg-teal-500/20 text-teal-200",
};

export function PhaseBadge({ phase, className }: { phase: Phase; className?: string }) {
  return <Badge className={cn(PHASE_STYLES[phase], className)}>{PHASE_LABELS[phase]}</Badge>;
}
