/**
 * Hash routes (work on GitHub Pages without server rewrites, and give the phone's
 * back button real history). Pure parse/format functions; the React hook lives in useRoute.ts.
 */
export type Route =
  | { page: "projects" }
  | { page: "project"; id: string }
  | { page: "parts"; category?: string; projectId?: string; subsystemId?: string }
  /** Enter a part from its datasheet (new when id is absent, else edit). */
  | { page: "partForm"; category?: string; id?: string; projectId?: string; subsystemId?: string }
  | { page: "compare" }
  | { page: "references" }
  | { page: "reference"; id: string }
  | { page: "roadmap" }
  /** One card per new part: specs, cost, a quiz and a build challenge. */
  | { page: "learn" }
  /** The compact parts database (data/parts.jsonl + data/watch.jsonl): what's new, cost and lead time. tier "lcsc" = the bulk LCSC catalog (data/lcsc.jsonl). */
  | { page: "db"; grp?: string; ws?: string; tier?: "lcsc" }
  /** Open a job card: from a link (code), a paste or a file. */
  | { page: "job"; code?: string }
  /** Backup, restore and what is stored on this device. */
  | { page: "data" };

export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const [path, query = ""] = raw.split("?");
  const parts = path.split("/").filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(query);
  switch (parts[0]) {
    case "projects":
      return parts[1] ? { page: "project", id: parts[1] } : { page: "projects" };
    case "parts":
      if (parts[1] === "new" || (parts[1] === "edit" && parts[2])) {
        return {
          page: "partForm",
          id: parts[1] === "edit" ? parts[2] : undefined,
          category: params.get("category") ?? undefined,
          projectId: params.get("project") ?? undefined,
          subsystemId: params.get("subsystem") ?? undefined
        };
      }
      return {
        page: "parts",
        category: params.get("category") ?? undefined,
        projectId: params.get("project") ?? undefined,
        subsystemId: params.get("subsystem") ?? undefined
      };
    case "compare":
      return { page: "compare" };
    case "references":
      return parts[1] ? { page: "reference", id: parts[1] } : { page: "references" };
    case "roadmap":
      return { page: "roadmap" };
    case "data":
      return { page: "data" };
    case "job":
      return { page: "job", code: params.get("card") ?? undefined };
    case "learn":
      return { page: "learn" };
    case "db":
      return { page: "db", grp: params.get("grp") ?? undefined, ws: params.get("ws") ?? undefined, tier: params.get("tier") === "lcsc" ? "lcsc" : undefined };
    default:
      return { page: "projects" };
  }
}

export function formatRoute(route: Route): string {
  switch (route.page) {
    case "projects":
      return "#/projects";
    case "project":
      return `#/projects/${encodeURIComponent(route.id)}`;
    case "parts": {
      const params = new URLSearchParams();
      if (route.category) params.set("category", route.category);
      if (route.projectId) params.set("project", route.projectId);
      if (route.subsystemId) params.set("subsystem", route.subsystemId);
      const q = params.toString();
      return q ? `#/parts?${q}` : "#/parts";
    }
    case "partForm": {
      const params = new URLSearchParams();
      if (route.category) params.set("category", route.category);
      if (route.projectId) params.set("project", route.projectId);
      if (route.subsystemId) params.set("subsystem", route.subsystemId);
      const q = params.toString();
      const path = route.id ? `#/parts/edit/${encodeURIComponent(route.id)}` : "#/parts/new";
      return q ? `${path}?${q}` : path;
    }
    case "compare":
      return "#/compare";
    case "references":
      return "#/references";
    case "reference":
      return `#/references/${encodeURIComponent(route.id)}`;
    case "roadmap":
      return "#/roadmap";
    case "data":
      return "#/data";
    case "job":
      return route.code ? `#/job?card=${encodeURIComponent(route.code)}` : "#/job";
    case "learn":
      return "#/learn";
    case "db": {
      const params = new URLSearchParams();
      if (route.grp) params.set("grp", route.grp);
      if (route.ws) params.set("ws", route.ws);
      if (route.tier) params.set("tier", route.tier);
      const q = params.toString();
      return q ? `#/db?${q}` : "#/db";
    }
  }
}

/** Which top-level navigation item a route belongs to. */
export function navSection(route: Route): "projects" | "parts" | "db" | "learn" | "compare" | "references" | "roadmap" | "data" {
  if (route.page === "project" || route.page === "job") return "projects";
  if (route.page === "reference") return "references";
  if (route.page === "partForm") return "parts";
  return route.page;
}
