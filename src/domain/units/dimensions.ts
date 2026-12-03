/**
 * Physical dimension contract.
 *
 * Phase 1 / Task A scope: every quantity parameter declares a dimension and the
 * canonical unit its values are stored in. Unit parsing and conversion between
 * units of the same dimension (mA -> A, rpm -> rad/s, AWG -> m^2, ...) is Task B.
 *
 * Canonical units are SI except where noted:
 * - temperature is stored in degC (datasheets are written in °C; conversion to K
 *   is affine and is handled explicitly by the unit layer, never by scaling);
 * - ratio is stored in percent (efficiency, tolerance, duty cycle);
 * - information is stored in bits (bytes convert by a factor of 8).
 *
 * Values with different dimensions must never be compared. For example,
 * charge (mAh -> C) and current (A) are different dimensions.
 */

export interface DimensionInfo {
  label: string;
  /** Unit string used for stored canonical values. */
  canonicalUnit: string;
  /** Human-readable symbol for display; never used for arithmetic. */
  displaySymbol: string;
}

export const DIMENSIONS = {
  voltage: { label: "Voltage", canonicalUnit: "V", displaySymbol: "V" },
  current: { label: "Current", canonicalUnit: "A", displaySymbol: "A" },
  power: { label: "Power", canonicalUnit: "W", displaySymbol: "W" },
  resistance: { label: "Resistance", canonicalUnit: "ohm", displaySymbol: "Ω" },
  capacitance: { label: "Capacitance", canonicalUnit: "F", displaySymbol: "F" },
  inductance: { label: "Inductance", canonicalUnit: "H", displaySymbol: "H" },
  charge: { label: "Electric charge", canonicalUnit: "C", displaySymbol: "C" },
  energy: { label: "Energy", canonicalUnit: "J", displaySymbol: "J" },
  frequency: { label: "Frequency", canonicalUnit: "Hz", displaySymbol: "Hz" },
  time: { label: "Time", canonicalUnit: "s", displaySymbol: "s" },
  temperature: { label: "Temperature", canonicalUnit: "degC", displaySymbol: "°C" },
  thermal_resistance: { label: "Thermal resistance", canonicalUnit: "K/W", displaySymbol: "K/W" },
  length: { label: "Length", canonicalUnit: "m", displaySymbol: "m" },
  area: { label: "Area", canonicalUnit: "m^2", displaySymbol: "m²" },
  mass: { label: "Mass", canonicalUnit: "kg", displaySymbol: "kg" },
  force: { label: "Force", canonicalUnit: "N", displaySymbol: "N" },
  torque: { label: "Torque", canonicalUnit: "N*m", displaySymbol: "N·m" },
  angle: { label: "Plane angle", canonicalUnit: "rad", displaySymbol: "rad" },
  angular_velocity: { label: "Angular velocity", canonicalUnit: "rad/s", displaySymbol: "rad/s" },
  acceleration: { label: "Acceleration", canonicalUnit: "m/s^2", displaySymbol: "m/s²" },
  acceleration_noise_density: {
    label: "Acceleration noise density",
    canonicalUnit: "m/s^2/sqrt(Hz)",
    displaySymbol: "m/s²/√Hz"
  },
  angular_rate_noise_density: {
    label: "Angular-rate noise density",
    canonicalUnit: "rad/s/sqrt(Hz)",
    displaySymbol: "rad/s/√Hz"
  },
  speed_constant: { label: "Motor speed constant", canonicalUnit: "rad/s/V", displaySymbol: "rad/s/V" },
  torque_constant: { label: "Motor torque constant", canonicalUnit: "N*m/A", displaySymbol: "N·m/A" },
  information: { label: "Information / memory size", canonicalUnit: "bit", displaySymbol: "bit" },
  data_rate: { label: "Data rate", canonicalUnit: "bit/s", displaySymbol: "bit/s" },
  ratio: { label: "Ratio", canonicalUnit: "%", displaySymbol: "%" },
  count: { label: "Count", canonicalUnit: "count", displaySymbol: "" }
} as const satisfies Record<string, DimensionInfo>;

export type DimensionId = keyof typeof DIMENSIONS;

export function isDimensionId(value: unknown): value is DimensionId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(DIMENSIONS, value);
}
