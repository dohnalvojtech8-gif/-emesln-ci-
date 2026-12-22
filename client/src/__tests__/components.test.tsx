import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuditItem, Member } from '../api/types';
import { ActivityTimeline, DataTable, EmptyState, ErrorBoundary, FormField, NotificationBadge, ProfileAvatar, Segmented } from '../components';
import { formatDateLong, formatRelative, initials } from '../lib/format';

afterEach(cleanup);

describe('design systém', () => {
  it('FormField propojí popisek, nápovědu a chybu s ovládacím prvkem', () => {
    render(<FormField label="Jméno" error="Povinné" defaultValue="" />);
    const input = screen.getByLabelText('Jméno');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('Povinné');
    expect(input.getAttribute('aria-describedby')).toContain(screen.getByRole('alert').id);
  });

  it('NotificationBadge se při nule nezobrazí a velká čísla zkrátí', () => {
    const { container, rerender } = render(<NotificationBadge count={0} />);
    expect(container.textContent).toBe('');
    rerender(<NotificationBadge count={150} />);
    expect(container.textContent).toBe('99+');
  });

  it('ProfileAvatar zobrazí iniciály a stav', () => {
    render(<ProfileAvatar person={{ firstName: 'Petr', lastName: 'Novák' }} showStatus online />);
    expect(screen.getByRole('img', { name: 'Petr Novák, online' }).textContent).toBe('PN');
  });

  it('Segmented hlásí změnu a označí aktivní volbu', () => {
    const onChange = vi.fn();
    render(
      <Segmented label="Filtr" value="a" onChange={onChange} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />,
    );
    expect(screen.getByRole('button', { name: 'A' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'B' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('DataTable ukáže prázdný stav a stránkování', () => {
    const onPage = vi.fn();
    const { rerender } = render(
      <DataTable columns={[]} rows={[]} rowKey={() => ''} empty={<EmptyState title="Nic tu není" />} />,
    );
    expect(screen.getByText('Nic tu není')).toBeTruthy();
    rerender(
      <DataTable
        columns={[{ key: 'n', header: 'Název', render: (r: { n: string }) => r.n }]}
        rows={[{ n: 'Řádek' }]}
        rowKey={(r) => r.n}
        pagination={{ page: 1, limit: 1, total: 3, onPage }}
      />,
    );
    expect(screen.getByText('Strana 1 z 3 · 3 záznamů')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Předchozí' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Další/ }));
    expect(onPage).toHaveBeenCalledWith(2);
  });

  it('ActivityTimeline zobrazí autora podle přezdívky', () => {
    const members: Member[] = [{ id: 'u1', firstName: 'Jan', lastName: 'Novák', nickname: 'Honza', accent: 'blue', avatarUrl: null, role: 'member', joinedAt: '2026-12-22T12:00:00Z' }];
    const items: AuditItem[] = [
      { eventId: 'e1', userId: 'u1', at: new Date().toISOString(), operation: 'update', entityType: 'profile', entityId: 'p', scope: 'shared', summary: 'Úprava profilu', before: null, after: null },
    ];
    render(
      <MemoryRouter>
        <ActivityTimeline items={items} members={members} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Úprava profilu')).toBeTruthy();
    expect(screen.getByText('Honza · Úprava')).toBeTruthy();
    expect(screen.getByText('právě teď')).toBeTruthy();
  });
});

describe('formátování', () => {
  it('relativní čas a iniciály', () => {
    const now = Date.parse('2026-12-22T12:00:00Z');
    expect(formatRelative('2026-12-22T11:00:00Z', now)).toBe('před 1 hodinou');
    expect(formatRelative('2026-12-20T12:00:00Z', now)).toBe('předevčírem');
    expect(initials({ firstName: 'tomáš', lastName: 'novák' })).toBe('TN');
  });
  it('dlouhé datum začíná velkým písmenem, měsíc malým', () => {
    expect(formatDateLong(new Date('2026-12-22T12:00:00Z'))).toMatch(/^Úterý 22\. prosince 2026$/);
  });
});

describe('ErrorBoundary', () => {
  it('chyba na stránce ukáže zprávu a přechodem jinam zmizí', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Broken = () => {
      throw new Error('technická chyba');
    };
    const view = render(<ErrorBoundary resetKey="/a"><Broken /></ErrorBoundary>);
    expect(screen.getByRole('alert').textContent).toMatch(/nepovedla otevřít/);
    expect(screen.queryByText(/technická/)).toBeNull();
    view.rerender(<ErrorBoundary resetKey="/b"><p>Jiná stránka</p></ErrorBoundary>);
    expect(screen.getByText('Jiná stránka')).toBeTruthy();
    quiet.mockRestore();
  });
});
