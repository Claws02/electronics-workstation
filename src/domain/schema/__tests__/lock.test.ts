import { describe, expect, it } from "vitest";
import { fingerprint, stableStringify } from "../fingerprint";
import { buildLock, findLockViolations } from "../lock";
import { validFixture } from "./fixtures";

describe("fingerprint", () => {
  it("ignores object key order but not content", () => {
    expect(stableStringify({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(stableStringify({ a: [2, { c: 4, d: 3 }], b: 1 }));
    expect(fingerprint({ a: 1, b: 2 })).toBe(fingerprint({ b: 2, a: 1 }));
    expect(fingerprint({ a: 1 })).not.toBe(fingerprint({ a: 2 }));
    expect(fingerprint(validFixture())).not.toBe(fingerprint(validFixture({ description: "changed" })));
  });

  it("treats undefined fields as absent", () => {
    expect(fingerprint({ a: 1, b: undefined })).toBe(fingerprint({ a: 1 }));
  });
});

describe("schema lock immutability", () => {
  it("allows unchanged published schemas", () => {
    const lock = buildLock([validFixture()]);
    expect(findLockViolations(lock, [validFixture()])).toEqual([]);
  });

  it("flags an edited published schema", () => {
    const lock = buildLock([validFixture()]);
    const [v] = findLockViolations(lock, [validFixture({ description: "silently edited" })]);
    expect(v.reason).toBe("published_schema_modified");
  });

  it("flags a removed published schema", () => {
    const lock = buildLock([validFixture()]);
    expect(findLockViolations(lock, [])[0].reason).toBe("published_schema_removed");
  });

  it("lets drafts change freely", () => {
    const draft = validFixture({ status: "draft" });
    const lock = buildLock([draft]);
    expect(findLockViolations(lock, [{ ...draft, description: "edited" }])).toEqual([]);
    expect(findLockViolations(lock, [])).toEqual([]);
  });

  it("allows publishing a new version alongside the locked one", () => {
    const lock = buildLock([validFixture()]);
    const v2 = validFixture({ version: "1.1.0", changelog: [{ version: "1.1.0", date: "2026-12-04", summary: "x" }] });
    expect(findLockViolations(lock, [validFixture(), v2])).toEqual([]);
  });
});
