import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { describeRequirement, makeRequirement } from "../../domain/requirements";
import type { CategorySchema, ParameterDefinition, QuantityParameter } from "../../domain/schema/types";
import type { Requirement } from "../../domain/types";
import { formatNumber } from "../../domain/units/format";
import { UNIT_CHOICES, fromCanonical, lookupUnit } from "../../domain/units/units";
import { parseQuantity } from "../../domain/units/parse";

/**
 * Editable requirements for one category. Number fields accept units
 * ("500 mA", "3V3", "4k7"); a bare number uses the field's unit. The parsed
 * reading is always shown, so a slip like "ma" vs "MA" is visible.
 */

const COMPARISON_WORD: Record<string, string> = {
  at_least: "at least",
  at_most: "at most",
  window_covers: "must cover",
  target: "about",
  match: "is",
  includes: "includes",
  flag: "required"
};

/** Default unit for a field: the requirement's unit, else the dimension's usual one. */
function startUnit(param: QuantityParameter, unit?: string): string {
  if (unit && lookupUnit(unit).some((d) => d.dimension === param.dimension)) return unit;
  const choices = UNIT_CHOICES[param.dimension];
  const canonical = lookupUnit(param.canonicalUnit).find((d) => d.dimension === param.dimension)?.symbol;
  return choices.find((c) => c === canonical) ?? choices[0];
}

/** Amount of a canonical value expressed in `unit`, for the number box. */
function amountIn(param: QuantityParameter, value: number | undefined, unit: string): string {
  if (value === undefined) return "";
  const def = lookupUnit(unit).find((d) => d.dimension === param.dimension);
  return def ? formatNumber(fromCanonical(value, def), 6) : String(value);
}

/**
 * Number box + unit button. The first tap lands in the number (old value
 * selected, so typing replaces it); the unit is changed separately. Typing a
 * unit in the number box ("500mA") still works and moves the unit button.
 */
function UnitField({ param, value, unit: unitProp, label, placeholder, onCommit }: {
  param: QuantityParameter;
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

function ChoiceChips({ param, selected, onChange }: { param: ParameterDefinition; selected: readonly string[]; onChange: (next: string[]) => void }) {
  if (!("options" in param)) return null;
  const single = param.comparison === "match" && param.dataType !== "enum_set";
  return (
    <div className="choice-chips" role="group" aria-label={param.label}>
      {param.options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <button key={o.value} type="button" className={on ? "chip on" : "chip"} aria-pressed={on}
            onClick={() => onChange(on ? selected.filter((x) => x !== o.value) : [...selected, o.value])}>
            {o.label}
          </button>
        );
      })}
      {single && selected.length > 1 && <small className="field-echo">Any of these is acceptable.</small>}
    </div>
  );
}

function RequirementRow({ schema, req, onChange, onRemove }: { schema: CategorySchema; req: Requirement; onChange: (r: Requirement) => void; onRemove: () => void }) {
  const param = schema.parameters.find((p) => p.key === req.paramKey);
  if (!param) return null;
  const set = (patch: Partial<Requirement>) => onChange({ ...req, ...patch, origin: "user" });
  return (
    <div className="req-row">
      <div className="req-head">
        <strong>{param.label} <span className="op">{COMPARISON_WORD[param.comparison] ?? ""}</span></strong>
        <button type="button" className="icon-button small" aria-label={`Remove ${param.label}`} onClick={onRemove}><X size={15} /></button>
      </div>
      {req.rationale && <small className="req-why">{req.rationale}</small>}
      <div className="req-controls">
        {param.dataType === "quantity" && param.comparison === "window_covers" && (
          <div className="range-fields">
            <UnitField param={param} value={req.min} unit={req.unit} label={`${param.label}, lowest`} placeholder="from" onCommit={(v, u) => set({ min: v, unit: u })} />
            <span className="range-dash">to</span>
            <UnitField param={param} value={req.max} unit={req.unit} label={`${param.label}, highest`} placeholder="to" onCommit={(v, u) => set({ max: v, unit: u })} />
          </div>
        )}
        {param.dataType === "quantity" && (param.comparison === "at_least" || param.comparison === "at_most") && (
          <UnitField param={param} value={req.value} unit={req.unit} label={param.label} placeholder="value" onCommit={(v, u) => set({ value: v, unit: u })} />
        )}
        {param.dataType === "quantity" && param.comparison === "target" && (
          <div className="range-fields">
            <UnitField param={param} value={req.value} unit={req.unit} label={param.label} placeholder="target" onCommit={(v, u) => set({ value: v, unit: u })} />
            <label className="tolerance">±<input type="number" inputMode="decimal" min={0} aria-label={`${param.label} tolerance in percent`} value={req.tolerancePct ?? 10} onChange={(e) => set({ tolerancePct: Math.max(0, Number(e.target.value) || 0) })} />%</label>
          </div>
        )}
        {(param.comparison === "match" || param.comparison === "includes") && param.dataType !== "boolean" && (
          <ChoiceChips param={param} selected={req.options ?? []} onChange={(options) => set({ options })} />
        )}
        {(param.dataType === "boolean" || param.comparison === "flag") && (
          <div className="choice-chips" role="group" aria-label={param.label}>
            {[true, false].map((b) => (
              <button key={String(b)} type="button" className={(req.flag ?? true) === b ? "chip on" : "chip"} aria-pressed={(req.flag ?? true) === b} onClick={() => set({ flag: b })}>{b ? "Yes" : "No"}</button>
            ))}
          </div>
        )}
      </div>
      <label className="check-label"><input type="checkbox" checked={req.required} onChange={(e) => set({ required: e.target.checked })} /> Must have</label>
    </div>
  );
}

export function RequirementEditor({ schema, requirements, onChange }: { schema: CategorySchema; requirements: Requirement[]; onChange: (next: Requirement[]) => void }) {
  const present = new Set(requirements.map((r) => r.paramKey));
  const addable = schema.parameters.filter((p) => !present.has(p.key) && p.comparison !== "informational" && p.dataType !== "text");
  return (
    <div className="req-editor">
      {requirements.map((r, i) => (
        <RequirementRow key={`${r.paramKey}-${i}`} schema={schema} req={r}
          onChange={(next) => onChange(requirements.map((x, j) => (j === i ? next : x)))}
          onRemove={() => onChange(requirements.filter((_, j) => j !== i))} />
      ))}
      {addable.length > 0 && (
        <label className="add-check">
          <Plus size={15} />
          <select aria-label="Add a requirement" value="" onChange={(e) => {
            if (!e.target.value) return;
            onChange([...requirements, { ...makeRequirement(schema, { paramKey: e.target.value, required: false }, "user") }]);
          }}>
            <option value="">Add a requirement…</option>
            {(["simple", "engineering", "expert"] as const).map((level) => {
              const ps = addable.filter((p) => p.level === level);
              return ps.length ? (
                <optgroup key={level} label={level === "simple" ? "Common" : level === "engineering" ? "Engineering" : "Expert"}>
                  {ps.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                </optgroup>
              ) : null;
            })}
          </select>
        </label>
      )}
    </div>
  );
}

/** Read-only list (e.g. requirements derived from a project's sizing). */
export function RequirementSummary({ schema, requirements }: { schema: CategorySchema; requirements: Requirement[] }) {
  return (
    <ul className="derived">
      {requirements.map((r) => {
        const param = schema.parameters.find((p) => p.key === r.paramKey);
        if (!param) return null;
        return (
          <li key={r.paramKey}>
            <div className="derived-head"><span>{param.label}</span><b>{describeRequirement(param, r)}</b></div>
            {r.rationale && <small>{r.rationale}</small>}
          </li>
        );
      })}
    </ul>
  );
}
