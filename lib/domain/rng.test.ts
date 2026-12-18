import { describe, expect, it } from "vitest";
import { createRng, hashString, pickOne, shuffle, weekSeed } from "./rng";

describe("rng", () => {
  it("is deterministic for a given seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 5 }, a);
    expect(seqA).toEqual(Array.from({ length: 5 }, b));
    seqA.forEach((x) => expect(x >= 0 && x < 1).toBe(true));
    expect(Array.from({ length: 5 }, createRng(43))).not.toEqual(seqA);
  });

  it("hashes strings and derives week seeds", () => {
    expect(hashString("abc")).toBe(hashString("abc"));
    expect(hashString("abc")).not.toBe(hashString("abd"));
    expect(weekSeed("u", 2026, 1)).not.toBe(weekSeed("u", 2026, 2));
  });

  it("picks and shuffles deterministically", () => {
    expect(() => pickOne(createRng(1), [])).toThrow();
    expect(pickOne(createRng(1), ["x"])).toBe("x");
    const items = [1, 2, 3, 4, 5, 6];
    const s = shuffle(createRng(7), items);
    expect([...s].sort()).toEqual(items);
    expect(shuffle(createRng(7), items)).toEqual(s);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
