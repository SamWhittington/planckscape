import type { Control, State } from './view';

/** How many digits a slider shows: those that its step can change. */
const digits = (step: number) => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));

/** One control of a view, as its manifest describes it. */
export function Field({
  name,
  control: c,
  value,
  onChange,
}: {
  name: string;
  control: Control;
  value: State[string];
  onChange: (value: State[string]) => void;
}) {
  if (c.kind === 'numbers') return null;
  if (c.kind === 'toggle')
    return (
      <label className="toggle" title={c.hint}>
        <span>{c.label}</span>
        <input
          type="checkbox"
          role="switch"
          name={name}
          checked={value as boolean}
          onChange={(e) => onChange(e.target.checked)}
        />
      </label>
    );
  if (c.kind === 'choice')
    return (
      <fieldset className="field" title={c.hint}>
        <legend>{c.label}</legend>
        <div className="choice">
          {Object.entries(c.options).map(([option, label]) => (
            <label key={option}>
              <input
                type="radio"
                name={name}
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  const text = `${(value as number).toFixed(digits(c.step))}${c.unit && `\u202f${c.unit}`}`;
  return (
    <label className="field" title={c.hint}>
      <span className="name">
        {c.label}
        <output>{text}</output>
      </span>
      <input
        type="range"
        name={name}
        min={c.min}
        max={c.max}
        step={c.step}
        value={value as number}
        aria-valuetext={text}
        style={{ '--at': `${(100 * ((value as number) - c.min)) / (c.max - c.min)}%` } as object}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}
