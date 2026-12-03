import type { CategorySchema } from "../types";

export const dcDcConverterSchema: CategorySchema = {
  id: "dc-dc-converter",
  version: "0.1.0",
  status: "draft",
  label: "DC-DC converter / switching regulator",
  family: "power",
  description:
    "Switching DC-DC regulators, controllers, and power modules: buck, boost, buck-boost, inverting, SEPIC, and isolated topologies.",
  legacyCategoryAliases: ["Buck regulator", "DC-DC regulator", "Switching regulator"],
  changelog: [{ version: "0.1.0", date: "2026-12-03", summary: "Initial draft schema." }],
  parameters: [
    {
      key: "topology",
      label: "Topology",
      dataType: "enum",
      definition: "Power-stage arrangement. Determines whether the output can be above, below, or inverted relative to the input.",
      options: [
        { value: "buck", label: "Buck (step-down)" },
        { value: "boost", label: "Boost (step-up)" },
        { value: "buck_boost", label: "Buck-boost (non-inverting)" },
        { value: "inverting", label: "Inverting buck-boost" },
        { value: "sepic", label: "SEPIC" },
        { value: "flyback", label: "Flyback (isolated)" },
        { value: "forward", label: "Forward (isolated)" },
        { value: "full_bridge", label: "Half/full-bridge (isolated)" }
      ],
      requiredness: "required",
      level: "simple",
      comparison: "match"
    },
    {
      key: "integration",
      label: "Integration level",
      dataType: "enum",
      definition: "How much of the power stage is inside the part. This sets the external component count and the layout difficulty.",
      options: [
        { value: "integrated_switch", label: "Regulator IC with integrated switches" },
        { value: "controller", label: "Controller (external MOSFETs)" },
        { value: "power_module", label: "Power module (inductor included)" }
      ],
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "isolated",
      label: "Galvanically isolated",
      dataType: "boolean",
      definition: "There is no DC path between input and output; the transformer provides the isolation barrier.",
      notes: "Isolation voltage rating and its safety standard are separate facts; 'isolated' alone does not imply safety isolation.",
      requiredness: "optional",
      level: "engineering",
      comparison: "flag"
    },
    {
      key: "v_in",
      label: "Input voltage range",
      symbol: "V_IN",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["rec_min", "rec_max", "abs_max"],
      definition: "Input voltage over which the converter operates to specification (recommended operating range). An absolute maximum is listed separately.",
      notes:
        "Check the full input range, including transients and load dump, against rec_min/rec_max. Use abs_max only for brief surge survival, never for normal operation.",
      plausibleRange: { min: 0.1, max: 2000 },
      requiredness: "required",
      level: "simple",
      comparison: "window_covers"
    },
    {
      key: "v_out",
      label: "Output voltage range",
      symbol: "V_OUT",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["rec_min", "rec_max", "nominal"],
      definition: "Adjustable output voltage range (rec_min to rec_max), or the nominal output of a fixed-output part.",
      notes: "The achievable output can also be limited by minimum on/off time and maximum duty cycle at your input voltage and switching frequency.",
      plausibleRange: { min: -2000, max: 2000 },
      requiredness: "required",
      level: "simple",
      comparison: "window_covers"
    },
    {
      key: "output_type",
      label: "Output type",
      dataType: "enum",
      definition: "Whether the output voltage is set by external resistors or fixed internally.",
      options: [
        { value: "adjustable", label: "Adjustable" },
        { value: "fixed", label: "Fixed" }
      ],
      requiredness: "optional",
      level: "simple",
      comparison: "match"
    },
    {
      key: "i_out",
      label: "Output current rating",
      symbol: "I_OUT",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["rated"],
      conditions: ["v_in", "v_out", "t_a"],
      definition: "Continuous output current the manufacturer rates the part for, under the stated conditions.",
      deratingPolicy:
        "The headline rating may not hold at high ambient, high V_IN/V_OUT ratio, or on small copper. Confirm with the thermal derating curve and a junction-temperature estimate. Keep continuous load below the rating with margin, for example 20%.",
      plausibleRange: { min: 0.0001, max: 1000 },
      requiredness: "required",
      level: "simple",
      comparison: "at_least"
    },
    {
      key: "i_limit",
      label: "Switch current limit",
      symbol: "I_LIM",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["min", "typ", "max"],
      definition: "Peak switch or inductor current at which current limiting acts. It bounds the achievable peak load and the inductor saturation requirement.",
      notes: "Use the guaranteed minimum to check peak load capability. Use the maximum to size inductor saturation current.",
      plausibleRange: { min: 0.001, max: 1000 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "at_least"
    },
    {
      key: "efficiency",
      label: "Efficiency",
      symbol: "η",
      dataType: "quantity",
      dimension: "ratio",
      canonicalUnit: "%",
      allowedQualifiers: ["typ"],
      conditions: ["v_in", "v_out", "i_out"],
      definition: "Output power divided by input power at the stated operating point, usually read from a typical efficiency curve.",
      notes:
        "Typical only, and it varies strongly with operating point. Compare only at matching V_IN, V_OUT and load. An efficiency check can at best give a warning-level result, never a guaranteed pass.",
      plausibleRange: { min: 1, max: 100 },
      requiredness: "recommended",
      level: "simple",
      comparison: "at_least"
    },
    {
      key: "f_sw",
      label: "Switching frequency",
      symbol: "f_SW",
      dataType: "quantity",
      dimension: "frequency",
      canonicalUnit: "Hz",
      allowedQualifiers: ["min", "typ", "max", "rec_min", "rec_max"],
      definition: "Power-stage switching frequency. Fixed parts give min/typ/max; adjustable parts give the programmable range (rec_min/rec_max).",
      notes: "Higher frequency allows smaller inductors and capacitors at the cost of switching loss. Keep it out of sensitive bands (e.g. AM radio, sensor bandwidths).",
      plausibleRange: { min: 1000, max: 1e8 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "target"
    },
    {
      key: "sync_capable",
      label: "External clock synchronisation",
      dataType: "boolean",
      definition: "The switching frequency can be locked to an external clock, to control EMI or interleave several converters.",
      requiredness: "optional",
      level: "engineering",
      comparison: "flag"
    },
    {
      key: "i_q",
      label: "Quiescent current",
      symbol: "I_Q",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["typ", "max"],
      conditions: ["v_in", "t_j"],
      definition: "Supply current the converter draws while regulating with no load. Dominates battery drain at light load.",
      notes: "Definitions vary: some datasheets quote non-switching current into the IC only. Check the test condition before comparing.",
      plausibleRange: { min: 1e-9, max: 0.1 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "i_shutdown",
      label: "Shutdown current",
      symbol: "I_SD",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["typ", "max"],
      conditions: ["v_in", "t_j"],
      definition: "Input current drawn when the converter is disabled through its enable pin.",
      plausibleRange: { min: 1e-12, max: 0.01 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "v_fb_accuracy",
      label: "Feedback reference accuracy",
      dataType: "quantity",
      dimension: "ratio",
      canonicalUnit: "%",
      allowedQualifiers: ["max"],
      conditions: ["t_j"],
      definition: "Maximum deviation of the internal reference or feedback voltage from nominal, as a ± percentage over the stated temperature range.",
      notes: "Total output accuracy also includes feedback resistor tolerance, load and line regulation.",
      plausibleRange: { min: 0, max: 20 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "control_mode",
      label: "Control mode",
      dataType: "enum",
      definition: "Regulation loop architecture. It affects transient response, compensation, and light-load behaviour.",
      options: [
        { value: "peak_current_mode", label: "Peak current mode" },
        { value: "average_current_mode", label: "Average current mode" },
        { value: "voltage_mode", label: "Voltage mode" },
        { value: "constant_on_time", label: "Constant on-time (COT)" },
        { value: "hysteretic", label: "Hysteretic" }
      ],
      requiredness: "optional",
      level: "expert",
      comparison: "match"
    },
    {
      key: "features",
      label: "Features",
      dataType: "enum_set",
      definition: "Control and protection features the manufacturer documents for the part.",
      options: [
        { value: "enable_pin", label: "Enable pin" },
        { value: "power_good", label: "Power-good output" },
        { value: "soft_start", label: "Soft-start (fixed or adjustable)" },
        { value: "tracking", label: "Output tracking / sequencing" },
        { value: "spread_spectrum", label: "Spread-spectrum frequency modulation" },
        { value: "forced_pwm", label: "Forced PWM mode" },
        { value: "light_load_pfm", label: "Light-load PFM / pulse-skipping" },
        { value: "overcurrent_protection", label: "Over-current protection" },
        { value: "thermal_shutdown", label: "Thermal shutdown" },
        { value: "uvlo", label: "Under-voltage lockout" },
        { value: "output_ovp", label: "Output over-voltage protection" }
      ],
      requiredness: "optional",
      level: "engineering",
      comparison: "includes"
    },
    {
      key: "r_th_ja",
      label: "Thermal resistance, junction to ambient",
      symbol: "R_θJA",
      dataType: "quantity",
      dimension: "thermal_resistance",
      canonicalUnit: "K/W",
      allowedQualifiers: ["typ", "max"],
      conditions: ["pcb_copper_area"],
      definition: "Temperature rise of the die above ambient per watt dissipated, for the stated test board.",
      notes: "JEDEC-board values often differ greatly from a real layout. Use the manufacturer's EVM value where given.",
      plausibleRange: { min: 0.1, max: 1000 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "t_j",
      label: "Operating junction temperature",
      symbol: "T_J",
      dataType: "quantity",
      dimension: "temperature",
      canonicalUnit: "degC",
      allowedQualifiers: ["rec_min", "rec_max", "abs_max"],
      definition: "Junction temperature range over which the part is specified to operate (from the recommended operating conditions).",
      plausibleRange: { min: -273, max: 300 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "window_covers"
    },
    {
      key: "package",
      label: "Package",
      dataType: "text",
      definition: "Manufacturer package designation and pin count, e.g. SOT-23-6, HSOIC-8 PowerPAD, or QFN-16 3x3.",
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "mounting",
      label: "Mounting style",
      dataType: "enum",
      definition: "How the part attaches to the board.",
      options: [
        { value: "smd", label: "Surface mount" },
        { value: "through_hole", label: "Through-hole" },
        { value: "module", label: "Module / SIP / brick" }
      ],
      requiredness: "optional",
      level: "simple",
      comparison: "match"
    },
    {
      key: "aec_q100",
      label: "AEC-Q100 qualified",
      dataType: "boolean",
      definition: "The manufacturer states qualification to AEC-Q100, the automotive stress-test standard for integrated circuits.",
      requiredness: "optional",
      level: "engineering",
      comparison: "flag"
    }
  ]
};
