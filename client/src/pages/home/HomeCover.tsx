import { Camera } from 'lucide-react';
import { useRef, useState } from 'react';
import { setCover } from '../../api/household';
import { useCover } from '../../api/hooks';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { Button, Modal } from '../../components';
import { useAction } from '../../hooks/useAction';
import { displayName, formatDateLong, greeting } from '../../lib/format';

/** Úvod hlavní stránky s fotkou domu. Fotku mění správce domácnosti. */
export function HomeCover() {
  const user = useCurrentUser();
  const household = useHousehold();
  const cover = useCover().data;
  const input = useRef<HTMLInputElement>(null);
  const [asking, setAsking] = useState(false);
  const { busy, run } = useAction();
  const now = new Date();
  const save = (file: File | null) =>
    void run(() => setCover(household.id, file, cover?.path ?? null), file ? 'Fotka domu je uložená.' : 'Fotka domu je odebraná.').then((ok) => ok && setAsking(false));
  return (
    <section className={`nd-cover${cover?.url ? ' nd-cover--photo' : ''}`} aria-label="Uvítání">
      {cover?.url && <img src={cover.url} alt="" className="nd-cover__img" />}
      <div className="nd-cover__text">
        <p className="nd-welcome__eyebrow">{formatDateLong(now)}</p>
        <h2 className="nd-welcome__title">
          {greeting()}, {displayName(user)}
        </h2>
      </div>
      {household.role === 'admin' && cover && (
        <Button className="nd-cover__edit" icon={<Camera size={16} />} loading={busy} onClick={() => (cover.path ? setAsking(true) : input.current?.click())}>
          {cover.path ? 'Změnit fotku' : 'Fotka domu'}
        </Button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label="Vybrat fotku domu"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) save(file);
        }}
      />
      <Modal
        open={asking}
        title="Fotka domu"
        onClose={() => setAsking(false)}
        footer={
          <>
            <Button variant="danger" loading={busy} onClick={() => save(null)}>
              Odebrat
            </Button>
            <Button variant="primary" loading={busy} onClick={() => input.current?.click()}>
              Vybrat jinou
            </Button>
          </>
        }
      >
        <p>Fotku vidí celá domácnost na hlavní stránce.</p>
      </Modal>
    </section>
  );
}
