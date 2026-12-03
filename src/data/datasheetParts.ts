import { schemaRegistry } from "../domain/schema";
import { buildRecord, q, v, type RecordInput, type SpecInput } from "../domain/specs";
import type { ComponentRecord, SourceRecord } from "../domain/types";

/**
 * Parts transcribed from manufacturer datasheets (Phase 2 / 2A).
 *
 * Every value was read from the datasheet PDF named in its source record (text
 * extracted with pdftotext on 2026-12-03, then typed here). Nothing comes from
 * memory or from curves. Values the tables did not state are left out, so the
 * evaluator shows them as unknown. The records stay labelled UNVERIFIED until
 * someone checks each value against the PDF: a transcription slip is possible.
 *
 * Conventions:
 * - "p.N <table>" in a note says where the value is.
 * - P-channel parts: voltages and currents as magnitudes; the V_GS rating window stays signed.
 * - TI MOSFET tables state T_A = 25 °C for pulse-tested values; those carry t_j = 25 °C (T_J ≈ T_A).
 * - Feedback accuracy is derived from the V_FB min/typ/max (worst side), and says so.
 * - Only orderable-variant-independent values are used; variant-specific ones are noted or skipped.
 */

export const DATASHEET_TAG = "datasheet-transcribed";
const RETRIEVED = "2026-12-03T00:00:00Z";

function datasheet(id: string, publisher: string, title: string, url: string, revision: string): SourceRecord {
  return {
    id, sourceType: "datasheet", publisher, title, url, documentRevision: revision, retrievedAt: RETRIEVED,
    notes: "Values transcribed from this document; not yet reviewed against it. Check before design use."
  };
}

interface PartArgs {
  id: string; manufacturer: string; mpn: string; name: string; categoryId: string; description: string;
  package: string; mounting: NonNullable<ComponentRecord["mounting"]>; url: string; revision: string; specs: Record<string, SpecInput[]>; tags: string[];
}

function part(a: PartArgs): RecordInput {
  const sourceId = `ds-${a.id}`;
  return {
    id: a.id, manufacturer: a.manufacturer, manufacturerPartNumber: a.mpn, name: a.name, categoryId: a.categoryId,
    description: a.description, confidence: "unverified", sourceId, specs: a.specs, lifecycle: "unknown",
    package: a.package, mounting: a.mounting, datasheetUrl: a.url, productUrl: undefined,
    sources: [datasheet(sourceId, a.manufacturer, `${a.mpn} datasheet (${a.revision})`, a.url, a.revision)],
    lastVerifiedAt: RETRIEVED, tags: [DATASHEET_TAG, ...a.tags]
  };
}

const TA25 = "Table states T_A = 25 °C, pulse-tested (T_J ≈ T_A).";
const BOARD_1IN2 = { pcb_copper_area: "6.45 cm²" };
const tiFet = (n: string) => `https://www.ti.com/lit/ds/symlink/${n}.pdf`;

const inputs: RecordInput[] = [
  part({
    id: "ds-ti-csd18540q5b", manufacturer: "Texas Instruments", mpn: "CSD18540Q5B", name: "CSD18540Q5B 60-V N-channel NexFET MOSFET",
    categoryId: "mosfet", description: "60-V, 1.8-mΩ (typ, 10 V) N-channel power MOSFET in SON 5 × 6 mm.",
    package: "SON 5 × 6 mm (Q5B)", mounting: "SMD", url: tiFet("csd18540q5b"), revision: "SLPS488B, revised April 2017",
    tags: ["mosfet", "n-channel", "60v"],
    specs: {
      channel_type: [v("n_channel", "p.1 Description.")],
      technology: [v("silicon", "NexFET silicon power MOSFET (p.1).")],
      v_ds: [q("60 V", "abs_max", undefined, "p.1 Absolute Maximum Ratings.")],
      v_gs: [q("-20 V", "abs_min", undefined, "p.1 Absolute Maximum Ratings (±20 V)."), q("20 V", "abs_max", undefined, "p.1 Absolute Maximum Ratings (±20 V).")],
      v_gs_th: [q("1.5 V", "min", { i_d: "250 µA" }, "p.3 Electrical Characteristics."), q("1.9 V", "typ", { i_d: "250 µA" }), q("2.3 V", "max", { i_d: "250 µA" })],
      r_ds_on: [
        q("2.6 mΩ", "typ", { v_gs: "4.5 V", i_d: "28 A", t_j: "25 °C" }, `p.3 Electrical Characteristics. ${TA25}`),
        q("3.3 mΩ", "max", { v_gs: "4.5 V", i_d: "28 A", t_j: "25 °C" }, `p.3 Electrical Characteristics. ${TA25}`),
        q("1.8 mΩ", "typ", { v_gs: "10 V", i_d: "28 A", t_j: "25 °C" }, `p.3 Electrical Characteristics. ${TA25}`),
        q("2.2 mΩ", "max", { v_gs: "10 V", i_d: "28 A", t_j: "25 °C" }, `p.3 Electrical Characteristics. ${TA25}`)
      ],
      i_d_continuous: [
        q("100 A", "abs_max", { t_c: "25 °C" }, "p.1 Absolute Maximum Ratings, package limited. Silicon-limited 205 A omitted: the package limit is lower."),
        q("29 A", "abs_max", { t_a: "25 °C" }, "p.1 Absolute Maximum Ratings, on 1 in² 2-oz Cu, θJA 40 °C/W typ.")
      ],
      i_d_pulsed: [q("400 A", "abs_max", { pulse_width: "100 µs", duty_cycle: "1 %" }, "p.1 Absolute Maximum Ratings (pulse ≤ 100 µs, duty ≤ 1%).")],
      q_g: [q("20 nC", "typ", { v_gs: "4.5 V", v_ds: "30 V", i_d: "28 A" }, "p.3."), q("26 nC", "max", { v_gs: "4.5 V", v_ds: "30 V", i_d: "28 A" }, "p.3."), q("41 nC", "typ", { v_gs: "10 V", v_ds: "30 V", i_d: "28 A" }, "p.3."), q("53 nC", "max", { v_gs: "10 V", v_ds: "30 V", i_d: "28 A" }, "p.3.")],
      c_iss: [q("3250 pF", "typ", { v_ds: "30 V", frequency: "1 MHz" }, "p.3."), q("4230 pF", "max", { v_ds: "30 V", frequency: "1 MHz" }, "p.3.")],
      c_oss: [q("622 pF", "typ", { v_ds: "30 V", frequency: "1 MHz" }, "p.3."), q("808 pF", "max", { v_ds: "30 V", frequency: "1 MHz" }, "p.3.")],
      p_d: [q("188 W", "abs_max", { t_c: "25 °C" }, "p.1."), q("3.8 W", "abs_max", { t_a: "25 °C" }, "p.1, on 1 in² 2-oz Cu.")],
      r_th_ja: [q("50 °C/W", "max", BOARD_1IN2, "p.3 Thermal Information, 1 in² 2-oz Cu on 1.5 × 1.5 in FR4.")],
      r_th_jc: [q("0.8 °C/W", "max", undefined, "p.3 Thermal Information.")],
      t_j: [q("-55 °C", "abs_min", undefined, "p.1 Absolute Maximum Ratings (operating junction)."), q("175 °C", "abs_max", undefined, "p.1 Absolute Maximum Ratings (operating junction).")],
      v_sd: [q("0.8 V", "typ", { i_s: "28 A" }, "p.3."), q("1 V", "max", { i_s: "28 A" }, "p.3.")],
      mounting: [v("smd")]
    }
  }),
  part({
    id: "ds-ti-csd17573q5b", manufacturer: "Texas Instruments", mpn: "CSD17573Q5B", name: "CSD17573Q5B 30-V N-channel NexFET MOSFET",
    categoryId: "mosfet", description: "30-V, 0.84-mΩ (typ, 10 V) N-channel power MOSFET in SON 5 × 6 mm.",
    package: "SON 5 × 6 mm (Q5B)", mounting: "SMD", url: tiFet("csd17573q5b"), revision: "SLPS492B, revised April 2017",
    tags: ["mosfet", "n-channel", "30v"],
    specs: {
      channel_type: [v("n_channel")],
      technology: [v("silicon")],
      v_ds: [q("30 V", "abs_max", undefined, "p.1 Absolute Maximum Ratings.")],
      v_gs: [q("-20 V", "abs_min", undefined, "p.1 (±20 V)."), q("20 V", "abs_max", undefined, "p.1 (±20 V).")],
      v_gs_th: [q("1.1 V", "min", { i_d: "250 µA" }, "p.3."), q("1.4 V", "typ", { i_d: "250 µA" }), q("1.8 V", "max", { i_d: "250 µA" })],
      r_ds_on: [
        q("1.19 mΩ", "typ", { v_gs: "4.5 V", i_d: "35 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("1.45 mΩ", "max", { v_gs: "4.5 V", i_d: "35 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("0.84 mΩ", "typ", { v_gs: "10 V", i_d: "35 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("1.00 mΩ", "max", { v_gs: "10 V", i_d: "35 A", t_j: "25 °C" }, `p.3. ${TA25}`)
      ],
      i_d_continuous: [
        q("100 A", "abs_max", { t_c: "25 °C" }, "p.1, package limited. Silicon-limited 332 A omitted: the package limit is lower."),
        q("43 A", "abs_max", { t_a: "25 °C" }, "p.1, on 1 in² 2-oz Cu, θJA 40 °C/W typ.")
      ],
      i_d_pulsed: [q("400 A", "abs_max", { pulse_width: "100 µs", duty_cycle: "1 %" }, "p.1 (pulse ≤ 100 µs, duty ≤ 1%).")],
      q_g: [q("49 nC", "typ", { v_gs: "4.5 V", v_ds: "15 V", i_d: "35 A" }, "p.3. The 10 V gate charge did not extract cleanly and is left out."), q("64 nC", "max", { v_gs: "4.5 V", v_ds: "15 V", i_d: "35 A" }, "p.3.")],
      c_iss: [q("6920 pF", "typ", { v_ds: "15 V", frequency: "1 MHz" }, "p.3."), q("9000 pF", "max", { v_ds: "15 V", frequency: "1 MHz" }, "p.3.")],
      c_oss: [q("769 pF", "typ", { v_ds: "15 V", frequency: "1 MHz" }, "p.3."), q("1000 pF", "max", { v_ds: "15 V", frequency: "1 MHz" }, "p.3.")],
      p_d: [q("195 W", "abs_max", { t_c: "25 °C" }, "p.1."), q("3.2 W", "abs_max", { t_a: "25 °C" }, "p.1, on 1 in² 2-oz Cu.")],
      r_th_ja: [q("50 °C/W", "max", BOARD_1IN2, "p.3 Thermal Information.")],
      r_th_jc: [q("0.8 °C/W", "max", undefined, "p.3.")],
      t_j: [q("-55 °C", "abs_min", undefined, "p.1 (operating junction)."), q("150 °C", "abs_max", undefined, "p.1 (operating junction).")],
      v_sd: [q("0.8 V", "typ", { i_s: "35 A" }, "p.3."), q("1 V", "max", { i_s: "35 A" }, "p.3.")],
      mounting: [v("smd")]
    }
  }),
  part({
    id: "ds-ti-csd19536kcs", manufacturer: "Texas Instruments", mpn: "CSD19536KCS", name: "CSD19536KCS 100-V N-channel NexFET MOSFET",
    categoryId: "mosfet", description: "100-V, 2.3-mΩ (typ, 10 V) N-channel power MOSFET in TO-220.",
    package: "TO-220 (KCS)", mounting: "through-hole", url: tiFet("csd19536kcs"), revision: "SLPS485C, revised May 2024",
    tags: ["mosfet", "n-channel", "100v"],
    specs: {
      channel_type: [v("n_channel")],
      technology: [v("silicon")],
      v_ds: [q("100 V", "abs_max", undefined, "p.1 Absolute Maximum Ratings.")],
      v_gs: [q("-20 V", "abs_min", undefined, "p.1 (±20 V)."), q("20 V", "abs_max", undefined, "p.1 (±20 V).")],
      v_gs_th: [q("2.1 V", "min", { i_d: "250 µA" }, "p.3."), q("2.5 V", "typ", { i_d: "250 µA" }), q("3.2 V", "max", { i_d: "250 µA" })],
      r_ds_on: [
        q("2.5 mΩ", "typ", { v_gs: "6 V", i_d: "100 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("3.2 mΩ", "max", { v_gs: "6 V", i_d: "100 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("2.3 mΩ", "typ", { v_gs: "10 V", i_d: "100 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("2.7 mΩ", "max", { v_gs: "10 V", i_d: "100 A", t_j: "25 °C" }, `p.3. ${TA25}`)
      ],
      i_d_continuous: [
        q("150 A", "abs_max", { t_c: "25 °C" }, "p.1, package limited. Silicon-limited 259 A (T_C 25 °C) omitted: the package limit is lower."),
        q("183 A", "abs_max", { t_c: "100 °C" }, "p.1, silicon limited at T_C = 100 °C (the 150 A package limit still applies).")
      ],
      i_d_pulsed: [q("400 A", "abs_max", { pulse_width: "100 µs", duty_cycle: "1 %" }, "p.1 (pulse ≤ 100 µs, duty ≤ 1%).")],
      q_g: [q("118 nC", "typ", { v_gs: "10 V", v_ds: "50 V", i_d: "100 A" }, "p.3."), q("153 nC", "max", { v_gs: "10 V", v_ds: "50 V", i_d: "100 A" }, "p.3.")],
      c_iss: [q("9250 pF", "typ", { v_ds: "50 V", frequency: "1 MHz" }, "p.3."), q("12000 pF", "max", { v_ds: "50 V", frequency: "1 MHz" }, "p.3.")],
      c_oss: [q("1820 pF", "typ", { v_ds: "50 V", frequency: "1 MHz" }, "p.3."), q("2370 pF", "max", { v_ds: "50 V", frequency: "1 MHz" }, "p.3.")],
      p_d: [q("375 W", "abs_max", undefined, "p.1 (no temperature stated in the row; table header T_A = 25 °C).")],
      r_th_ja: [q("62 °C/W", "max", undefined, "p.3 Thermal Information (TO-220, free air).")],
      r_th_jc: [q("0.4 °C/W", "max", undefined, "p.3.")],
      t_j: [q("-55 °C", "abs_min", undefined, "p.1 (operating junction)."), q("175 °C", "abs_max", undefined, "p.1 (operating junction).")],
      v_sd: [q("0.9 V", "typ", { i_s: "100 A" }, "p.3."), q("1.1 V", "max", { i_s: "100 A" }, "p.3.")],
      mounting: [v("through_hole")]
    }
  }),
  part({
    id: "ds-ti-csd19502q5b", manufacturer: "Texas Instruments", mpn: "CSD19502Q5B", name: "CSD19502Q5B 80-V N-channel NexFET MOSFET",
    categoryId: "mosfet", description: "80-V, 3.4-mΩ (typ, 10 V) N-channel power MOSFET in SON 5 × 6 mm.",
    package: "SON 5 × 6 mm (Q5B)", mounting: "SMD", url: tiFet("csd19502q5b"), revision: "SLPS413B, revised May 2017",
    tags: ["mosfet", "n-channel", "80v"],
    specs: {
      channel_type: [v("n_channel")],
      technology: [v("silicon")],
      v_ds: [q("80 V", "abs_max", undefined, "p.1 Absolute Maximum Ratings.")],
      v_gs: [q("-20 V", "abs_min", undefined, "p.1 (±20 V)."), q("20 V", "abs_max", undefined, "p.1 (±20 V).")],
      v_gs_th: [q("2.2 V", "min", { i_d: "250 µA" }, "p.3."), q("2.7 V", "typ", { i_d: "250 µA" }), q("3.3 V", "max", { i_d: "250 µA" })],
      r_ds_on: [
        q("3.8 mΩ", "typ", { v_gs: "6 V", i_d: "19 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("4.8 mΩ", "max", { v_gs: "6 V", i_d: "19 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("3.4 mΩ", "typ", { v_gs: "10 V", i_d: "19 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("4.1 mΩ", "max", { v_gs: "10 V", i_d: "19 A", t_j: "25 °C" }, `p.3. ${TA25}`)
      ],
      i_d_continuous: [
        q("100 A", "abs_max", { t_c: "25 °C" }, "p.1, package limited. Silicon-limited 157 A omitted: the package limit is lower."),
        q("17 A", "abs_max", { t_a: "25 °C" }, "p.1, on 1 in² 2-oz Cu, θJA 40 °C/W typ.")
      ],
      i_d_pulsed: [q("400 A", "abs_max", { pulse_width: "100 µs", duty_cycle: "1 %" }, "p.1 (pulse ≤ 100 µs, duty ≤ 1%).")],
      q_g: [q("48 nC", "typ", { v_gs: "10 V", v_ds: "40 V", i_d: "19 A" }, "p.3."), q("62 nC", "max", { v_gs: "10 V", v_ds: "40 V", i_d: "19 A" }, "p.3.")],
      c_iss: [q("3750 pF", "typ", { v_ds: "40 V", frequency: "1 MHz" }, "p.3."), q("4870 pF", "max", { v_ds: "40 V", frequency: "1 MHz" }, "p.3.")],
      c_oss: [q("925 pF", "typ", { v_ds: "40 V", frequency: "1 MHz" }, "p.3."), q("1202 pF", "max", { v_ds: "40 V", frequency: "1 MHz" }, "p.3.")],
      p_d: [q("195 W", "abs_max", { t_c: "25 °C" }, "p.1."), q("3.1 W", "abs_max", { t_a: "25 °C" }, "p.1, on 1 in² 2-oz Cu.")],
      r_th_ja: [q("50 °C/W", "max", BOARD_1IN2, "p.3 Thermal Information.")],
      r_th_jc: [q("0.8 °C/W", "max", undefined, "p.3.")],
      t_j: [q("-55 °C", "abs_min", undefined, "p.1 (operating junction)."), q("150 °C", "abs_max", undefined, "p.1 (operating junction).")],
      v_sd: [q("0.8 V", "typ", { i_s: "19 A" }, "p.3."), q("1 V", "max", { i_s: "19 A" }, "p.3.")],
      mounting: [v("smd")]
    }
  }),
  part({
    id: "ds-ti-csd17578q3a", manufacturer: "Texas Instruments", mpn: "CSD17578Q3A", name: "CSD17578Q3A 30-V N-channel NexFET MOSFET",
    categoryId: "mosfet", description: "30-V, 6.3-mΩ (typ, 10 V) N-channel power MOSFET in SON 3.3 × 3.3 mm.",
    package: "SON 3.3 × 3.3 mm (Q3A)", mounting: "SMD", url: tiFet("csd17578q3a"), revision: "SLPS525A, revised January 2016",
    tags: ["mosfet", "n-channel", "30v", "small"],
    specs: {
      channel_type: [v("n_channel")],
      technology: [v("silicon")],
      v_ds: [q("30 V", "abs_max", undefined, "p.1 Absolute Maximum Ratings.")],
      v_gs: [q("-20 V", "abs_min", undefined, "p.1 (±20 V)."), q("20 V", "abs_max", undefined, "p.1 (±20 V).")],
      v_gs_th: [q("1.1 V", "min", { i_d: "250 µA" }, "p.3."), q("1.5 V", "typ", { i_d: "250 µA" }), q("1.9 V", "max", { i_d: "250 µA" })],
      r_ds_on: [
        q("8.2 mΩ", "typ", { v_gs: "4.5 V", i_d: "10 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("9.4 mΩ", "max", { v_gs: "4.5 V", i_d: "10 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("6.3 mΩ", "typ", { v_gs: "10 V", i_d: "10 A", t_j: "25 °C" }, `p.3. ${TA25}`),
        q("7.3 mΩ", "max", { v_gs: "10 V", i_d: "10 A", t_j: "25 °C" }, `p.3. ${TA25}`)
      ],
      i_d_continuous: [
        q("20 A", "abs_max", { t_c: "25 °C" }, "p.1, package limited. Silicon-limited 54 A omitted: the package limit is lower."),
        q("14 A", "abs_max", { t_a: "25 °C" }, "p.1, on 1 in² 2-oz Cu, θJA 50 °C/W typ.")
      ],
      i_d_pulsed: [q("142 A", "abs_max", { pulse_width: "100 µs", duty_cycle: "1 %" }, "p.1 (pulse ≤ 100 µs, duty ≤ 1%).")],
      q_g: [q("7.9 nC", "typ", { v_gs: "4.5 V" }, "p.3."), q("10.3 nC", "max", { v_gs: "4.5 V" }, "p.3."), q("17.1 nC", "typ", { v_gs: "10 V" }, "p.3."), q("22.2 nC", "max", { v_gs: "10 V" }, "p.3.")],
      c_iss: [q("1150 pF", "typ", { v_ds: "15 V", frequency: "1 MHz" }, "p.3."), q("1590 pF", "max", { v_ds: "15 V", frequency: "1 MHz" }, "p.3.")],
      c_oss: [q("134 pF", "typ", { v_ds: "15 V", frequency: "1 MHz" }, "p.3."), q("174 pF", "max", { v_ds: "15 V", frequency: "1 MHz" }, "p.3.")],
      p_d: [q("37 W", "abs_max", { t_c: "25 °C" }, "p.1."), q("2.5 W", "abs_max", { t_a: "25 °C" }, "p.1, on 1 in² 2-oz Cu.")],
      r_th_ja: [q("60 °C/W", "max", BOARD_1IN2, "p.3 Thermal Information.")],
      r_th_jc: [q("4.2 °C/W", "max", undefined, "p.3.")],
      t_j: [q("-55 °C", "abs_min", undefined, "p.1 (operating junction)."), q("150 °C", "abs_max", undefined, "p.1 (operating junction).")],
      v_sd: [q("0.8 V", "typ", { i_s: "10 A" }, "p.3."), q("1.0 V", "max", { i_s: "10 A" }, "p.3.")],
      mounting: [v("smd")]
    }
  }),
  part({
    id: "ds-ti-csd25402q3a", manufacturer: "Texas Instruments", mpn: "CSD25402Q3A", name: "CSD25402Q3A 20-V P-channel NexFET MOSFET",
    categoryId: "mosfet", description: "20-V, 7.7-mΩ (typ, 4.5 V) P-channel MOSFET in SON 3.3 × 3.3 mm. Ratings entered as magnitudes.",
    package: "SON 3.3 × 3.3 mm (Q3A)", mounting: "SMD", url: tiFet("csd25402q3a"), revision: "SLPS454B, revised January 2016",
    tags: ["mosfet", "p-channel", "20v", "load-switch"],
    specs: {
      channel_type: [v("p_channel")],
      technology: [v("silicon")],
      v_ds: [q("20 V", "abs_max", undefined, "p.1 Absolute Maximum Ratings (–20 V; magnitude).")],
      v_gs: [q("-12 V", "abs_min", undefined, "p.1 (+12 or –12 V)."), q("12 V", "abs_max", undefined, "p.1 (+12 or –12 V).")],
      v_gs_th: [q("0.65 V", "min", { i_d: "250 µA" }, "p.3 (–0.65 V; magnitude)."), q("0.90 V", "typ", { i_d: "250 µA" }), q("1.15 V", "max", { i_d: "250 µA" }, "p.3 (–1.15 V; magnitude).")],
      r_ds_on: [
        q("74 mΩ", "typ", { v_gs: "1.8 V", i_d: "1 A", t_j: "25 °C" }, `p.3, V_GS = –1.8 V. ${TA25}`),
        q("300 mΩ", "max", { v_gs: "1.8 V", i_d: "1 A", t_j: "25 °C" }, `p.3, V_GS = –1.8 V. ${TA25}`),
        q("13.3 mΩ", "typ", { v_gs: "2.5 V", i_d: "10 A", t_j: "25 °C" }, `p.3, V_GS = –2.5 V. ${TA25}`),
        q("15.9 mΩ", "max", { v_gs: "2.5 V", i_d: "10 A", t_j: "25 °C" }, `p.3, V_GS = –2.5 V. ${TA25}`),
        q("7.7 mΩ", "typ", { v_gs: "4.5 V", i_d: "10 A", t_j: "25 °C" }, `p.3, V_GS = –4.5 V. ${TA25}`),
        q("8.9 mΩ", "max", { v_gs: "4.5 V", i_d: "10 A", t_j: "25 °C" }, `p.3, V_GS = –4.5 V. ${TA25}`)
      ],
      i_d_continuous: [
        q("35 A", "abs_max", { t_c: "25 °C" }, "p.1, package limit (–35 A). The –76 A T_C = 25 °C rating is omitted: the package limit is lower."),
        q("15 A", "abs_max", { t_a: "25 °C" }, "p.1 (–15 A), on 1 in² 2-oz Cu, θJA 45 °C/W typ.")
      ],
      i_d_pulsed: [q("148 A", "abs_max", { pulse_width: "100 µs", duty_cycle: "1 %" }, "p.1 (–148 A; pulse ≤ 100 µs, duty ≤ 1%).")],
      q_g: [q("7.5 nC", "typ", { v_gs: "4.5 V", v_ds: "10 V", i_d: "10 A" }, "p.3 (–4.5 V, –10 V, –10 A)."), q("9.7 nC", "max", { v_gs: "4.5 V", v_ds: "10 V", i_d: "10 A" }, "p.3.")],
      c_iss: [q("1380 pF", "typ", { v_ds: "10 V", frequency: "1 MHz" }, "p.3."), q("1790 pF", "max", { v_ds: "10 V", frequency: "1 MHz" }, "p.3.")],
      c_oss: [q("763 pF", "typ", { v_ds: "10 V", frequency: "1 MHz" }, "p.3."), q("992 pF", "max", { v_ds: "10 V", frequency: "1 MHz" }, "p.3.")],
      p_d: [q("69 W", "abs_max", { t_c: "25 °C" }, "p.1."), q("2.8 W", "abs_max", { t_a: "25 °C" }, "p.1, on 1 in² 2-oz Cu.")],
      r_th_ja: [q("55 °C/W", "max", BOARD_1IN2, "p.3 Thermal Information.")],
      r_th_jc: [q("2.3 °C/W", "max", undefined, "p.3.")],
      t_j: [q("-55 °C", "abs_min", undefined, "p.1 (operating junction)."), q("150 °C", "abs_max", undefined, "p.1 (operating junction).")],
      v_sd: [q("0.8 V", "typ", { i_s: "10 A" }, "p.3 (–0.8 V; magnitude)."), q("1 V", "max", { i_s: "10 A" }, "p.3 (–1 V; magnitude).")],
      mounting: [v("smd")]
    }
  }),
  part({
    id: "ds-onsemi-fdmc8010", manufacturer: "onsemi", mpn: "FDMC8010", name: "FDMC8010 30-V N-channel POWERTRENCH MOSFET",
    categoryId: "mosfet", description: "30-V, 1.3-mΩ (max, 10 V) N-channel MOSFET in WDFN8 3.3 × 3.3 mm (Power 33).",
    package: "WDFN8 3.3 × 3.3 mm (Power 33)", mounting: "SMD", url: "https://www.onsemi.com/download/data-sheet/pdf/fdmc8010-d.pdf",
    revision: "FDMC8010/D Rev. 3, September 2023", tags: ["mosfet", "n-channel", "30v", "small"],
    specs: {
      channel_type: [v("n_channel")],
      technology: [v("silicon")],
      v_ds: [q("30 V", "abs_max", undefined, "p.1 Maximum Ratings.")],
      v_gs: [q("-20 V", "abs_min", undefined, "p.1 (±20 V)."), q("20 V", "abs_max", undefined, "p.1 (±20 V).")],
      v_gs_th: [q("1.2 V", "min", { i_d: "1 mA" }, "p.2 Electrical Characteristics (T_J = 25 °C)."), q("1.5 V", "typ", { i_d: "1 mA" }), q("2.5 V", "max", { i_d: "1 mA" })],
      r_ds_on: [
        q("0.9 mΩ", "typ", { v_gs: "10 V", i_d: "30 A", t_j: "25 °C" }, "p.2 Electrical Characteristics."),
        q("1.3 mΩ", "max", { v_gs: "10 V", i_d: "30 A", t_j: "25 °C" }, "p.2."),
        q("1.3 mΩ", "typ", { v_gs: "4.5 V", i_d: "25 A", t_j: "25 °C" }, "p.2."),
        q("1.8 mΩ", "max", { v_gs: "4.5 V", i_d: "25 A", t_j: "25 °C" }, "p.2."),
        q("1.3 mΩ", "typ", { v_gs: "10 V", i_d: "30 A", t_j: "125 °C" }, "p.2, T_J = 125 °C."),
        q("2 mΩ", "max", { v_gs: "10 V", i_d: "30 A", t_j: "125 °C" }, "p.2, T_J = 125 °C.")
      ],
      i_d_continuous: [
        q("75 A", "abs_max", { t_c: "25 °C" }, "p.1, package limited. Silicon-limited 166 A omitted: the package limit is lower."),
        q("30 A", "abs_max", { t_a: "25 °C" }, "p.1 (Note 1a: 1 in² 2-oz Cu, θJA 53 °C/W).")
      ],
      i_d_pulsed: [q("120 A", "abs_max", undefined, "p.1 (pulse conditions in the datasheet notes).")],
      q_g: [q("67 nC", "typ", { v_gs: "10 V", v_ds: "15 V", i_d: "30 A" }, "p.2 (V_DD = 15 V)."), q("94 nC", "max", { v_gs: "10 V", v_ds: "15 V", i_d: "30 A" }, "p.2."), q("32 nC", "typ", { v_gs: "4.5 V", v_ds: "15 V", i_d: "30 A" }, "p.2."), q("45 nC", "max", { v_gs: "4.5 V", v_ds: "15 V", i_d: "30 A" }, "p.2.")],
      c_iss: [q("4405 pF", "typ", { v_ds: "15 V", frequency: "1 MHz" }, "p.2."), q("5860 pF", "max", { v_ds: "15 V", frequency: "1 MHz" }, "p.2.")],
      c_oss: [q("1570 pF", "typ", { v_ds: "15 V", frequency: "1 MHz" }, "p.2."), q("2090 pF", "max", { v_ds: "15 V", frequency: "1 MHz" }, "p.2.")],
      p_d: [q("54 W", "abs_max", { t_c: "25 °C" }, "p.1."), q("2.4 W", "abs_max", { t_a: "25 °C" }, "p.1 (Note 1a).")],
      r_th_ja: [q("53 °C/W", "max", BOARD_1IN2, "p.1 Thermal Characteristics (Note 1a: 1 in² 2-oz Cu; 125 °C/W on minimum pad).")],
      r_th_jc: [q("2.3 °C/W", "max", undefined, "p.1 Thermal Characteristics.")],
      t_j: [q("-55 °C", "abs_min", undefined, "p.1 (operating and storage)."), q("150 °C", "abs_max", undefined, "p.1 (operating and storage).")],
      v_sd: [q("0.7 V", "typ", { i_s: "30 A" }, "p.2."), q("1.2 V", "max", { i_s: "30 A" }, "p.2.")],
      mounting: [v("smd")]
    }
  }),
  part({
    id: "ds-ti-lmr33630", manufacturer: "Texas Instruments", mpn: "LMR33630", name: "LMR33630 3.8-V to 36-V, 3-A synchronous buck converter",
    categoryId: "dc-dc-converter", description: "Synchronous step-down converter with integrated MOSFETs and peak-current-mode control. Values for the HSOIC-8 (DDA) package; switching frequency depends on the orderable variant.",
    package: "HSOIC-8 (DDA)", mounting: "SMD", url: "https://www.ti.com/lit/ds/symlink/lmr33630.pdf", revision: "SNVSAN3F, revised November 2020",
    tags: ["step-down", "switching-regulator", "power"],
    specs: {
      topology: [v("buck", "p.1 (step-down).")],
      integration: [v("integrated_switch", "p.1 (75-mΩ / 50-mΩ integrated MOSFETs).")],
      output_type: [v("adjustable", "Adjustable output voltage (p.6).")],
      v_in: [q("3.8 V", "rec_min", undefined, "p.6 Recommended Operating Conditions."), q("36 V", "rec_max", undefined, "p.6 Recommended Operating Conditions."), q("38 V", "abs_max", undefined, "p.6 Absolute Maximum Ratings.")],
      v_out: [q("1 V", "rec_min", undefined, "p.6 Recommended Operating Conditions."), q("24 V", "rec_max", undefined, "p.6 Recommended Operating Conditions.")],
      i_out: [q("3 A", "rated", undefined, "p.6 Recommended Operating Conditions (I_OUT 0–3 A).")],
      i_q: [q("24 µA", "typ", { v_in: "12 V" }, "p.7 Electrical Characteristics (non-switching)."), q("34 µA", "max", { v_in: "12 V" }, "p.7.")],
      i_shutdown: [q("5 µA", "typ", { v_in: "12 V" }, "p.7."), q("10 µA", "max", { v_in: "12 V" }, "p.7.")],
      v_fb_accuracy: [q("1.5 %", "max", undefined, "Derived from p.7 V_FB 0.985 / 1 / 1.015 V over T_J –40 to 125 °C.")],
      control_mode: [v("peak_current_mode", "p.1.")],
      features: [v(["enable_pin", "power_good", "overcurrent_protection", "thermal_shutdown"], "p.1 (precision enable, power-good flag, cycle-by-cycle current limit with hiccup, thermal shutdown).")],
      r_th_ja: [q("42.9 °C/W", "typ", undefined, "p.7 Thermal Information, JEDEC 4-layer simulation: TI says it is for package comparison only, not for design.")],
      t_j: [q("-40 °C", "rec_min", undefined, "p.6."), q("125 °C", "rec_max", undefined, "p.6 (operation above 125 °C degrades lifetime)."), q("150 °C", "abs_max", undefined, "p.6 Absolute Maximum Ratings.")],
      mounting: [v("smd")]
    }
  }),
  part({
    id: "ds-ti-tps62933", manufacturer: "Texas Instruments", mpn: "TPS62933", name: "TPS62933 3.8-V to 30-V, 3-A synchronous buck converter",
    categoryId: "dc-dc-converter", description: "Synchronous step-down converter in SOT583 with selectable 200 kHz–2.2 MHz switching. Values for the base TPS62933 (not the F / P / O variants).",
    package: "SOT583 (DRL), 8 pins", mounting: "SMD", url: "https://www.ti.com/lit/ds/symlink/tps62933.pdf", revision: "SLUSEA4D, revised August 2022",
    tags: ["step-down", "switching-regulator", "power", "small"],
    specs: {
      topology: [v("buck")],
      integration: [v("integrated_switch", "p.1 (76-mΩ / 32-mΩ integrated MOSFETs).")],
      output_type: [v("adjustable")],
      v_in: [q("3.8 V", "rec_min", undefined, "p.5 Recommended Operating Conditions."), q("30 V", "rec_max", undefined, "p.5."), q("32 V", "abs_max", undefined, "p.5 Absolute Maximum Ratings.")],
      v_out: [q("0.8 V", "rec_min", undefined, "p.5."), q("22 V", "rec_max", undefined, "p.5.")],
      i_out: [q("3 A", "rated", undefined, "p.5 (TPS62933: I_OUT 0–3 A).")],
      i_limit: [q("4.2 A", "min", undefined, "p.6 high-side MOSFET current limit."), q("5 A", "typ", undefined, "p.6."), q("5.8 A", "max", undefined, "p.6.")],
      f_sw: [q("200 kHz", "rec_min", undefined, "p.1 (selectable 200 kHz to 2.2 MHz)."), q("2.2 MHz", "rec_max", undefined, "p.1.")],
      i_q: [q("12 µA", "typ", undefined, "p.6 non-switching quiescent current (TPS62933; F/O variants differ).")],
      i_shutdown: [q("2 µA", "typ", undefined, "p.6.")],
      v_fb_accuracy: [
        q("2 %", "max", undefined, "Derived from p.6 V_FB 784 / 800 / 816 mV over T_J –40 to 150 °C."),
        q("1 %", "max", { t_j: "25 °C" }, "Derived from p.6 V_FB 792 / 800 / 808 mV at T_J = 25 °C.")
      ],
      control_mode: [v("peak_current_mode", "p.1.")],
      features: [v(["enable_pin", "soft_start", "spread_spectrum", "light_load_pfm", "overcurrent_protection", "uvlo"], "p.1 and p.6 (precision EN, SS pin, spread spectrum, PFM at light load on TPS62933, cycle-by-cycle current limit, input UVLO).")],
      r_th_ja: [q("112.2 °C/W", "typ", undefined, "p.6 Thermal Information, JEDEC board (60.2 °C/W on TI's EVM).")],
      t_j: [q("-40 °C", "rec_min", undefined, "p.5."), q("150 °C", "rec_max", undefined, "p.5."), q("150 °C", "abs_max", undefined, "p.5.")],
      mounting: [v("smd")]
    }
  }),
  part({
    id: "ds-ti-lm5164", manufacturer: "Texas Instruments", mpn: "LM5164", name: "LM5164 6-V to 100-V, 1-A synchronous buck converter",
    categoryId: "dc-dc-converter", description: "Wide-input synchronous step-down converter with constant-on-time control and ultra-low quiescent current.",
    package: "SOIC-8 (DDA)", mounting: "SMD", url: "https://www.ti.com/lit/ds/symlink/lm5164.pdf", revision: "SNVSAU4D, revised February 2026",
    tags: ["step-down", "switching-regulator", "power", "high-voltage"],
    specs: {
      topology: [v("buck")],
      integration: [v("integrated_switch", "p.1 (0.725-Ω / 0.34-Ω integrated NFETs).")],
      output_type: [v("adjustable")],
      v_in: [q("6 V", "rec_min", undefined, "p.4 Recommended Operating Conditions."), q("100 V", "rec_max", undefined, "p.4."), q("100 V", "abs_max", undefined, "p.4 Absolute Maximum Ratings.")],
      i_out: [q("1 A", "rated", undefined, "p.1 and p.4 (load current 1 A nominal).")],
      f_sw: [q("1 MHz", "rec_max", undefined, "p.4 Recommended Operating Conditions.")],
      i_q: [q("10.5 µA", "typ", { v_in: "24 V" }, "p.5 sleep current (no load)."), q("25 µA", "max", { v_in: "24 V" }, "p.5.")],
      i_shutdown: [q("3 µA", "typ", { v_in: "24 V" }, "p.5."), q("15 µA", "max", { v_in: "24 V" }, "p.5.")],
      v_fb_accuracy: [q("1.58 %", "max", undefined, "Derived from p.5 V_REF 1.181 / 1.2 / 1.218 V over T_J –40 to 150 °C (worst side).")],
      control_mode: [v("constant_on_time", "p.1 (COT).")],
      features: [v(["enable_pin", "power_good", "soft_start", "overcurrent_protection", "uvlo", "thermal_shutdown"], "p.1 (precision enable, PGOOD, fixed 3 ms soft start, peak and valley current limit, input UVLO, thermal shutdown).")],
      r_th_ja: [q("43.4 °C/W", "typ", undefined, "p.5 Thermal Information (JEDEC).")],
      t_j: [q("-40 °C", "rec_min", undefined, "p.4."), q("150 °C", "rec_max", undefined, "p.4."), q("150 °C", "abs_max", undefined, "p.4.")],
      mounting: [v("smd")]
    }
  })
];

export const datasheetParts: ComponentRecord[] = inputs.map((i) => buildRecord(i, schemaRegistry));
