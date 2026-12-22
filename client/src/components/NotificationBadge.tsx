export function NotificationBadge({ count, tone = 'gold', max = 99 }: { count: number; tone?: 'gold' | 'danger'; max?: number }) {
  if (count <= 0) return null;
  return (
    <span className={`nd-badge${tone === 'danger' ? ' nd-badge--danger' : ''}`} aria-label={`${count} nových`}>
      {count > max ? `${max}+` : count}
    </span>
  );
}

export function Pill({ tone, children }: { tone?: 'gold' | 'success' | 'danger' | 'blue' | 'violet' | 'orange'; children: React.ReactNode }) {
  return <span className={`nd-pill${tone ? ` nd-pill--${tone}` : ''}`}>{children}</span>;
}
