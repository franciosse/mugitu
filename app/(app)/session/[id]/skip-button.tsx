"use client";

import { CircleSlash, Undo2 } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setSessionStatus } from "@/lib/actions";

export function SkipButton({ sessionId, skipped }: { sessionId: string; skipped: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="touch"
      className="w-full"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await setSessionStatus({ sessionId, status: skipped ? "planned" : "skipped" });
          if (!res.ok) toast.error(res.error);
        })
      }
    >
      {skipped ? <Undo2 aria-hidden /> : <CircleSlash aria-hidden />}
      {skipped ? "Remettre" : "Sauter"}
    </Button>
  );
}
