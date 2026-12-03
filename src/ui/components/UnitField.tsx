import { useId, useState } from "react";
import type { QuantityParameter } from "../../domain/schema/types";
import { formatNumber } from "../../domain/units/format";
import { parseQuantity } from "../../domain/units/parse";
import { UNIT_CHOICES, fromCanonical, lookupUnit } from "../../domain/units/units";

/** Default unit for a field: the requirement's unit, else the dimension's usual one. */
type QuantityLike = Pick<QuantityParameter, "dimension" | "canonicalUnit" | "plausibleRange">;

function startUnit(param: QuantityLike, unit?: string): string {
  if (unit && lookupUnit(unit).some((d) => d.dimension === param.dimension)) return unit;
  const choices = UNIT_CHOICES[param.dimension];
  const canonical = lookupUnit(param.canonicalUnit).find((d) => d.dimension === param.dimension)?.symbol;
  return choices.find((c) => c === canonical) ?? choices[0];
}

/** Amount of a canonical value expressed in `unit`, for the number box. */
function amountIn(param: QuantityLike, value: number | undefined, unit: string): string {
  if (value === undefined) return "";
  const def = lookupUnit(unit).find((d) => d.dimension === param.dimension);
  return def ? formatNumber(fromCanonical(value, def), 6) : String(value);
}

/**
 * Number box + unit button. The first tap lands in the number (old value
 * selected, so typing replaces it); the unit is changed separately. Typing a
 * unit in the number box ("500mA") still works and moves the unit button.
 */
export function UnitField({ param, value, unit: unitProp, label, placeholder, onCommit }: {
  /** A schema parameter, or any quantity with a dimension (e.g. an intake question). */
  param: QuantityLike;
  value?: number;
  unit?: string;
  label: string;
  placeholder?: string;
  onCommit: (value: number | undefined, unit: string | undefined) => void;
}) {
  const id = useId();
  const [unit, setUnit] = useState(() => startUnit(param, unitProp));
  const [text, setText] = useState(() => amountIn(param, value, unit));
  const choices = UNIT_CHOICES[param.dimension].includes(unit) ? UNIT_CHOICES[param.dimension] : [...UNIT_CHOICES[param.dimension], unit];
  const parse = (t: string, u: string) => parseQuantity(t, { dimension: param.dimension, defaultUnit: u, plausible: param.plausibleRange });
  const parsed = text.trim() ? parse(text, unit) : undefined;
  // Bare numbers take the unit button's unit: that's expected here, so don't announce it.
  const notes = parsed?.ok ? parsed.notes.filter((n) => !n.startsWith("No unit given")) : [];
  const typedUnit = parsed?.ok && parsed.unit !== unit;
  // Allow a minus sign where values can be negative (temperatures, gate voltage).
  const canBeNegative = (param.plausibleRange?.min ?? 0) < 0;

  function commit(t: string, u: string) {
    if (!t.trim()) return onCommit(undefined, u);
    const p = parse(t, u);
    if (p.ok) onCommit(p.value, p.unit);
  }

  return (
    <div className="unit-field">
      <div className="unit-box">
        <input
          id={id}
          type="text"
          inputMode={canBeNegative ? "text" : "decimal"}
          enterKeyHint="done"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-label={label}
          aria-invalid={parsed && !parsed.ok ? true : undefined}
          aria-describedby={`${id}-help`}
          placeholder={placeholder}
          value={text}
          onFocus={(e) => { const el = e.currentTarget; requestAnimationFrame(() => el.select()); }}
          onChange={(e) => { setText(e.target.value); commit(e.target.value, unit); }}
          onBlur={() => {
            // "500mA" typed into the number box: move the unit to the button.
            const p = text.trim() ? parse(text, unit) : undefined;
            if (p?.ok && p.unit !== unit && lookupUnit(p.unit).some((d) => d.dimension === param.dimension)) {
              setUnit(p.unit);
              setText(formatNumber(p.amount, 6));
            }
          }}
        />
        <select
          className="unit-select"
          aria-label={`${label}, unit`}
          value={unit}
          onChange={(e) => {
            const u = e.target.value;
            setUnit(u);
            // Keep the number, change what it means: "500" + mA = 500 mA.
            const p = text.trim() ? parse(text, unit) : undefined;
            const t = p?.ok && typedUnit ? formatNumber(p.amount, 6) : text;
            setText(t);
            commit(t, u);
          }}
        >
          {choices.map((u) => <option key={u} value={u}>{u}</option>)}
        </select>
      </div>
      <small id={`${id}-help`} className={parsed && !parsed.ok ? "field-error" : parsed?.ok && (parsed.implausible || notes.length) ? "field-note" : "field-echo"}>
        {parsed && !parsed.ok ? parsed.error : [typedUnit && parsed?.ok ? `= ${parsed.display}` : undefined, ...notes].filter(Boolean).join(" · ")}
      </small>
    </div>
  );
}

