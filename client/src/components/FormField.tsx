import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

interface BaseProps {
  label: string;
  hint?: ReactNode;
  error?: string;
}

type InputProps = BaseProps & { as?: 'input' } & InputHTMLAttributes<HTMLInputElement>;
type TextareaProps = BaseProps & { as: 'textarea' } & TextareaHTMLAttributes<HTMLTextAreaElement>;
type SelectProps = BaseProps & { as: 'select'; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>;

export type FormFieldProps = InputProps | TextareaProps | SelectProps;

export function FormField(props: FormFieldProps) {
  const id = useId();
  const { label, hint, error } = props;
  const describedBy = [hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(' ') || undefined;
  const common = { id, className: 'nd-field__control', 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy };

  let control: ReactNode;
  if (props.as === 'textarea') {
    const { label: _l, hint: _h, error: _e, as: _a, ...rest } = props;
    control = <textarea {...common} {...rest} />;
  } else if (props.as === 'select') {
    const { label: _l, hint: _h, error: _e, as: _a, children, ...rest } = props;
    control = (
      <select {...common} {...rest}>
        {children}
      </select>
    );
  } else {
    const { label: _l, hint: _h, error: _e, as: _a, ...rest } = props;
    control = <input {...common} {...rest} />;
  }

  return (
    <div className="nd-field">
      <label className="nd-field__label" htmlFor={id}>
        {label}
      </label>
      {control}
      {hint && !error && (
        <span id={`${id}-hint`} className="nd-field__hint">
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-err`} className="nd-field__error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
