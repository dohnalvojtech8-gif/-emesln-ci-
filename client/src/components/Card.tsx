import type { HTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode;
  icon?: ReactNode;
  /** Odkaz na detail – každá informační karta musí umožnit otevření detailu (specifikace 3). */
  detailTo?: string;
  detailLabel?: string;
  actions?: ReactNode;
}

export function Card({ title, icon, detailTo, detailLabel = 'Detail', actions, children, className, ...rest }: CardProps) {
  return (
    <section className={['nd-card', className].filter(Boolean).join(' ')} {...rest}>
      {(title || detailTo || actions) && (
        <header className="nd-card__head">
          {title && (
            <h2 className="nd-card__title">
              {icon}
              {title}
            </h2>
          )}
          {actions}
          {detailTo && (
            <Link to={detailTo} className="nd-card__action">
              {detailLabel} <ChevronRight size={14} />
            </Link>
          )}
        </header>
      )}
      {children}
    </section>
  );
}
