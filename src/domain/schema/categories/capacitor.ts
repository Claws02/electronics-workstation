import type { CategorySchema } from "../types";

export const capacitorSchema: CategorySchema = {
  id: "capacitor",
  version: "0.1.0",
  status: "draft",
  label: "Capacitor",
  family: "passive",
  description:
    "Fixed capacitors across ceramic, electrolytic, polymer, tantalum, film, and supercapacitor technologies, for decoupling, bulk storage, filtering, and timing.",
  legacyCategoryAliases: ["Capacitor"],
  changelog: [{ version: "0.1.0", date: "2026-12-03", summary: "Initial draft schema." }],
  parameters: [
    {
      key: "technology",
      label: "Capacitor technology",
      dataType: "enum",
      definition: "Construction and dielectric family. Determines voltage behaviour, ESR, polarity, ageing, and failure modes.",
      options: [
        { value: "ceramic_class1", label: "Ceramic, Class 1 (C0G/NP0)" },
        { value: "ceramic_class2", label: "Ceramic, Class 2 (X7R, X5R, …)" },
        { value: "aluminum_electrolytic", label: "Aluminium electrolytic" },
        { value: "aluminum_polymer", label: "Aluminium polymer" },
        { value: "tantalum", label: "Tantalum (MnO₂)" },
        { value: "tantalum_polymer", label: "Tantalum polymer" },
        { value: "film", label: "Film" },
        { value: "supercapacitor", label: "Supercapacitor / EDLC" }
      ],
      requiredness: "required",
      level: "simple",
      comparison: "match"
    },
    {
      key: "ceramic_dielectric",
      label: "Ceramic dielectric code",
      dataType: "enum",
      definition: "EIA temperature-characteristic code of a ceramic capacitor. Applies only to ceramic technologies.",
      options: [
        { value: "c0g", label: "C0G / NP0" },
        { value: "x5r", label: "X5R" },
        { value: "x6s", label: "X6S" },
        { value: "x7r", label: "X7R" },
        { value: "x7s", label: "X7S" },
        { value: "x7t", label: "X7T" },
        { value: "x8r", label: "X8R" },
        { value: "y5v", label: "Y5V" }
      ],
      notes: "The code describes capacitance change over temperature only. It says nothing about DC-bias loss, which can be far larger.",
      requiredness: "optional",
      level: "engineering",
      comparison: "match"
    },
    {
      key: "capacitance",
      label: "Capacitance",
      symbol: "C",
      dataType: "quantity",
      dimension: "capacitance",
      canonicalUnit: "F",
      allowedQualifiers: ["nominal"],
      conditions: ["frequency", "dc_bias", "t_a"],
      definition: "Nominal capacitance at the manufacturer's standard measurement conditions, normally zero DC bias.",
      deratingPolicy:
        "Class 2 ceramics can lose a large fraction of their nominal capacitance under DC bias, especially in small cases. Use the manufacturer's DC-bias curve at your working voltage, plus tolerance, temperature and ageing, to get effective capacitance.",
      plausibleRange: { min: 1e-14, max: 10000 },
      requiredness: "required",
      level: "simple",
      comparison: "target"
    },
    {
      key: "tolerance",
      label: "Capacitance tolerance",
      dataType: "quantity",
      dimension: "ratio",
      canonicalUnit: "%",
      allowedQualifiers: ["nominal"],
      definition: "Allowed deviation of the actual capacitance from nominal, as a symmetric ± percentage.",
      notes: "Asymmetric tolerances (e.g. −20/+80 %) must be recorded as two facts; this field holds the symmetric ± value.",
      plausibleRange: { min: 0, max: 100 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "rated_voltage",
      label: "Rated voltage",
      symbol: "V_R",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["rated"],
      conditions: ["t_a"],
      definition: "Maximum continuous DC voltage (or DC plus ripple peak) the manufacturer rates the capacitor for.",
      deratingPolicy:
        "Apply technology-specific voltage derating. A common practice is about 50% for MnO₂ tantalum and less for polymer and ceramic. Above the category temperature some parts require further derating. Confirm against the manufacturer's guidance and your design standard.",
      plausibleRange: { min: 0.5, max: 100000 },
      requiredness: "required",
      level: "simple",
      comparison: "at_least"
    },
    {
      key: "polarized",
      label: "Polarised",
      dataType: "boolean",
      definition: "The capacitor must be connected with a defined polarity. Reverse voltage can cause failure.",
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "esr",
      label: "Equivalent series resistance",
      symbol: "ESR",
      dataType: "quantity",
      dimension: "resistance",
      canonicalUnit: "ohm",
      allowedQualifiers: ["typ", "max"],
      conditions: ["frequency", "t_a"],
      definition: "Resistive part of the capacitor impedance at the stated frequency. Drives ripple heating and the output ripple voltage.",
      notes: "Compare only at the same frequency and temperature. ESR of electrolytics rises sharply at low temperature.",
      plausibleRange: { min: 1e-6, max: 1000 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "ripple_current",
      label: "Ripple current rating",
      symbol: "I_RIPPLE",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["rated"],
      conditions: ["frequency", "t_a"],
      definition: "Maximum RMS ripple current at the stated frequency and temperature, limited by internal self-heating.",
      deratingPolicy:
        "Apply the manufacturer's frequency and temperature multipliers for your operating point. Keep RMS ripple below the corrected rating, since ripple heating shortens electrolytic life.",
      plausibleRange: { min: 1e-4, max: 1000 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_least"
    },
    {
      key: "leakage_current",
      label: "Leakage current",
      symbol: "I_LEAK",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["max"],
      conditions: ["applied_voltage", "test_duration", "t_a"],
      definition: "DC current through the capacitor at the stated voltage after the stated charging time.",
      plausibleRange: { min: 1e-12, max: 1 },
      requiredness: "optional",
      level: "expert",
      comparison: "at_most"
    },
    {
      key: "endurance",
      label: "Endurance (rated life)",
      dataType: "quantity",
      dimension: "time",
      canonicalUnit: "s",
      allowedQualifiers: ["rated"],
      conditions: ["t_a"],
      definition: "Rated operating life at the stated temperature, typically with rated voltage and ripple applied. Usually entered in hours.",
      deratingPolicy:
        "Rated at the maximum category temperature. Estimate life at your real core temperature with the manufacturer's life model. The rule of thumb that life doubles per 10 °C cooler is a rough approximation only.",
      plausibleRange: { min: 3600, max: 1e10 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_least"
    },
    {
      key: "t_a",
      label: "Category temperature range",
      symbol: "T_A",
      dataType: "quantity",
      dimension: "temperature",
      canonicalUnit: "degC",
      allowedQualifiers: ["rec_min", "rec_max"],
      definition: "Ambient temperature range over which the capacitor may operate continuously (the category temperature range).",
      plausibleRange: { min: -273, max: 400 },
      requiredness: "recommended",
      level: "simple",
      comparison: "window_covers"
    },
    {
      key: "case_size",
      label: "Case size",
      dataType: "text",
      definition: "Package or case code, e.g. EIA 0402/0603/1206, or diameter x height for electrolytics.",
      notes: "Record imperial vs metric chip codes explicitly. An imperial 0603 is not a metric 0603.",
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "height",
      label: "Seated height",
      dataType: "quantity",
      dimension: "length",
      canonicalUnit: "m",
      allowedQualifiers: ["max"],
      definition: "Maximum seated height above the board, for enclosure and keep-out checks.",
      plausibleRange: { min: 1e-5, max: 1 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "mounting",
      label: "Mounting style",
      dataType: "enum",
      definition: "How the capacitor attaches to the board or chassis.",
      options: [
        { value: "smd", label: "Surface mount" },
        { value: "through_hole", label: "Through-hole / radial / axial" },
        { value: "snap_in", label: "Snap-in" },
        { value: "screw_terminal", label: "Screw terminal" }
      ],
      requiredness: "optional",
      level: "simple",
      comparison: "match"
    },
    {
      key: "aec_q200",
      label: "AEC-Q200 qualified",
      dataType: "boolean",
      definition: "The manufacturer states qualification to AEC-Q200, the automotive stress-test standard for passive components.",
      requiredness: "optional",
      level: "engineering",
      comparison: "flag"
    }
  ]
};
