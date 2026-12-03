/**
 * Canonical domain model.
 *
 * Design rule: store source facts separately from normalized engineering values.
 * Do not let an LLM invent or silently overwrite manufacturer specifications.
 */

/** Runtime list of families, so category schemas can be validated against it. */
export const COMPONENT_FAMILIES = [
  "semiconductor",
  "passive",
  "power",
  "embedded-computing",
  "sensor",
  "electromechanical",
  "interconnect",
  "protection",
  "rf-wireless",
  "display-opto",
  "thermal",
  "test-measurement",
  "pcb-material",
  "other"
] as const;

export type ComponentFamily = (typeof COMPONENT_FAMILIES)[number];

export type ComponentCategory =
  | "MOSFET"
  | "Buck regulator"
  | "Microcontroller"
  | "IMU"
  | "Connector"
  | "Capacitor"
  | "Resistor"
  | "Battery"
  | "Motor"
  | "Sensor"
  | "Other";

export type LifecycleStatus =
  | "active"
  | "not-recommended-for-new-design"
  | "obsolete"
  | "unknown";

export type DataConfidence = "manufacturer-verified" | "distributor-listed" | "community" | "inferred" | "unverified";

export type Unit =
  | "V" | "A" | "W" | "ohm" | "F" | "Hz" | "s" | "C"
  | "mm" | "g" | "kg" | "mAh" | "Ah" | "Wh" | "%" | "rpm"
  | "bit" | "count" | "dB" | "°C/W" | "°C" | "m";

export interface EngineeringValue {
  /** Canonical value used for comparison. */
  value: number | string | boolean;
  unit?: Unit | string;
  /** Human-readable display value; never used for arithmetic. */
  display?: string;
  /** Operating condition, e.g. TA=25°C, VIN=12V, pulsed. */
  condition?: string;
  /** Typical, minimum, maximum, absolute maximum, or guaranteed. */
  qualifier?: "min" | "typ" | "max" | "absolute-max" | "guaranteed" | "unknown";
  /** Link to the evidence record that supports this value. */
  sourceId?: string;
  confidence: DataConfidence;
}

export interface SourceRecord {
  id: string;
  sourceType: "datasheet" | "manufacturer-page" | "distributor" | "application-note" | "pcn" | "errata" | "research" | "manual" | "other";
  publisher: string;
  title: string;
  url?: string;
  documentRevision?: string;
  publishedAt?: string;
  retrievedAt: string;
  notes?: string;
}

export interface ComponentRecord {
  id: string;
  manufacturer: string;
  manufacturerPartNumber: string;
  name: string;
  family: ComponentFamily;
  category: ComponentCategory | string;
  description: string;
  specifications: Record<string, EngineeringValue>;
  lifecycle: LifecycleStatus;
  package?: string;
  mounting?: "SMD" | "through-hole" | "panel" | "chassis" | "module" | "other";
  operatingTemperatureC?: { min?: number; max?: number };
  datasheetUrl?: string;
  productUrl?: string;
  sources: SourceRecord[];
  lastVerifiedAt: string;
  dataCompleteness: number;
  tags: string[];
}

export type RequirementOperator = "gte" | "lte" | "eq" | "range" | "preferred";

export interface ComponentRequirement {
  key: string;
  label: string;
  operator: RequirementOperator;
  value?: number | string | boolean;
  min?: number;
  max?: number;
  unit?: string;
  required: boolean;
  weight: number;
  explanation?: string;
}

export interface SelectionProfile {
  category: string;
  useCase: string;
  requirements: ComponentRequirement[];
}

export interface RequirementEvaluation {
  key: string;
  label: string;
  status: "pass" | "fail" | "unknown" | "preference";
  actual?: EngineeringValue;
  requirement: ComponentRequirement;
  explanation: string;
}

export interface CandidateEvaluation {
  component: ComponentRecord;
  score: number;
  status: "qualified" | "conditional" | "disqualified" | "insufficient-data";
  evaluations: RequirementEvaluation[];
  warnings: string[];
}
