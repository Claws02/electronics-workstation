import { describe, expect, it } from "vitest";
import { formatRoute, navSection, parseRoute, type Route } from "../route";

describe("hash routes", () => {
  it.each<Route>([
    { page: "projects" },
    { page: "project", id: "abc-123" },
    { page: "parts" },
    { page: "parts", category: "dc-dc-converter", projectId: "p 1", subsystemId: "power-rail" },
    { page: "compare" },
    { page: "references" },
    { page: "reference", id: "multirotor-drone" },
    { page: "roadmap" },
    { page: "learn" },
    { page: "job" },
    { page: "job", code: "claw-job.1.0a1b2c3d.z.AbC-_9" },
    { page: "db" },
    { page: "db", grp: "imu", ws: "imu" },
    { page: "db", tier: "lcsc", grp: "mosfet" }
  ])("round-trips %j", (route) => {
    expect(parseRoute(formatRoute(route))).toEqual(route);
  });

  it("falls back to projects for empty or unknown hashes", () => {
    expect(parseRoute("")).toEqual({ page: "projects" });
    expect(parseRoute("#/nonsense/path")).toEqual({ page: "projects" });
  });

  it("maps detail pages to their nav section", () => {
    expect(navSection({ page: "project", id: "x" })).toBe("projects");
    expect(navSection({ page: "job" })).toBe("projects");
    expect(navSection({ page: "reference", id: "x" })).toBe("references");
  });
});

describe("part form routes", () => {
  it("round-trips new and edit forms with project context", () => {
    const cases: Route[] = [
      { page: "partForm", category: "dc-dc-converter" },
      { page: "partForm", id: "user-abc", category: "mosfet", projectId: "p1", subsystemId: "power" }
    ];
    for (const r of cases) expect(parseRoute(formatRoute(r))).toEqual(r);
    expect(navSection({ page: "partForm" })).toBe("parts");
  });
  it("routes the data page", () => {
    expect(parseRoute("#/data")).toEqual({ page: "data" });
    expect(formatRoute({ page: "data" })).toBe("#/data");
    expect(navSection({ page: "data" })).toBe("data");
  });
});
