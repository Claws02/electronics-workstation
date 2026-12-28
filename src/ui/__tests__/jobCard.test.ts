import { describe, expect, it } from "vitest";
import cases from "../../../data/jobcard/cases.json";
import { commonBase, emptyJob, mergeCores, type JobCore } from "../../domain/design/job";
import { createProject, type Project } from "../../domain/design/projects";
import type { UserPartInput } from "../../domain/userParts";
import { makeBackup, parseBackup } from "../state/backup";
import { addMessage, cardFileName, cardText, makeCard, markShared, openCard, parseCard, previewCard, readCard, type JobCard } from "../state/jobCard";
import { crc32, decodeCard, encodeCard } from "../state/jobCardCode";
import { emptyState, parsePersisted, type PersistedState } from "../state/persist";

const fill = (c: object): JobCore => ({ name: "", idea: "", notes: {}, shortlist: [], powerRails: {}, decisions: {}, ...c }) as JobCore;

describe("job card merge (cases shared with the workshop)", () => {
  it.each(cases.cases.map((c) => [c.name, c] as const))("%s", (_n, c) => {
    const picks = (c as { picks?: Record<string, "mine" | "theirs"> }).picks;
    const r = mergeCores(fill(c.mine), fill(c.theirs), c.base ? fill(c.base) : undefined, { picks });
    const e = c.expect as { core?: object; shortlist?: string[]; incoming?: string[]; kept?: string[]; conflicts?: string[] };
    if (e.core) expect(r.core).toMatchObject(e.core);
    if (e.core && "notes" in e.core) expect(r.core.notes).toEqual(e.core.notes);
    if (e.shortlist) expect(r.core.shortlist.map((x) => `${x.subsystemId}|${x.componentId}`)).toEqual(e.shortlist);
    for (const k of ["incoming", "kept", "conflicts"] as const) if (e[k]) expect(r[k].map((d) => d.path), k).toEqual(e[k]);
  });
});

const T = (n: number) => `2026-12-28T10:00:${String(n).padStart(2, "0")}.000Z`;
const project = (over: Partial<Project> = {}): Project => ({ ...createProject("Battery soil sensor", "iot-sensor-node", T(0), "proj-1"), ...over });
const withProject = (p: Project, over: Partial<PersistedState> = {}): PersistedState => ({ ...emptyState(), projects: [p], ...over });
const only = (s: PersistedState): Project => s.projects[0];
const part = (id: string): UserPartInput => ({ id, categoryId: "mosfet", manufacturer: "Maker", manufacturerPartNumber: id, datasheetUrl: "https://example.com/d.pdf", specs: {}, createdAt: T(0), updatedAt: T(0) });

/** Share from one device: the card, and that device's state afterwards. */
function share(s: PersistedState, id: string, at: number): { card: JobCard; state: PersistedState } {
  const card = makeCard(s, only(s), T(at), id);
  const parsed = parseCard(JSON.stringify(card));
  if (!parsed.ok) throw new Error(parsed.error);
  return { card: parsed.card, state: { ...s, projects: [markShared(only(s), id)] } };
}
const edit = (s: PersistedState, over: Partial<Project>): PersistedState => ({ ...s, projects: [{ ...only(s), ...over }] });

describe("job card round trip", () => {
  it("adds an unknown project, with its typed-in parts", () => {
    const p = project({ shortlist: [{ componentId: "u1", subsystemId: "sensor", addedAt: T(1) }] });
    const { card } = share(withProject(p, { userParts: [part("u1"), part("u2")] }), "c1", 2);
    expect(card.userParts.map((x) => x.id)).toEqual(["u1"]);
    const there = openCard(emptyState(), card);
    expect(only(there)).toMatchObject({ id: "proj-1", name: p.name, shortlist: p.shortlist });
    expect(there.userParts).toHaveLength(1);
  });

  it("keeps edits made on both sides while a card was away", () => {
    const sent = share(withProject(project()), "c1", 1);
    let phone = sent.state;
    let desk = openCard(emptyState(), sent.card);
    phone = edit(phone, { name: "Garden sensor" });
    desk = edit(desk, { notes: { battery: "2 x AA" } });
    const back = share(desk, "c2", 5).card;
    const pv = previewCard(phone, back);
    expect(pv.noHistory).toBe(false);
    expect(pv.merge.conflicts).toEqual([]);
    expect(pv.merge.incoming.map((d) => d.label)).toEqual(["Notes · Battery & charging"]);
    phone = openCard(phone, back);
    expect(only(phone)).toMatchObject({ name: "Garden sensor", notes: { battery: "2 x AA" } });
    expect(previewCard(phone, back).upToDate).toBe(true);
  });

  it("doesn't undo a newer edit when a card based on an older one comes back", () => {
    const first = share(withProject(project()), "c1", 1);
    const desk = openCard(emptyState(), first.card);
    // Shared again after another edit, but that second card never arrived.
    const phone = share(edit(first.state, { idea: "With a solar panel" }), "c2", 2).state;
    const back = share(edit(desk, { name: "Renamed" }), "c3", 3).card;
    expect(only(openCard(phone, back))).toMatchObject({ idea: "With a solar panel", name: "Renamed" });
  });

  it("doesn't trust a base the sender never saw", () => {
    const a = share(withProject(project()), "c1", 1);
    const desk = share(edit(openCard(emptyState(), a.card), { name: "Desk name" }), "c2", 2);
    const tablet = openCard(openCard(emptyState(), a.card), desk.card);
    const late = share(edit(a.state, { idea: "Phone idea" }), "c4", 4).card;
    const pv = previewCard(tablet, late);
    expect(pv.noHistory).toBe(true);
    expect(pv.merge.conflicts.map((d) => d.path).sort()).toEqual(["idea", "name"]);
    expect(only(openCard(tablet, late)).name).toBe("Desk name");
  });

  it("uses the newest card both sides have had", () => {
    const core = fill({ name: "A" });
    const base = (cardId: string, at: number) => ({ cardId, savedAt: T(at), core });
    expect(commonBase({ seen: ["a", "b"], basedOn: base("a", 1) }, { seen: ["a", "b"], basedOn: base("b", 2) })?.cardId).toBe("b");
    expect(commonBase({ seen: ["a"], basedOn: base("x", 1) }, { seen: ["b"], basedOn: base("y", 2) })).toBeUndefined();
    expect(commonBase(emptyJob(), emptyJob())).toBeUndefined();
  });

  it("joins messages from both sides once and shows only the newer review", () => {
    const results = (at: number, verdict: string) => ({ title: "Sensor", verdict, reviewedAt: T(at), checks: [], parts: [], links: [] });
    const a = share(withProject(addMessage(project(), " hello ", T(1), "m1")), "c1", 1);
    const desk = openCard(emptyState(), a.card);
    const job = only(desk).job!;
    const back = share(edit(desk, { job: { ...job, results: results(5, "Ready to test"), messages: [...job.messages, { id: "m2", at: T(5), by: "claude", text: "Done" }] } }), "c2", 5).card;
    expect(previewCard(a.state, back)).toMatchObject({ newResults: true, newMessages: [{ id: "m2" }] });
    const phone = openCard(a.state, back);
    expect(only(phone).job!.messages.map((m) => m.text)).toEqual(["hello", "Done"]);
    expect(only(phone).job!.results!.verdict).toBe("Ready to test");
    const older = { ...back, job: { ...back.job, results: results(2, "Old") } };
    expect(only(openCard(phone, older)).job!.results!.verdict).toBe("Ready to test");
  });

  it("survives saving, reloading and a backup", () => {
    const { card } = share(withProject(project()), "c1", 1);
    const s = openCard(emptyState(), card);
    expect(parsePersisted(JSON.stringify(s)).state).toEqual(s);
    const b = parseBackup(JSON.stringify(makeBackup(s)));
    expect(b.ok && b.backup.data.projects[0].job).toEqual(only(s).job);
  });
});

describe("job card text", () => {
  it("matches the standard CRC-32 check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe("cbf43926");
  });

  it("round-trips through a chat message and a link", async () => {
    const { card } = share(withProject(project({ name: "Capteur é ✓ 温度" })), "c1", 1);
    const text = await cardText(card);
    expect(text.split("\n")[0]).toBe("Job card: Capteur é ✓ 温度 (0 parts chosen)");
    const code = text.split("\n")[1];
    for (const t of [text, `Here you go:\n${code}\nthanks`, `https://example.com/#/job?card=${code}`]) {
      const r = await readCard(t);
      expect(r.ok && r.card).toEqual(card);
    }
  });

  it("refuses a cut-off, altered or oversized card", async () => {
    const code = await encodeCard(JSON.stringify({ a: "some text ".repeat(20) }));
    expect((await decodeCard(code.slice(0, -6))).ok).toBe(false);
    expect((await decodeCard(code.replace(/^claw-job\.1\.[0-9a-f]{8}/, "claw-job.1.00000000"))).ok).toBe(false);
    expect((await decodeCard(await encodeCard("x".repeat(2_500_000)))).ok).toBe(false);
    expect((await decodeCard("hello")).ok).toBe(false);
  });
});

describe("opening something that isn't a good card", () => {
  const good = () => JSON.parse(JSON.stringify(makeCard(withProject(project()), project(), T(1), "c1")));

  it.each([
    ["not JSON", "nope"], ["a list", "[]"], ["null", "null"], ["a full backup", JSON.stringify(makeBackup(emptyState()))],
    ["a newer format", JSON.stringify({ ...good(), version: 2 })], ["no project", JSON.stringify({ ...good(), core: {} })], ["no id", JSON.stringify({ ...good(), projectId: "" })]
  ])("refuses %s", (_n, text) => {
    expect(parseCard(text).ok).toBe(false);
  });

  it("drops damaged entries and unsafe links, and says so", () => {
    const c = good();
    c.core.decisions = { mcu: { id: "x" } };
    c.core.powerRails = { r: { railVolts: 5 }, s: null };
    c.core.notes = { a: 5, b: "ok" };
    c.core.shortlist = [null, { componentId: 1 }];
    c.userParts = [{ id: 1 }];
    c.job = { seen: [1, "a"], messages: [{ id: "m", at: "1", by: "someone", text: "x" }, null], basedOn: { cardId: "a" },
      results: { title: "T", verdict: "V", reviewedAt: "1", checks: [{ need: "n", status: "maybe" }], parts: [null], links: [{ label: "bad", url: "javascript:alert(1)" }, { label: "http", url: "http://a.com" }, { label: "ok", url: "https://claude.ai/x" }] } };
    const r = parseCard(JSON.stringify(c));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.card.core).toMatchObject({ decisions: {}, powerRails: {}, notes: { b: "ok" }, shortlist: [] });
    expect(r.card.job).toEqual({ seen: ["a"], messages: [], results: { title: "T", verdict: "V", reviewedAt: "1", checks: [], parts: [], links: [{ label: "ok", url: "https://claude.ai/x" }] } });
    expect(r.warnings).toHaveLength(2);
  });

  it("names the file from the project", () => {
    const { card } = share(withProject(project({ name: "Porch light: v2!" })), "c1", 1);
    expect(cardFileName(card)).toBe("job-porch-light-v2.json");
    expect(cardFileName({ ...card, core: { ...card.core, name: "温度" } })).toBe("job-card.json");
  });
});
