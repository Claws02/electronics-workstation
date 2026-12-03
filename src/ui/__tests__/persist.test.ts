import { describe, expect, it } from "vitest";
import { createProject } from "../../domain/design/projects";
import { emptyState, parsePersisted, STATE_VERSION } from "../state/persist";

describe("parsePersisted", () => {
  it("starts empty with no saved data and no notice", () => {
    expect(parsePersisted(null)).toEqual({ state: emptyState() });
  });

  it("round-trips a saved state", () => {
    const state = { ...emptyState(), projects: [createProject("drone", "multirotor-drone", "2026-12-03T00:00:00Z", "p1")], compareIds: ["a"] };
    expect(parsePersisted(JSON.stringify(state))).toEqual({ state });
  });

  it("keeps unreadable data as a backup instead of discarding it", () => {
    const r = parsePersisted("{not json");
    expect(r.state).toEqual(emptyState());
    expect(r.notice).toMatch(/backup/);
    expect(r.corruptRaw).toBe("{not json");
  });

  it("refuses unknown versions without destroying them", () => {
    const raw = JSON.stringify({ version: 99, projects: [] });
    expect(parsePersisted(raw)).toMatchObject({ corruptRaw: raw, state: emptyState() });
  });

  it("drops damaged projects, keeps good ones, and says so", () => {
    const good = createProject("drone", undefined, "2026-12-03T00:00:00Z", "p1");
    const raw = JSON.stringify({ version: STATE_VERSION, projects: [good, { id: 5 }], compareIds: ["x", 3] });
    const r = parsePersisted(raw);
    expect(r.state.projects.map((p) => p.id)).toEqual(["p1"]);
    expect(r.state.compareIds).toEqual(["x"]);
    expect(r.notice).toMatch(/1 saved project/);
    expect(r.corruptRaw).toBe(raw);
  });

  it("fills in fields added after a project was saved", () => {
    const legacy = { id: "p1", name: "n", idea: "i", shortlist: [], createdAt: "", updatedAt: "" };
    const r = parsePersisted(JSON.stringify({ version: STATE_VERSION, projects: [legacy] }));
    expect(r.state.projects[0]).toMatchObject({ notes: {}, powerRails: {} });
  });
});

describe("v1 → v2 migration", () => {
  it("keeps projects, resets old requirement edits and tells the user", () => {
    const project = { id: "p1", name: "Drone", idea: "drone", shortlist: [], notes: {}, powerRails: {}, createdAt: "x", updatedAt: "x" };
    const raw = JSON.stringify({ version: 1, projects: [project], compareIds: ["a"], categoryRequirements: { mosfet: [{ key: "drainSourceVoltage" }] } });
    const r = parsePersisted(raw);
    expect(r.state.version).toBe(2);
    expect(r.state.projects.map((p) => p.id)).toEqual(["p1"]);
    expect(r.state.compareIds).toEqual(["a"]);
    expect(r.state.categoryRequirements).toEqual({});
    expect(r.notice).toMatch(/reset/);
    expect(r.corruptRaw).toBeUndefined();
  });

  it("migrates silently when there were no edits, and drops malformed v2 requirements", () => {
    expect(parsePersisted(JSON.stringify({ version: 1, projects: [] })).notice).toBeUndefined();
    const r = parsePersisted(JSON.stringify({
      version: 2, projects: [],
      categoryRequirements: { mosfet: [{ paramKey: "v_ds", value: 30, required: true, weight: 3, origin: "user" }, { paramKey: "v_ds", value: "30" }] }
    }));
    expect(r.state.categoryRequirements.mosfet).toHaveLength(1);
  });
});
