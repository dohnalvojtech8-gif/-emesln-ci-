import { Link } from 'react-router-dom';
import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'default' | 'primary' | 'ghost' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: ReactNode;
  block?: boolean;
  loading?: boolean;
}

export function Button({ variant = 'default', icon, block, loading, className, children, disabled, type = 'button', ...rest }: ButtonProps) {
  const cls = ['nd-btn', variant !== 'default' && `nd-btn--${variant}`, block && 'nd-btn--block', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className="nd-spinner" style={{ width: 16, height: 16, borderWidth: 2 }} aria-hidden /> : icon}
      {children}
    </button>
  );
}

export function IconButton({ label, icon, className, ...rest }: Omit<ButtonProps, 'children'> & { label: string; icon: ReactNode }) {
  return <Button aria-label={label} title={label} icon={icon} className={['nd-icon-btn', className].filter(Boolean).join(' ')} {...rest} />;
}

/** Odkaz vypadající jako tlačítko (navigace, ne akce). */
export function LinkButton({ to, variant = 'default', children }: { to: string; variant?: Variant; children: ReactNode }) {
  return (
    <Link to={to} className={['nd-btn', variant !== 'default' && `nd-btn--${variant}`].filter(Boolean).join(' ')}>
      {children}
    </Link>
  );
}
