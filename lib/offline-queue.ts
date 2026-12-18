// Offline queue for end-of-session feedback. Storage-agnostic so it can be unit tested.
import type { SessionLogInput } from "@/lib/validation";

export const QUEUE_KEY = "mugitu:pending-logs";

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function readQueue(storage: KeyValueStorage): SessionLogInput[] {
  try {
    const raw = storage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(storage: KeyValueStorage, queue: SessionLogInput[]) {
  storage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

/** Adds (or replaces, one entry per session) a pending log. */
export function enqueue(storage: KeyValueStorage, entry: SessionLogInput): void {
  const queue = readQueue(storage).filter((e) => e.sessionId !== entry.sessionId);
  queue.push(entry);
  write(storage, queue);
}

/**
 * Sends every pending entry. `send` resolves true when the server accepted (or definitively
 * rejected) the entry, false to keep it for a later retry, and throws on network errors.
 */
export async function flushQueue(
  storage: KeyValueStorage,
  send: (entry: SessionLogInput) => Promise<boolean>,
): Promise<{ sent: number; remaining: number }> {
  const queue = readQueue(storage);
  const remaining: SessionLogInput[] = [];
  let sent = 0;
  for (const entry of queue) {
    try {
      if (await send(entry)) sent++;
      else remaining.push(entry);
    } catch {
      remaining.push(entry);
    }
  }
  // Entries enqueued while flushing are kept too.
  const added = readQueue(storage).filter((e) => !queue.some((q) => q.sessionId === e.sessionId));
  write(storage, [...remaining, ...added]);
  return { sent, remaining: remaining.length + added.length };
}
