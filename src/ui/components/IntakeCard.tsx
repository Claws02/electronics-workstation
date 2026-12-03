import { useState } from "react";
import { ClipboardList, ShieldAlert } from "lucide-react";
import { presetsFor, runPreset, type IntakeAnswers, type IntakeInput, type UseCasePreset } from "../../domain/intake/presets";
import type { CategorySchema } from "../../domain/schema/types";
import type { Requirement } from "../../domain/types";
import type { SavedIntake } from "../state/persist";
import { UnitField } from "./UnitField";

/**
 * "What does this part need to do?" Pick a use case, answer only its questions,
 * and get drafted requirements with every number explained. All logic is in
 * domain/intake/presets.ts; this component renders it.
 */

function InputField({ input, value, onChange }: { input: IntakeInput; value: number | string | undefined; onChange: (v: number | string | undefined) => void }) {
  if (input.kind === "choice") {
    return (
      <div className="intake-field">
        <span className="field-label">{input.label}</span>
        <div className="choice-chips" role="group" aria-label={input.label}>
          {input.options.map((o) => (
            <button key={o.value} type="button" className={value === o.value ? "chip on" : "chip"} aria-pressed={value === o.value}
              onClick={() => onChange(value === o.value && !input.required ? undefined : o.value)}>{o.label}</button>
          ))}
        </div>
        <small className="field-hint">{input.help}</small>
      </div>
    );
  }
  return (
    <div className="intake-field">
      <span className="field-label">{input.label}</span>
      <UnitField param={{ dimension: input.dimension, canonicalUnit: input.canonicalUnit, plausibleRange: input.plausible }} value={typeof value === "number" ? value : undefined}
        unit={input.unit} label={input.label} placeholder={input.assumed !== undefined ? "default" : input.required ? "required" : "optional"}
        onCommit={(v) => onChange(v)} />
      <small className="field-hint">{input.help}</small>
    </div>
  );
}

function IntakeForm({ preset, schema, initial, onApply }: { preset: UseCasePreset; schema: CategorySchema; initial: IntakeAnswers; onApply: (answers: Record<string, number | string>, requirements: Requirement[]) => void }) {
  const [answers, setAnswers] = useState<IntakeAnswers>(initial);
  const [problems, setProblems] = useState<string[]>([]);
  const required = preset.inputs.filter((i) => i.required);
  const optional = preset.inputs.filter((i) => !i.required);
  const set = (k: string, v: number | string | undefined) => { setAnswers((a) => ({ ...a, [k]: v })); setProblems([]); };

  function apply() {
    const r = runPreset(preset, schema, answers);
    if (!r.ok) {
      setProblems([...r.missing.map((m) => `${m}: needed for this use case.`), ...r.errors]);
      return;
    }
    const clean: Record<string, number | string> = {};
    for (const [k, v] of Object.entries(answers)) if (v !== undefined && v !== "") clean[k] = v;
    onApply(clean, r.requirements);
  }

  return (
    <div className="intake-form">
      <p className="micro-note">{preset.summary}</p>
      {required.map((i) => <InputField key={i.key} input={i} value={answers[i.key]} onChange={(v) => set(i.key, v)} />)}
      {optional.length > 0 && (
        <details className="block-details" open={optional.some((i) => answers[i.key] !== undefined)}>
          <summary>More detail (optional): {optional.map((i) => i.label.replace(/ \(optional\)$/, "")).join(", ")}</summary>
          {optional.map((i) => <InputField key={i.key} input={i} value={answers[i.key]} onChange={(v) => set(i.key, v)} />)}
        </details>
      )}
      {problems.length > 0 && <ul className="form-errors banner-error" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      <div className="form-actions">
        <button className="primary-button" onClick={apply}><ClipboardList size={15} /> Use these requirements</button>
      </div>
    </div>
  );
}

export function IntakeCard({ schema, saved, onApply }: { schema: CategorySchema; saved?: SavedIntake; onApply: (s: SavedIntake, requirements: Requirement[]) => void }) {
  const presets = presetsFor(schema.id);
  const [picked, setPicked] = useState<string | undefined>(saved?.presetId);
  const [editing, setEditing] = useState(!saved);
  if (!presets.length) return null;
  const preset = presets.find((p) => p.id === picked);
  const savedPreset = saved ? presets.find((p) => p.id === saved.presetId) : undefined;
  const result = saved && savedPreset ? runPreset(savedPreset, schema, saved.answers) : undefined;

  return (
    <div className="intake-card">
      <div className="section-head"><h2>What does this part need to do?</h2></div>

      {!editing && result?.ok && savedPreset ? (
        <div className="intake-result">
          <p className="intake-chosen">Use case: <b>{savedPreset.label}</b> <button className="text-button small" onClick={() => setEditing(true)}>Change answers</button></p>
          <details className="input-checklist">
            <summary>Inputs: {result.checklist.filter((c) => c.status === "done").length} of {result.checklist.length} given{result.checklist.some((c) => c.status === "assumed") && <span> · {result.checklist.filter((c) => c.status === "assumed").length} assumed</span>}</summary>
            <ul>
              {result.checklist.map((c) => (
                <li key={c.key} className={`input-${c.status}`}>
                  <span className="input-mark" aria-hidden="true">{c.status === "done" ? "✓" : c.status === "assumed" ? "≈" : "–"}</span>
                  <div><strong>{c.label}</strong><small>{c.status === "done" ? c.detail : c.status === "assumed" ? c.detail : `Not given. ${c.detail}`}</small></div>
                </li>
              ))}
            </ul>
          </details>
          <ul className="plain-list intake-notes">{result.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          {result.safety.length > 0 && (
            <div className="notice notice-warn"><ShieldAlert size={18} /><div><strong>Safety</strong><ul className="plain-list">{result.safety.map((s) => <li key={s}>{s}</li>)}</ul></div></div>
          )}
        </div>
      ) : (
        <>
          <div className="choice-chips preset-chips" role="group" aria-label="Use case">
            {presets.map((p) => (
              <button key={p.id} type="button" className={picked === p.id ? "chip on" : "chip"} aria-pressed={picked === p.id} onClick={() => setPicked(p.id)}>{p.label}</button>
            ))}
          </div>
          {!preset && <p className="micro-note">Pick the closest use case. It asks only for what changes the answer, then fills in the requirements below; you can still edit them.</p>}
          {preset && (
            <IntakeForm key={preset.id} preset={preset} schema={schema} initial={saved?.presetId === preset.id ? saved.answers : {}}
              onApply={(answers, reqs) => { onApply({ presetId: preset.id, answers }, reqs); setEditing(false); }} />
          )}
          {saved && <button className="link-button" onClick={() => { setPicked(saved.presetId); setEditing(false); }}>Cancel</button>}
        </>
      )}
    </div>
  );
}
