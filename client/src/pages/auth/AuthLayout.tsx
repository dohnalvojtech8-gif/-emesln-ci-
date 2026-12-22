import type { FormEvent, ReactNode } from 'react';
import { Card } from '../../components';
import { BrandMark } from '../../layout/Brand';

/** Společný rám obrazovek před vstupem do domácnosti. */
export function AuthLayout({ title, text, children, footer }: { title: string; text?: ReactNode; children?: ReactNode; footer?: ReactNode }) {
  return (
    <div className="nd-auth">
      <Card className="nd-auth__card">
        <div className="nd-auth__brand">
          <BrandMark />
          <span className="nd-brand__name">Náš domov</span>
        </div>
        <div className="nd-auth__intro">
          <h1>{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {children}
        {footer && <div className="nd-auth__footer">{footer}</div>}
      </Card>
    </div>
  );
}

export function AuthForm({ error, onSubmit, children }: { error: string | null; onSubmit: () => void; children: ReactNode }) {
  return (
    <form
      className="nd-form"
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {error && (
        <div className="nd-alert" role="alert">
          {error}
        </div>
      )}
      {children}
    </form>
  );
}
