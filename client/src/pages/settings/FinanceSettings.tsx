import { Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { createCategory, deleteTile, saveTile, updateCategory, useCategories, useHomeTiles, type Category, type HomeTile } from '../../api/finance';
import { useCurrentUser, useHousehold } from '../../auth/AuthContext';
import { Button, FormField, IconButton, LoadingState, Pill, Segmented } from '../../components';
import { MoneyField } from '../../finance/fields';
import { FormModal } from '../../finance/FormModal';
import { useAction } from '../../hooks/useAction';
import { todayISO } from '../../lib/dates';
import { CATEGORY_ICONS, categoryIcon } from '../../lib/icons';
import { formatMoney, parseMoney, toInput } from '../../lib/money';

function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <fieldset className="nd-fieldset">
      <legend className="nd-field__label">Ikona</legend>
      <div className="nd-chips">
        {Object.entries(CATEGORY_ICONS).map(([name, Icon]) => (
          <button key={name} type="button" className="nd-chip nd-chip--icon" aria-label={`Ikona ${name}`} aria-pressed={name === value} onClick={() => onChange(name)}>
            <Icon size={18} aria-hidden />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function CategoryForm({ edit, onClose }: { edit?: Category; onClose: () => void }) {
  const user = useCurrentUser();
  const household = useHousehold();
  const admin = household.role === 'admin';
  const [name, setName] = useState(edit?.name ?? '');
  const [icon, setIcon] = useState(edit?.icon ?? 'tag');
  const [kind, setKind] = useState<'expense' | 'income'>((edit?.kind as 'expense') ?? 'expense');
  const [shared, setShared] = useState(admin);
  const { busy, run } = useAction();
  const submit = async () => {
    const save = () => (edit ? updateCategory(edit.id, { name: name.trim(), icon }) : createCategory({ name, icon, kind, ...(shared ? { householdId: household.id } : { ownerId: user.id }) }));
    if (await run(save, 'Kategorie je uložená.')) onClose();
  };
  return (
    <FormModal title={edit ? 'Upravit kategorii' : 'Nová kategorie'} submit="Uložit" busy={busy} error={name.trim() ? null : 'Napiš název.'} onSubmit={() => void (name.trim() && submit())} onClose={onClose}>
      <FormField label="Název" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      <IconPicker value={icon} onChange={setIcon} />
      {!edit && (
        <Segmented
          label="Druh kategorie"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'expense', label: 'Výdaje' },
            { value: 'income', label: 'Příjmy' },
          ]}
        />
      )}
      {!edit && admin && (
        <label className="nd-check">
          <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          Společná pro celou domácnost
        </label>
      )}
      {edit && (
        <Button variant="ghost" onClick={() => void run(() => updateCategory(edit.id, { archived: !edit.archived }), edit.archived ? 'Kategorie je zase v nabídce.' : 'Kategorie je skrytá.').then((ok) => ok && onClose())}>
          {edit.archived ? 'Vrátit do nabídky' : 'Skrýt z nabídky'}
        </Button>
      )}
    </FormModal>
  );
}

const COLORS: { value: string; label: string }[] = [
  { value: 'violet', label: 'Fialová' },
  { value: 'blue', label: 'Modrá' },
  { value: 'green', label: 'Zelená' },
  { value: 'orange', label: 'Oranžová' },
  { value: 'red', label: 'Červená' },
  { value: 'gold', label: 'Zlatá' },
];

function TileForm({ edit, position, onClose }: { edit?: HomeTile; position: number; onClose: () => void }) {
  const household = useHousehold();
  const categories = (useCategories().data ?? []).filter((c) => c.kind === 'expense' && !c.owner_id && !c.archived);
  const [name, setName] = useState(edit?.name ?? '');
  const [icon, setIcon] = useState(edit?.icon ?? 'tag');
  const [color, setColor] = useState(edit?.color ?? 'violet');
  const [ids, setIds] = useState<string[]>(edit?.category_ids ?? []);
  const [plan, setPlan] = useState(toInput(edit?.monthly_plan));
  const [order, setOrder] = useState(String(edit?.position ?? position));
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const submit = async () => {
    const amount = plan.trim() ? parseMoney(plan) : null;
    if (!name.trim()) return setError('Napiš název dlaždice.');
    if (plan.trim() && !amount) return setError('Plán není platná částka.');
    if (!edit?.is_rest && !ids.length) return setError('Vyber alespoň jednu kategorii.');
    setError(null);
    const save = () => saveTile(household.id, { name: name.trim(), icon, color, category_ids: ids, monthly_plan: amount, position: Number(order) || position }, edit?.id);
    if (await run(save, 'Dlaždice je uložená.')) onClose();
  };
  return (
    <FormModal title={edit ? 'Upravit dlaždici' : 'Nová dlaždice'} submit="Uložit" error={error} busy={busy} onSubmit={() => void submit()} onClose={onClose}>
      <FormField label="Název" value={name} maxLength={30} onChange={(e) => setName(e.target.value)} />
      {edit?.is_rest ? (
        <p className="nd-muted nd-small">Tahle dlaždice sčítá všechno, co nepatří do žádné jiné.</p>
      ) : (
        <fieldset className="nd-fieldset">
          <legend className="nd-field__label">Které kategorie sčítá</legend>
          <div className="nd-chips">
            {categories.map((c) => (
              <button key={c.id} type="button" className="nd-chip" aria-pressed={ids.includes(c.id)} onClick={() => setIds(ids.includes(c.id) ? ids.filter((x) => x !== c.id) : [...ids, c.id])}>
                {c.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <MoneyField label="Měsíční plán (nepovinné)" value={plan} onChange={setPlan} hint="Bez plánu se porovnává s tím, co je na měsíc naplánované." />
      <IconPicker value={icon} onChange={setIcon} />
      <div className="nd-form__row">
        <FormField as="select" label="Barva" value={color} onChange={(e) => setColor(e.target.value)}>
          {COLORS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </FormField>
        <FormField label="Pořadí" inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} />
      </div>
      {edit && !edit.is_rest && (
        <Button variant="danger" loading={busy} onClick={() => void run(() => deleteTile(edit.id), 'Dlaždice je odebraná.').then((ok) => ok && onClose())}>
          Odebrat dlaždici
        </Button>
      )}
    </FormModal>
  );
}

export function FinanceSettings() {
  const user = useCurrentUser();
  const admin = useHousehold().role === 'admin';
  const categories = useCategories();
  const tiles = useHomeTiles(todayISO());
  const [category, setCategory] = useState<Category | 'new' | null>(null);
  const [tile, setTile] = useState<HomeTile | 'new' | null>(null);
  if (!categories.data || !tiles.data) return <LoadingState rows={5} />;
  const custom = categories.data.filter((c) => !c.key);
  return (
    <div className="nd-stack">
      <section>
        <h3 className="nd-subtitle">Dlaždice na hlavní stránce</h3>
        <p className="nd-muted nd-small">Ukazují, kolik se za měsíc zaplatilo. {admin ? 'Pojmenuj a poskládej si je podle sebe.' : 'Měnit je může správce domácnosti.'}</p>
        <ul className="nd-rows">
          {tiles.data.map((t) => {
            const Icon = categoryIcon(t.icon);
            return (
              <li key={t.id} className="nd-row">
                <span className={`nd-row__icon nd-row__icon--${t.color}`} aria-hidden>
                  <Icon size={17} />
                </span>
                <span className="nd-row__text">
                  <strong>{t.name}</strong>
                  <span>{t.is_rest ? 'Všechno ostatní' : categories.data.filter((c) => t.category_ids.includes(c.id)).map((c) => c.name).join(', ')}</span>
                </span>
                {t.monthly_plan && <span className="nd-muted nd-small">plán {formatMoney(t.monthly_plan)}</span>}
                {admin && <IconButton variant="ghost" label={`Upravit dlaždici ${t.name}`} icon={<Pencil size={16} />} onClick={() => setTile(t)} />}
              </li>
            );
          })}
        </ul>
        {admin && (
          <Button icon={<Plus size={16} />} onClick={() => setTile('new')}>
            Přidat dlaždici
          </Button>
        )}
      </section>
      <section>
        <h3 className="nd-subtitle">Vlastní kategorie</h3>
        <p className="nd-muted nd-small">Základní kategorie jsou připravené, tady si přidáš další.</p>
        <ul className="nd-rows">
          {custom.map((c) => {
            const Icon = categoryIcon(c.icon);
            return (
              <li key={c.id} className={`nd-row${c.archived ? ' nd-row--cancelled' : ''}`}>
                <span className="nd-row__icon" aria-hidden>
                  <Icon size={17} />
                </span>
                <span className="nd-row__text">
                  <strong>{c.name}</strong>
                  <span>{c.kind === 'income' ? 'Příjmy' : 'Výdaje'}</span>
                </span>
                <Pill tone={c.owner_id ? 'violet' : 'success'}>{c.owner_id ? 'Jen moje' : 'Společná'}</Pill>
                {(c.owner_id === user.id || admin) && <IconButton variant="ghost" label={`Upravit kategorii ${c.name}`} icon={<Pencil size={16} />} onClick={() => setCategory(c)} />}
              </li>
            );
          })}
        </ul>
        <Button icon={<Plus size={16} />} onClick={() => setCategory('new')}>
          Přidat kategorii
        </Button>
      </section>
      {category && <CategoryForm edit={category === 'new' ? undefined : category} onClose={() => setCategory(null)} />}
      {tile && <TileForm edit={tile === 'new' ? undefined : tile} position={tiles.data.length + 1} onClose={() => setTile(null)} />}
    </div>
  );
}
