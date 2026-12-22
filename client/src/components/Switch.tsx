import { useId, type ReactNode } from 'react';

/** Vypínač s popiskem přes celý řádek, aby se na telefonu snadno trefil. */
export function Switch({ label, text, checked, disabled, onChange }: { label: string; text?: ReactNode; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <label className="nd-switch" htmlFor={id}>
      <span className="nd-switch__text">
        <strong>{label}</strong>
        {text && <span id={`${id}-t`}>{text}</span>}
      </span>
      <input id={id} type="checkbox" role="switch" aria-label={label} aria-describedby={text ? `${id}-t` : undefined} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="nd-switch__track" aria-hidden />
    </label>
  );
}
