import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

type Shared = { label: string; hint?: ReactNode; error?: string | null };

/** A labelled input. For a select or textarea, pass it as a child function: {(props) => <textarea {...props} />} */
export function Field({ label, hint, error, children, ...input }: Shared & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'> & { children?: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode }) {
  const id = useId();
  const note = error || hint;
  const a11y = { id, 'aria-describedby': note ? `${id}-note` : undefined, 'aria-invalid': error ? true : undefined };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children ? children(a11y) : <input {...input} {...a11y} />}
      {note && (
        <p id={`${id}-note`} className={error ? 'field-error' : 'field-hint'} role={error ? 'alert' : undefined}>
          {note}
        </p>
      )}
    </div>
  );
}

/** Number input with a unit and step buttons. value '' means not typed yet. */
export function NumberField({ label, hint, error, unit, value, onChange, step = 1, min = 0, max }: Shared & { unit?: string; value: number | ''; onChange: (v: number | '') => void; step?: number; min?: number; max?: number }) {
  const nudge = (by: number) => onChange(Math.min(max ?? Infinity, Math.max(min, Math.round(((value || 0) + by) * 100) / 100)));
  return (
    <Field label={label} hint={hint} error={error}>
      {(a11y) => (
        <span className="number">
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => nudge(-step)}>−</button>
          <input {...a11y} type="number" inputMode="decimal" step={step} min={min} max={max} value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
          {unit && <span className="unit">{unit}</span>}
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => nudge(step)}>+</button>
        </span>
      )}
    </Field>
  );
}
