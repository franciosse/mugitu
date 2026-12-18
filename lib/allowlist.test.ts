import { describe, expect, it } from "vitest";
import { isDevBypassEnabled, isEmailAllowed, parseAllowlist } from "./allowlist";

describe("allowlist", () => {
  it("parses a comma separated list, case-insensitively", () => {
    expect(parseAllowlist(" A@x.fr, b@y.fr ;c@z.fr ")).toEqual(["a@x.fr", "b@y.fr", "c@z.fr"]);
    expect(parseAllowlist(undefined)).toEqual([]);
  });

  it("allows only listed emails", () => {
    expect(isEmailAllowed("A@x.fr", "a@x.fr,b@y.fr")).toBe(true);
    expect(isEmailAllowed("evil@x.fr", "a@x.fr")).toBe(false);
    expect(isEmailAllowed("a@x.fr", "")).toBe(false);
    expect(isEmailAllowed(null, "a@x.fr")).toBe(false);
  });

  it("never enables the dev bypass in production", () => {
    expect(isDevBypassEnabled({ NODE_ENV: "development", DEV_AUTH_BYPASS: "true" })).toBe(true);
    expect(isDevBypassEnabled({ NODE_ENV: "production", DEV_AUTH_BYPASS: "true" })).toBe(false);
    expect(isDevBypassEnabled({ NODE_ENV: "development" })).toBe(false);
  });
});
