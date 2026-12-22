import { useId } from 'react';

export function BrandMark({ className = 'nd-brand__mark' }: { className?: string }) {
  // Každá instance potřebuje vlastní ID gradientu (skrytý sidebar by jinak „schoval“ i gradient v hlavičce).
  const gid = `nd-brand-${useId().replace(/:/g, '')}`;
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--nd-accent-light)' }} />
          <stop offset="1" style={{ stopColor: 'var(--nd-accent-deep)' }} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" style={{ fill: 'var(--nd-surface)' }} />
      <path d="M32 13 12 30h6v20h10V38h8v12h10V30h6L32 13Z" fill="none" stroke={`url(#${gid})`} strokeWidth="3.5" strokeLinejoin="round" />
    </svg>
  );
}

export function Brand() {
  return (
    <div className="nd-brand">
      <BrandMark />
      <span className="nd-brand__name">Náš domov</span>
    </div>
  );
}
