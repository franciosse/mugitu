import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, MissingEncryptionKeyError } from "./crypto";

const key = randomBytes(32).toString("base64");

describe("secret encryption", () => {
  it("round-trips and never stores the plain value", () => {
    const enc = encryptSecret("garmin-key-123", key);
    expect(enc).not.toContain("garmin-key-123");
    expect(enc.startsWith("v1.")).toBe(true);
    expect(decryptSecret(enc, key)).toBe("garmin-key-123");
    expect(encryptSecret("x", key)).not.toBe(encryptSecret("x", key)); // random IV
  });

  it("detects tampering and wrong keys", () => {
    const enc = encryptSecret("secret", key);
    const parts = enc.split(".");
    parts[3] = Buffer.from("tampered").toString("base64url");
    expect(() => decryptSecret(parts.join("."), key)).toThrow();
    expect(() => decryptSecret(enc, randomBytes(32).toString("base64"))).toThrow();
  });

  it("requires a 32-byte key", () => {
    expect(() => encryptSecret("x", "short")).toThrow(MissingEncryptionKeyError);
    expect(() => encryptSecret("x", "")).toThrow(MissingEncryptionKeyError);
  });
});
