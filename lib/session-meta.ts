import { Dumbbell, Footprints, Mountain, Route, Sparkles, Timer, Trophy } from "lucide-react";
import type { SessionType } from "@/lib/domain/types";

export const SESSION_ICONS: Record<SessionType, typeof Dumbbell> = {
  STRENGTH_UPPER_A: Dumbbell,
  STRENGTH_UPPER_B: Dumbbell,
  RUN_VMA: Timer,
  RUN_RECOVERY_CORE: Footprints,
  RUN_HILLS: Mountain,
  REST_MOBILITY: Sparkles,
  RUN_LONG: Route,
  RACE: Trophy,
};

