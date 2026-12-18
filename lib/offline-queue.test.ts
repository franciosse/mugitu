import { describe, expect, it } from "vitest";
import { enqueue, flushQueue, QUEUE_KEY, readQueue, type KeyValueStorage } from "./offline-queue";

function memory(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

const a = { sessionId: "a", rpe: 5 };
const b = { sessionId: "b", rpe: 7 };

describe("offline queue", () => {
  it("enqueues one entry per session", () => {
    const s = memory();
    enqueue(s, a);
    enqueue(s, b);
    enqueue(s, { ...a, rpe: 9 });
    expect(readQueue(s)).toEqual([b, { sessionId: "a", rpe: 9 }]);
  });

  it("survives corrupted storage", () => {
    const s = memory();
    s.setItem(QUEUE_KEY, "{oops");
    expect(readQueue(s)).toEqual([]);
    s.setItem(QUEUE_KEY, '{"not":"array"}');
    expect(readQueue(s)).toEqual([]);
  });

  it("flushes entries and keeps the failed ones", async () => {
    const s = memory();
    enqueue(s, a);
    enqueue(s, b);
    const result = await flushQueue(s, async (e) => {
      if (e.sessionId === "a") throw new Error("network");
      return true;
    });
    expect(result).toEqual({ sent: 1, remaining: 1 });
    expect(readQueue(s)).toEqual([a]);
    expect(await flushQueue(s, async () => true)).toEqual({ sent: 1, remaining: 0 });
    expect(readQueue(s)).toEqual([]);
  });

  it("keeps entries when send asks for a retry", async () => {
    const s = memory();
    enqueue(s, a);
    expect(await flushQueue(s, async () => false)).toEqual({ sent: 0, remaining: 1 });
  });
});
