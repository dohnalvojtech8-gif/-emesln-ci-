import { saveShoppingInput } from '../../api/profile';
import { useAuth, useCurrentUser } from '../../auth/AuthContext';
import { Switch } from '../../components';
import { useAction } from '../../hooks/useAction';

/** Focení a hlas v nákupu si zapíná každý sám za sebe. */
export function ShoppingSettings() {
  const user = useCurrentUser();
  const { refresh } = useAuth();
  const { busy, run } = useAction();
  const save = (patch: { shopping_photo?: boolean; shopping_voice?: boolean }) =>
    void run(async () => {
      await saveShoppingInput(user.id, patch);
      await refresh();
    });
  return (
    <div>
      <Switch
        label="Přidat produkt fotkou"
        text="Fotku rozpoznává přímo tvůj telefon, nikam se neposílá ani neukládá. Napoprvé si stáhne asi 15 MB."
        checked={user.settings.shoppingPhoto}
        disabled={busy}
        onChange={(on) => save({ shopping_photo: on })}
      />
      <Switch
        label="Přidat produkt hlasem"
        text="Řeč na text převádí služba tvého telefonu nebo prohlížeče, tedy Apple nebo Google."
        checked={user.settings.shoppingVoice}
        disabled={busy}
        onChange={(on) => save({ shopping_voice: on })}
      />
    </div>
  );
}
