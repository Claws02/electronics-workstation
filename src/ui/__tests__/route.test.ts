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
    { page: "roadmap" }
  ])("round-trips %j", (route) => {
    expect(parseRoute(formatRoute(route))).toEqual(route);
  });

  it("falls back to projects for empty or unknown hashes", () => {
    expect(parseRoute("")).toEqual({ page: "projects" });
    expect(parseRoute("#/nonsense/path")).toEqual({ page: "projects" });
  });

  it("maps detail pages to their nav section", () => {
    expect(navSection({ page: "project", id: "x" })).toBe("projects");
    expect(navSection({ page: "reference", id: "x" })).toBe("references");
  });
});
