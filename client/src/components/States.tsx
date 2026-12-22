import { AlertTriangle, Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { ApiError } from '../api/client';
import { Button } from './Button';

export function EmptyState({ title, text, icon, action }: { title: string; text?: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="nd-state">
      <span className="nd-state__icon">{icon ?? <Inbox size={20} />}</span>
      <p className="nd-state__title">{title}</p>
      {text && <p className="nd-state__text">{text}</p>}
      {action}
    </div>
  );
}

export function LoadingState({ label = 'Načítám…', rows }: { label?: string; rows?: number }) {
  if (rows) {
    return (
      <div aria-busy="true" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="nd-skeleton" style={{ width: `${90 - ((i * 17) % 35)}%` }} />
        ))}
      </div>
    );
  }
  return (
    <div className="nd-state" aria-busy="true">
      <span className="nd-spinner" aria-hidden />
      <p className="nd-state__text">{label}</p>
    </div>
  );
}

export function ErrorState({ error, onRetry, title = 'Data se nepodařilo načíst' }: { error?: unknown; onRetry?: () => void; title?: string }) {
  const message = error instanceof ApiError ? error.message : 'Zkuste to prosím znovu.';
  return (
    <div className="nd-state nd-state--error" role="alert">
      <span className="nd-state__icon">
        <AlertTriangle size={20} />
      </span>
      <p className="nd-state__title">{title}</p>
      <p className="nd-state__text">{message}</p>
      {onRetry && <Button onClick={onRetry}>Zkusit znovu</Button>}
    </div>
  );
}
