import type { CategorySchema } from "../types";

export const connectorSchema: CategorySchema = {
  id: "connector",
  version: "0.1.0",
  status: "draft",
  label: "Connector",
  family: "interconnect",
  description:
    "Board-to-board, wire-to-board, wire-to-wire, circular, terminal block, and standard-interface connectors. Mating parts are modelled as relationships, not parameters.",
  legacyCategoryAliases: ["Connector"],
  changelog: [{ version: "0.1.0", date: "2026-12-03", summary: "Initial draft schema." }],
  parameters: [
    {
      key: "connector_type",
      label: "Connector type",
      dataType: "enum",
      definition: "Broad connection class. Determines which other parameters are meaningful.",
      options: [
        { value: "board_to_board", label: "Board-to-board" },
        { value: "wire_to_board", label: "Wire-to-board" },
        { value: "wire_to_wire", label: "Wire-to-wire" },
        { value: "pin_header", label: "Pin header / socket" },
        { value: "terminal_block", label: "Terminal block" },
        { value: "circular", label: "Circular" },
        { value: "coaxial_rf", label: "Coaxial / RF" },
        { value: "usb", label: "USB" },
        { value: "fpc_ffc", label: "FPC / FFC" },
        { value: "card_edge", label: "Card edge" },
        { value: "power", label: "High-current power" }
      ],
      requiredness: "required",
      level: "simple",
      comparison: "match"
    },
    {
      key: "series",
      label: "Series",
      dataType: "text",
      definition: "Manufacturer connector series or family name (e.g. a crimp-housing family). Mating parts normally share a series.",
      notes: "Matching series names does not guarantee mating. Use explicit mating-part relationships.",
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "positions",
      label: "Number of positions",
      dataType: "quantity",
      dimension: "count",
      canonicalUnit: "count",
      allowedQualifiers: ["nominal"],
      integer: true,
      definition: "Number of contact positions (loaded or unloaded) in the connector.",
      plausibleRange: { min: 1, max: 2000 },
      requiredness: "required",
      level: "simple",
      comparison: "target"
    },
    {
      key: "rows",
      label: "Number of rows",
      dataType: "quantity",
      dimension: "count",
      canonicalUnit: "count",
      allowedQualifiers: ["nominal"],
      integer: true,
      definition: "Number of rows the contact positions are arranged in.",
      plausibleRange: { min: 1, max: 20 },
      requiredness: "optional",
      level: "engineering",
      comparison: "target"
    },
    {
      key: "pitch",
      label: "Contact pitch",
      dataType: "quantity",
      dimension: "length",
      canonicalUnit: "m",
      allowedQualifiers: ["nominal"],
      definition: "Centre-to-centre spacing between adjacent contacts. Usually entered in mm.",
      notes: "Near-equal pitches (2.50 mm vs 2.54 mm) do not intermate. Compare with a tight tolerance.",
      plausibleRange: { min: 1e-4, max: 0.05 },
      requiredness: "required",
      level: "simple",
      comparison: "target"
    },
    {
      key: "gender",
      label: "Gender",
      dataType: "enum",
      definition: "Mating role of this connector half.",
      options: [
        { value: "plug", label: "Plug / male" },
        { value: "receptacle", label: "Receptacle / female" },
        { value: "hermaphroditic", label: "Hermaphroditic / genderless" }
      ],
      notes: "Vendors disagree on whether gender refers to the contacts or the housing. Record the vendor's term in the source fact.",
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "current_per_contact",
      label: "Current rating per contact",
      dataType: "quantity",
      dimension: "current",
      canonicalUnit: "A",
      allowedQualifiers: ["rated"],
      conditions: ["t_a", "positions_energized", "wire_cross_section"],
      definition: "Continuous current per contact under the stated conditions, usually limited by temperature rise.",
      deratingPolicy:
        "Ratings often assume a single energised contact or a specific wire gauge. Derate for all positions energised, for ambient temperature, and for the wire size actually used, per the manufacturer's derating curve. A common starting margin is 20–50%.",
      plausibleRange: { min: 0.001, max: 2000 },
      requiredness: "required",
      level: "simple",
      comparison: "at_least"
    },
    {
      key: "voltage_rating",
      label: "Voltage rating",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["rated"],
      definition: "Maximum working voltage the manufacturer rates the connector for, AC RMS or DC as stated in the source.",
      deratingPolicy:
        "A working voltage rating depends on creepage and clearance under a specific standard, pollution degree, and altitude. For safety-relevant circuits, check your end-product standard rather than relying on the catalog number.",
      notes: "Record AC vs DC and the governing standard in the source fact.",
      plausibleRange: { min: 1, max: 100000 },
      requiredness: "required",
      level: "simple",
      comparison: "at_least"
    },
    {
      key: "contact_resistance",
      label: "Contact resistance",
      dataType: "quantity",
      dimension: "resistance",
      canonicalUnit: "ohm",
      allowedQualifiers: ["max"],
      definition: "Maximum resistance across a mated contact pair, initial or after the stated conditioning.",
      plausibleRange: { min: 1e-6, max: 10 },
      requiredness: "optional",
      level: "engineering",
      comparison: "at_most"
    },
    {
      key: "insulation_resistance",
      label: "Insulation resistance",
      dataType: "quantity",
      dimension: "resistance",
      canonicalUnit: "ohm",
      allowedQualifiers: ["min"],
      conditions: ["applied_voltage"],
      definition: "Minimum resistance between adjacent contacts, or between contact and shell, at the stated test voltage.",
      plausibleRange: { min: 1e3, max: 1e16 },
      requiredness: "optional",
      level: "expert",
      comparison: "at_least"
    },
    {
      key: "dielectric_withstanding_voltage",
      label: "Dielectric withstanding voltage",
      dataType: "quantity",
      dimension: "voltage",
      canonicalUnit: "V",
      allowedQualifiers: ["min"],
      conditions: ["test_duration"],
      definition: "Test voltage the insulation withstands for the stated duration without breakdown (hipot).",
      notes: "A production test value, not a working voltage.",
      plausibleRange: { min: 10, max: 200000 },
      requiredness: "optional",
      level: "expert",
      comparison: "at_least"
    },
    {
      key: "mating_cycles",
      label: "Mating cycles",
      dataType: "quantity",
      dimension: "count",
      canonicalUnit: "count",
      allowedQualifiers: ["rated"],
      integer: true,
      definition: "Number of mate/unmate cycles over which the connector keeps its specified performance.",
      deratingPolicy:
        "Rated life assumes clean, aligned mating. Use margin if the connector will be cycled in the field (service ports, test fixtures).",
      plausibleRange: { min: 1, max: 1e7 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "at_least"
    },
    {
      key: "wire_size",
      label: "Accepted wire cross-section",
      dataType: "quantity",
      dimension: "area",
      canonicalUnit: "m^2",
      allowedQualifiers: ["rec_min", "rec_max"],
      definition: "Range of conductor cross-sections the termination accepts. Entered as AWG or mm² and stored as area.",
      notes: "AWG is a non-linear gauge scale. Convert it to area on input, never compare raw AWG numbers numerically.",
      plausibleRange: { min: 1e-9, max: 1e-3 },
      requiredness: "optional",
      level: "engineering",
      comparison: "window_covers"
    },
    {
      key: "orientation",
      label: "Orientation",
      dataType: "enum",
      definition: "Mating direction relative to the PCB, for board-mounted connectors.",
      options: [
        { value: "vertical", label: "Vertical / straight" },
        { value: "right_angle", label: "Right angle" },
        { value: "inline", label: "In-line (cable)" }
      ],
      requiredness: "optional",
      level: "simple",
      comparison: "match"
    },
    {
      key: "mounting",
      label: "Mounting style",
      dataType: "enum",
      definition: "How the connector attaches to a board, panel, or cable.",
      options: [
        { value: "smd", label: "Surface mount" },
        { value: "through_hole", label: "Through-hole" },
        { value: "press_fit", label: "Press-fit" },
        { value: "panel", label: "Panel mount" },
        { value: "cable", label: "Free-hanging (cable)" }
      ],
      requiredness: "recommended",
      level: "simple",
      comparison: "match"
    },
    {
      key: "termination",
      label: "Wire termination",
      dataType: "enum",
      definition: "Method used to attach conductors to the contacts.",
      options: [
        { value: "solder", label: "Solder" },
        { value: "crimp", label: "Crimp" },
        { value: "idc", label: "Insulation displacement (IDC)" },
        { value: "screw", label: "Screw clamp" },
        { value: "spring", label: "Spring / push-in" },
        { value: "press_fit", label: "Press-fit" }
      ],
      notes: "Crimp contacts need the manufacturer-specified tool to meet their ratings.",
      requiredness: "optional",
      level: "engineering",
      comparison: "match"
    },
    {
      key: "locking",
      label: "Positive locking",
      dataType: "boolean",
      definition: "The mated pair has a latch, screw, or bayonet that resists unmating under pull or vibration.",
      requiredness: "optional",
      level: "simple",
      comparison: "flag"
    },
    {
      key: "ingress_ratings",
      label: "Ingress protection ratings",
      dataType: "enum_set",
      definition: "IEC 60529 IP ratings the manufacturer claims, normally in the mated condition.",
      options: [
        { value: "ip54", label: "IP54" },
        { value: "ip65", label: "IP65" },
        { value: "ip66", label: "IP66" },
        { value: "ip67", label: "IP67" },
        { value: "ip68", label: "IP68" },
        { value: "ip69k", label: "IP69K" }
      ],
      notes:
        "IP ratings are not a simple ladder. IP67 (temporary immersion) does not imply IP66 (powerful water jets), so this is a set rather than an ordinal. Check whether a rating applies mated, unmated, or with a cap.",
      requiredness: "optional",
      level: "engineering",
      comparison: "includes"
    },
    {
      key: "contact_plating",
      label: "Contact plating",
      dataType: "enum",
      definition: "Finish on the contact mating area. Affects contact resistance stability, fretting, and mating-cycle life.",
      options: [
        { value: "gold", label: "Gold" },
        { value: "gold_flash", label: "Gold flash" },
        { value: "tin", label: "Tin" },
        { value: "silver", label: "Silver" }
      ],
      notes: "Avoid mating gold with tin; mixed finishes are prone to fretting corrosion.",
      requiredness: "optional",
      level: "expert",
      comparison: "match"
    },
    {
      key: "t_a",
      label: "Operating temperature range",
      symbol: "T_A",
      dataType: "quantity",
      dimension: "temperature",
      canonicalUnit: "degC",
      allowedQualifiers: ["rec_min", "rec_max"],
      definition: "Temperature range over which the connector is specified, normally including self-heating from rated current.",
      plausibleRange: { min: -273, max: 500 },
      requiredness: "recommended",
      level: "engineering",
      comparison: "window_covers"
    }
  ]
};
