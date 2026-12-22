import { Mic } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, FormField, Modal } from '../components';
import { parseProducts, productText, type ParsedProduct } from '../lib/shopping';
import { listen } from './speech';

/** Přidání hlasem: aplikace poslouchá, ukáže, co slyšela, a zeptá se Ano / Ne. */
export function VoiceSheet({ onAdd, onClose }: { onAdd: (products: ParsedProduct[]) => void; onClose: () => void }) {
  const [round, setRound] = useState(0);
  const [text, setText] = useState('');
  const [heard, setHeard] = useState<ParsedProduct[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      listen({
        onText: setText,
        onDone: (said) => {
          const products = parseProducts(said);
          if (products.length) setHeard(products);
          else setError('Nerozuměl jsem názvu produktu. Zkus to znovu.');
        },
        onError: setError,
      }),
    [round],
  );
  const again = () => {
    setText('');
    setHeard(null);
    setError(null);
    setRound((r) => r + 1);
  };

  return (
    <Modal open title={heard ? 'Rozumím správně?' : 'Řekni, co koupit'} onClose={onClose}>
      {heard ? (
        <>
          <ul className="nd-heard">
            {heard.map((p, i) => (
              <li key={i}>{productText(p)}</li>
            ))}
          </ul>
          <div className="nd-yesno">
            <Button variant="primary" onClick={() => onAdd(heard)}>
              Ano, přidat
            </Button>
            <Button onClick={again}>Ne, znovu</Button>
          </div>
        </>
      ) : error ? (
        <TypeInstead message={error} onAgain={again} onAdd={onAdd} />
      ) : (
        <div className="nd-listening" role="status">
          <span className="nd-listening__mic">
            <Mic size={30} aria-hidden />
          </span>
          <strong>{text || 'Poslouchám…'}</strong>
          <span className="nd-muted nd-small">Třeba „máslo 55 a dvě mléka“</span>
        </div>
      )}
    </Modal>
  );
}

/** Když hlas nejde, zůstane pole, do kterého se dá psát nebo diktovat klávesnicí telefonu. */
function TypeInstead({ message, onAgain, onAdd }: { message: string; onAgain: () => void; onAdd: (products: ParsedProduct[]) => void }) {
  const [text, setText] = useState('');
  const products = parseProducts(text);
  return (
    <form
      className="nd-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (products.length) onAdd(products);
      }}
    >
      <p className="nd-muted">{message}</p>
      <FormField label="Napiš nebo nadiktuj klávesnicí" value={text} autoComplete="off" enterKeyHint="done" onChange={(e) => setText(e.target.value)} />
      <div className="nd-yesno">
        <Button type="submit" variant="primary" disabled={!products.length}>
          Přidat
        </Button>
        <Button icon={<Mic size={16} />} onClick={onAgain}>
          Zkusit znovu
        </Button>
      </div>
    </form>
  );
}
