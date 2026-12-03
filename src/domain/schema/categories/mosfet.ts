import type { CategorySchema } from "../types";

export const mosfetSchema: CategorySchema = {
  id: "mosfet",
  version: "0.1.0",
  status: "draft",
  label: "MOSFET / power FET",
  family: "semiconductor",
  description:
    "Discrete field-effect power switches: silicon MOSFETs, SiC MOSFETs and enhancement-mode GaN FETs, used for load switching, motor drive, and power conversion. P-channel parts: enter voltages, currents and test conditions as magnitudes (–20 V is entered as 20 V); only the V_GS rating window keeps its sign.",
  legacyCategoryAliases: ["MOSFET"],
  changelog: [{ version: "0.1.0", date: "2026-12-03", summary: "Initial draft schema. (Draft edit, Phase 2A: P-channel magnitude convention stated in the description.)" }],
  parameters: [
    {
      key: "channel_type",
      label: "Channel type",
      dataType: "enum",
      definition: "Carrier polarity of the channel. N-channel conducts with gate above source; P-channel with gate below source.",
      options: [
        { value: "n_channel", label: "N-channel" },
        { value: "p_channel", label: "P-channel" }
      ],
      requiredness: "required",
      level: "simple",
      comparison: "match"
    },
    {
      key: "technology",
      label: "Semiconductor technology",
      dataType: "enum",
      definition: "Device material and structure. Determines gate-drive needs, switching speed, and voltage class.",
      options: [
        { value: "silicon", label: "Silicon (Si)" },
        { value: "silicon_carbide", label: "Silicon carbide (SiC)" },
        { value: "gallium_nitride", label: "Gallium nitride (GaN)" }
      ],
      requiredness: "recommended",
      level: "engineering",
      comparison: "match"
    },
    {
      key: "v_ds",
      label: "Drain-source voltage rating",
      symbol: "V_DSS",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["abs_max"],
      definition: "Maximum drain-source voltage the device withstands in the off state. It appears only in the absolute maximum ratings table.",
      deratingPolicy:
        "Design so the worst-case drain voltage, including switching overshoot and ringing, stays below the rating with margin. A common starting point is 20–30% margin for hard-switched or inductive loads. Confirm against your design standard.",
      plausibleRange: { min: 1, max: 10000 },
      requiredness: "required",
      level: "simple",
      comparison: "at_least"
    },
    {
      key: "v_gs",
      label: "Gate-source voltage rating",
      symbol: "V_GS",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["abs_min", "abs_max"],
      definition: "Allowed gate-source voltage limits. Exceeding them can rupture the gate oxide.",
      deratingPolicy:
        "Keep the gate drive amplitude, plus any overshoot from gate-loop inductance, inside the limits with margin. GaN and SiC parts often have narrow and asymmetric limits.",
      plausibleRange: { min: -50, max: 50 },
      requiredness: "required",
      level: "engineering",
      comparison: "window_covers"
    },
    {
      key: "v_gs_th",
      label: "Gate threshold voltage",
      symbol: "V_GS(th)",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["min", "typ", "max"],
      conditions: ["i_d", "t_j"],
      definition: "Gate voltage at which the device begins to conduct a small specified drain current. It does not mean the device is fully on.",
      notes:
        "A threshold below the drive voltage does not mean the part is fully enhanced. Check R_DS(on) at the actual gate drive voltage. Threshold falls as temperature rises.",
      plausibleRange: { min: -10, max: 10 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "r_ds_on",
      label: "On-resistance",
      symbol: "R_DS(on)",
      dataType: "quantity",
      dimension: "resistance",
      canonicalUnit: "ohm",
      allowedQualifiers: ["typ", "max"],
      conditions: ["v_gs", "i_d", "t_j"],
      definition: "Drain-source resistance when fully enhanced at the stated gate voltage. It sets conduction loss (I² × R).",
      notes:
        "Only compare at the same gate voltage. R_DS(on) rises substantially with junction temperature, so use the hot value for loss calculations.",
      plausibleRange: { min: 1e-5, max: 1000 },
      requiredness: "required",
      level: "simple",
      comparison: "at_most"
    },
    {
      key: "i_d_continuous",
      label: "Continuous drain current",
      symbol: "I_D",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["abs_max"],
      conditions: ["t_c", "t_a"],
      definition: "Maximum continuous drain current at the stated case or ambient temperature, as listed in the absolute maximum ratings.",
      deratingPolicy:
        "Headline ratings are often at T_C = 25 °C with an ideal heatsink, or are package-limited. Derate to your real case temperature and thermal path. Confirm with a power-loss and junction-temperature calculation; never rely on the I_D figure alone.",
      plausibleRange: { min: 0.001, max: 2000 },
      requiredness: "required",
      level: "simple",
      comparison: "at_least"
    },
    {
      key: "i_d_pulsed",
      label: "Pulsed drain current",
      symbol: "I_DM",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["abs_max"],
      conditions: ["pulse_width", "duty_cycle", "t_c"],
      definition: "Maximum drain current for a single pulse or low-duty-cycle pulses of the stated width.",
      deratingPolicy: "Valid only for the stated pulse width and duty cycle. Check the safe operating area (SOA) curve for your actual pulse profile.",
      plausibleRange: { min: 0.001, max: 10000 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_least"
    },
    {
      key: "q_g",
      label: "Total gate charge",
      symbol: "Q_G",
      dataType: "quantity",
      dimension: "charge",
      canonicalUnit: "C",
      allowedQualifiers: ["typ", "max"],
      conditions: ["v_gs", "v_ds", "i_d"],
      definition: "Charge the driver must deliver to switch the gate fully. Sets gate-drive power and switching speed.",
      notes: "Compare only at the same V_GS and V_DS. Gate-drive power is roughly Q_G × V_drive × f_sw.",
      plausibleRange: { min: 1e-12, max: 1e-5 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "c_iss",
      label: "Input capacitance",
      symbol: "C_iss",
      dataType: "quantity",
      dimension: "capacitance",
      canonicalUnit: "F",
      allowedQualifiers: ["typ", "max"],
      conditions: ["v_ds", "v_gs", "frequency"],
      definition: "Small-signal gate capacitance (C_GS + C_GD) at the stated drain voltage. It is voltage-dependent.",
      plausibleRange: { min: 1e-13, max: 1e-6 },
      requiredness: "optional",
      level: "expert",
      comparison: "at_most"
    },
    {
      key: "c_oss",
      label: "Output capacitance",
      symbol: "C_oss",
      dataType: "quantity",
      dimension: "capacitance",
      canonicalUnit: "F",
      allowedQualifiers: ["typ", "max"],
      conditions: ["v_ds", "v_gs", "frequency"],
      definition: "Small-signal drain capacitance (C_DS + C_GD). It drives switching loss and soft-switching behaviour.",
      plausibleRange: { min: 1e-13, max: 1e-6 },
      requiredness: "optional",
      level: "expert",
      comparison: "at_most"
    },
    {
      key: "p_d",
      label: "Power dissipation rating",
      symbol: "P_D",
      dataType: "quantity",
      dimension: "power",
      canonicalUnit: "W",
      allowedQualifiers: ["abs_max"],
      conditions: ["t_c", "t_a"],
      definition: "Maximum allowed power dissipation at the stated case or ambient temperature.",
      deratingPolicy:
        "Usually specified at T_C = 25 °C. Derate linearly to zero at T_J(max) using the junction-to-case thermal resistance, and design to your real thermal path.",
      plausibleRange: { min: 0.01, max: 10000 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_least"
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
      definition: "Temperature rise of the junction above ambient per watt dissipated, for the stated board and copper area.",
      notes: "Strongly board-dependent. Only compare values measured on comparable copper areas.",
      plausibleRange: { min: 0.1, max: 1000 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "r_th_jc",
      label: "Thermal resistance, junction to case",
      symbol: "R_θJC",
      dataType: "quantity",
      dimension: "thermal_resistance",
      canonicalUnit: "K/W",
      allowedQualifiers: ["typ", "max"],
      definition: "Temperature rise of the junction above the case (or exposed pad) per watt dissipated.",
      plausibleRange: { min: 0.01, max: 200 },
      requiredness: "optional",
      level: "expert",
      comparison: "at_most"
    },
    {
      key: "t_j",
      label: "Junction temperature range",
      symbol: "T_J",
      dataType: "quantity",
      dimension: "temperature",
      canonicalUnit: "degC",
      allowedQualifiers: ["abs_min", "abs_max", "rec_min", "rec_max"],
      definition: "Allowed junction temperature range. It is often listed as 'operating and storage temperature' in the absolute maximum table.",
      deratingPolicy:
        "Do not plan for continuous operation at T_J(max). Many design standards target a worst-case junction temperature well below it, for example 10–25 °C below. Confirm against your reliability requirement.",
      plausibleRange: { min: -273, max: 600 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "window_covers"
    },
    {
      key: "v_sd",
      label: "Body diode forward voltage",
      symbol: "V_SD",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["typ", "max"],
      conditions: ["i_s", "t_j"],
      definition: "Forward voltage of the intrinsic body diode (or reverse-conduction voltage for GaN) at the stated source current.",
      plausibleRange: { min: 0, max: 10 },
      requiredness: "optional",
      level: "expert",
      comparison: "at_most"
    },
    {
      key: "package",
      label: "Package",
      dataType: "text",
      definition: "Manufacturer package designation, e.g. TO-220, D2PAK, PowerPAK SO-8, or DFN 5x6.",
      notes: "Package names vary between manufacturers. A footprint-compatibility relationship is more reliable than matching names.",
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "mounting",
      label: "Mounting style",
      dataType: "enum",
      definition: "How the device attaches to the board or chassis.",
      options: [
        { value: "smd", label: "Surface mount" },
        { value: "through_hole", label: "Through-hole" },
        { value: "chassis", label: "Chassis / module" }
      ],
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "aec_q101",
      label: "AEC-Q101 qualified",
      dataType: "boolean",
      definition: "The manufacturer states qualification to AEC-Q101, the automotive stress-test standard for discrete semiconductors.",
      requiredness: "optional",
      level: "engineering",
      comparison: "flag"
    }
  ]
};
