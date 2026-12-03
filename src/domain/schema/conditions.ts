import type { DimensionId } from "../units/dimensions";

/**
 * Shared vocabulary of test / operating conditions. Parameters list the
 * condition keys that must accompany a value for it to be comparable
 * (e.g. RDS(on) is meaningless without VGS and TJ).
 */
export interface ConditionDefinition {
  key: string;
  label: string;
  dimension: DimensionId;
  canonicalUnit: string;
  definition: string;
}

const c = (key: string, label: string, dimension: DimensionId, canonicalUnit: string, definition: string): ConditionDefinition =>
  ({ key, label, dimension, canonicalUnit, definition });

export const CONDITIONS: readonly ConditionDefinition[] = [
  c("t_a", "Ambient temperature", "temperature", "degC", "Temperature of the air or environment around the part."),
  c("t_c", "Case temperature", "temperature", "degC", "Temperature of the package case or exposed pad, typically held by a heatsink in tests."),
  c("t_j", "Junction temperature", "temperature", "degC", "Semiconductor die temperature."),
  c("v_gs", "Gate-source voltage", "voltage", "V", "Gate drive voltage applied during the measurement."),
  c("v_ds", "Drain-source voltage", "voltage", "V", "Drain-source voltage applied during the measurement."),
  c("i_d", "Drain current", "current", "A", "Drain current during the measurement."),
  c("i_s", "Source (body diode) current", "current", "A", "Current through the body diode during the measurement."),
  c("pulse_width", "Pulse width", "time", "s", "Duration of a pulsed test or pulsed rating."),
  c("duty_cycle", "Duty cycle", "ratio", "%", "Fraction of time a pulsed condition is active."),
  c("v_in", "Input voltage", "voltage", "V", "Converter or device input voltage during the measurement."),
  c("v_out", "Output voltage", "voltage", "V", "Converter output voltage during the measurement."),
  c("i_out", "Output current", "current", "A", "Load current during the measurement."),
  c("f_sw", "Switching frequency", "frequency", "Hz", "Converter switching frequency during the measurement."),
  c("frequency", "Test frequency", "frequency", "Hz", "Signal or measurement frequency (e.g. capacitor ESR at 100 kHz)."),
  c("dc_bias", "DC bias voltage", "voltage", "V", "DC voltage applied across a capacitor during the measurement."),
  c("applied_voltage", "Applied voltage", "voltage", "V", "Voltage applied during a leakage or withstanding test."),
  c("test_duration", "Test duration", "time", "s", "Elapsed time before the reading (e.g. leakage after 2 minutes)."),
  c("v_dd", "Supply voltage", "voltage", "V", "Device supply voltage during the measurement."),
  c("odr", "Output data rate", "frequency", "Hz", "Sensor sampling / output data rate during the measurement."),
  c("pcb_copper_area", "PCB copper area", "area", "m^2", "Copper area of the test board used for a thermal measurement."),
  c("wire_cross_section", "Wire cross-section", "area", "m^2", "Conductor cross-section used for a connector current rating."),
  c("positions_energized", "Positions energized", "count", "count", "Number of connector contacts carrying current simultaneously."),
  c("motor_voltage", "Motor drive voltage", "voltage", "V", "Voltage applied to the motor during the measurement.")
];

const BY_KEY = new Map(CONDITIONS.map((cond) => [cond.key, cond]));

export function getCondition(key: string): ConditionDefinition | undefined {
  return BY_KEY.get(key);
}
