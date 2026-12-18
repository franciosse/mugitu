"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { saveSessionLog } from "@/lib/actions";
import { flushQueue, readQueue } from "@/lib/offline-queue";

/** Sends end-of-session feedback recorded offline as soon as the network is back. */
export function OfflineSync() {
  useEffect(() => {
    let running = false;
    async function flush() {
      if (running || !navigator.onLine || readQueue(localStorage).length === 0) return;
      running = true;
      try {
        const { sent } = await flushQueue(localStorage, async (entry) => {
          // Any server answer is final (a rejected entry would never succeed); network errors throw and are retried.
          await saveSessionLog(entry);
          return true;
        });
        if (sent > 0) toast.success(sent > 1 ? `${sent} séances synchronisées` : "Séance synchronisée");
      } finally {
        running = false;
      }
    }
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, []);
  return null;
}
