"use client";

import { Upload } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { uploadActivity, type ActionResult } from "@/lib/actions";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

/** Manual .FIT import (from Garmin Connect "Exporter le fichier original", or any watch). */
export function FitUpload({ sessionId, label = "Importer un fichier .FIT" }: { sessionId?: string; label?: string }) {
  const [state, action, pending] = useActionState<ActionResult<string> | null, FormData>(uploadActivity, null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state) return;
    if (state.ok) toast.success(state.data);
    else toast.error(state.error);
    formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action}>
      {sessionId ? <input type="hidden" name="sessionId" value={sessionId} /> : null}
      <label className={cn(buttonVariants({ variant: "outline", size: "touch" }), "w-full cursor-pointer", pending && "opacity-60")}>
        <Upload aria-hidden /> {pending ? "Import…" : label}
        <input
          type="file"
          name="file"
          accept=".fit,.FIT,.zip,application/zip,application/octet-stream"
          className="sr-only"
          disabled={pending}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
        />
      </label>
    </form>
  );
}
