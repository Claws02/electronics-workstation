import { describe, expect, it } from "vitest";
import { buildCatalog } from "../../data/catalog";
import { makeDecision, setDecision } from "../../domain/design/decisions";
import { createProject, toggleShortlist } from "../../domain/design/projects";
import { activeRequirements } from "../../domain/design/selection";
import { schemaRegistry } from "../../domain/schema";
import type { UserPartInput } from "../../domain/userParts";
import { applyBackup, backupFileName, makeBackup, parseBackup } from "../state/backup";
import { emptyState, parsePersisted, type PersistedState } from "../state/persist";

const T0 = "2026-12-01T00:00:00.000Z";
const T1 = "2026-12-02T00:00:00.000Z";
const schema = schemaRegistry.latest("dc-dc-converter")!;

const part = (id: string, updatedAt = T0, mpn = "AC5V3"): UserPartInput => ({
  id, categoryId: "dc-dc-converter", manufacturer: "Acme", manufacturerPartNumber: mpn, datasheetUrl: "https://example.com/ds.pdf",
  specs: { i_out: [{ text: "3 A", qualifier: "rated" }] }, createdAt: T0, updatedAt
});

function stateWithDecision(): PersistedState {
  const up = part("u1");
  const record = buildCatalog([up]).components.find((c) => c.id === "u1")!;
  let p = toggleShortlist(createProject("logger", undefined, T0, "p1"), "u1", "power", T0);
  p = setDecision(p, makeDecision({ id: "d1", subsystemId: "power", component: record, requirements: activeRequirements(schema, {}).requirements, schema, note: "ok", now: T0 }));
  return { ...emptyState(), projects: [p], userParts: [up], compareIds: ["u1"], categoryRequirements: { "dc-dc-converter": activeRequirements(schema, {}).requirements } };
}

describe("backup file", () => {
  it("round-trips everything, decisions included", () => {
    const s = stateWithDecision();
    const parsed = parseBackup(JSON.stringify(makeBackup(s, T1)));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.warnings).toEqual([]);
    expect(parsed.counts).toEqual({ projects: 1, userParts: 1, requirementSets: 1, compareIds: 1, decisions: 1 });
    expect(applyBackup(emptyState(), parsed.backup, "replace").state).toEqual(s);
  });

  it("names the file by date", () => {
    expect(backupFileName(new Date(T1))).toBe("circuit-workstation-backup-2026-12-02.json");
  });

  it("refuses files that are not backups, or from a newer format", () => {
    expect(parseBackup("nope")).toMatchObject({ ok: false });
    expect(parseBackup(JSON.stringify({ format: "other" }))).toMatchObject({ ok: false });
    expect(parseBackup(JSON.stringify({ ...makeBackup(emptyState()), version: 2 }))).toMatchObject({ ok: false, error: expect.stringMatching(/version 2/) });
    expect(parseBackup(JSON.stringify({ ...makeBackup(emptyState()), contractVersion: "2.0.0" }))).toMatchObject({ ok: false });
  });

  it("applies the same validation as saved state and reports what it skipped", () => {
    const b = makeBackup(stateWithDecision());
    const tampered = { ...b, data: { ...b.data, projects: [...b.data.projects, { id: 3 }], userParts: [...b.data.userParts, { id: "x" }, part("u2", T0, "BAD")] } };
    (tampered.data.userParts[2] as UserPartInput).specs = { i_out: [{ text: "3 V", qualifier: "rated" }] };
    const parsed = parseBackup(JSON.stringify(tampered));
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.counts.projects).toBe(1);
    expect(parsed.warnings.join(" ")).toMatch(/1 saved project.*1 entered part\(s\) were damaged.*BAD/s);
  });

  it("drops a malformed decision but keeps its project", () => {
    const s = stateWithDecision();
    const raw = JSON.parse(JSON.stringify(s));
    raw.projects[0].decisions.power.checks = "nope";
    expect(parsePersisted(JSON.stringify(raw)).state.projects[0].decisions).toEqual({});
  });
});

describe("merging a backup into this device", () => {
  it("adds new items, newer copies win, local requirement edits are kept", () => {
    const local: PersistedState = {
      ...emptyState(),
      projects: [createProject("a", undefined, T1, "p1"), createProject("b", undefined, T0, "p2")],
      userParts: [part("u1", T1)],
      compareIds: ["x"],
      categoryRequirements: { "dc-dc-converter": [] }
    };
    const incoming = makeBackup({
      ...emptyState(),
      projects: [{ ...createProject("a-old", undefined, T0, "p1") }, { ...createProject("b-new", undefined, T1, "p2") }, createProject("c", undefined, T0, "p3")],
      userParts: [part("u1", T0, "OLD"), part("u2")],
      compareIds: ["x", "y"],
      categoryRequirements: { "dc-dc-converter": activeRequirements(schema, {}).requirements, mosfet: [] }
    });
    const { state, report } = applyBackup(local, incoming, "merge");
    const byId = Object.fromEntries(state.projects.map((p) => [p.id, p.name]));
    expect(byId).toEqual({ p1: local.projects[0].name, p2: incoming.data.projects[1].name, p3: incoming.data.projects[2].name });
    expect(state.userParts.find((p) => p.id === "u1")!.manufacturerPartNumber).toBe("AC5V3");
    expect(state.categoryRequirements["dc-dc-converter"]).toEqual([]);
    expect(state.categoryRequirements.mosfet).toEqual([]);
    expect(state.compareIds).toEqual(["x", "y"]);
    expect(report).toEqual({
      added: { projects: 1, userParts: 1, requirementSets: 1, compareIds: 1, decisions: 0 },
      updated: { projects: 1, userParts: 0 },
      keptLocal: { projects: 1, userParts: 1, requirementSets: 1 }
    });
  });
});
