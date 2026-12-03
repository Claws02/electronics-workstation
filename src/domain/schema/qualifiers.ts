/**
 * Value qualifiers. A parameter key names a quantity (e.g. `v_in`); the qualifier
 * on each stored value says what kind of number it is. Keys must not encode the
 * qualifier (no `v_in_max`), so min/typ/max/absolute/recommended values of one
 * quantity stay together and cannot be confused.
 */

export const QUALIFIERS = {
  min: {
    label: "Minimum (guaranteed)",
    kind: "guaranteed",
    bound: "lower",
    description: "Guaranteed minimum from the electrical characteristics table, under the stated test conditions."
  },
  typ: {
    label: "Typical",
    kind: "typical",
    bound: "none",
    description: "Typical or characterized value. Not guaranteed; never treat as a limit."
  },
  max: {
    label: "Maximum (guaranteed)",
    kind: "guaranteed",
    bound: "upper",
    description: "Guaranteed maximum from the electrical characteristics table, under the stated test conditions."
  },
  rec_min: {
    label: "Recommended operating minimum",
    kind: "recommended",
    bound: "lower",
    description: "Lower edge of the recommended operating conditions. The basis for normal-operation checks."
  },
  rec_max: {
    label: "Recommended operating maximum",
    kind: "recommended",
    bound: "upper",
    description: "Upper edge of the recommended operating conditions. The basis for normal-operation checks."
  },
  abs_min: {
    label: "Absolute minimum rating",
    kind: "limit",
    bound: "lower",
    description: "Stress limit. Exceeding it may cause permanent damage. Not a design target."
  },
  abs_max: {
    label: "Absolute maximum rating",
    kind: "limit",
    bound: "upper",
    description: "Stress limit. Exceeding it may cause permanent damage. Not a design target; apply derating."
  },
  rated: {
    label: "Rated",
    kind: "limit",
    bound: "upper",
    description:
      "Manufacturer rating (e.g. rated voltage, rated current) under stated conditions. A rating to be derated, not an operating point."
  },
  nominal: {
    label: "Nominal",
    kind: "nominal",
    bound: "none",
    description: "Nominal or catalog value (e.g. capacitance, memory size, pitch). Tolerance is described separately."
  }
} as const;

export type Qualifier = keyof typeof QUALIFIERS;
export type QualifierKind = (typeof QUALIFIERS)[Qualifier]["kind"];

export function isQualifier(value: unknown): value is Qualifier {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(QUALIFIERS, value);
}

/** Qualifiers that are stress limits or ratings, which need a derating policy before use as a constraint. */
export function isLimitQualifier(q: Qualifier): boolean {
  return QUALIFIERS[q].kind === "limit";
}
