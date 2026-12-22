import { useEffect, useState } from 'react';
import { loadPrints, savePrint } from '../api/shopping';
import { Button, FormField, Modal } from '../components';
import { parseProduct, type ParsedProduct } from '../lib/shopping';
import { cropPhoto, recognize, type Recognized } from './recognize';

/** Přidání fotkou: „Je to Máslo?“ Ano / Ne. Když aplikace produkt nezná, zeptá se a příště ho pozná. */
export function PhotoSheet({ file, suggestions, onAdd, onClose }: { file: File; suggestions: string[]; onAdd: (product: ParsedProduct) => void; onClose: () => void }) {
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<Recognized | null>(null);
  const [failed, setFailed] = useState(false);
  const [guess, setGuess] = useState(0);
  const [name, setName] = useState('');

  useEffect(() => {
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const [photo, learned] = await Promise.all([cropPhoto(file), loadPrints()]);
        const found = await recognize(photo, learned);
        photo.close();
        if (current) setResult(found);
      } catch {
        // Bez modelu (třeba bez signálu) se produkt prostě napíše.
        if (current) setFailed(true);
      }
    })();
    return () => {
      current = false;
    };
  }, [file]);

  const confirm = (product: ParsedProduct) => {
    // Učení běží na pozadí, přidání produktu na něj nečeká.
    if (result?.print.length) savePrint(product.name, result.print).catch(() => {});
    onAdd(product);
  };
  const tip = result?.guesses[guess];
  const typed = parseProduct(name);
  const asking = failed || (result !== null && !tip);

  return (
    <Modal open title={tip ? `Je to ${tip.charAt(0).toLowerCase()}${tip.slice(1)}?` : asking ? 'Co to je?' : 'Prohlížím fotku'} onClose={onClose}>
      <div className="nd-snap">
        {url && <img src={url} alt="Vyfocený produkt" />}
        {!result && !failed && <span className="nd-spinner" role="status" aria-label="Rozpoznávám produkt" />}
      </div>
      {tip && (
        <div className="nd-yesno">
          <Button variant="primary" onClick={() => confirm({ name: tip, quantity: '', price: null })}>
            Ano, přidat
          </Button>
          <Button onClick={() => setGuess((g) => g + 1)}>Ne</Button>
        </div>
      )}
      {asking && (
        <form
          className="nd-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (typed) confirm(typed);
          }}
        >
          <p className="nd-muted nd-small">{failed ? 'Rozpoznání se teď nepovedlo. Napiš název.' : 'Tohle ještě neznám. Napiš název a příště to poznám.'}</p>
          <FormField label="Název" value={name} maxLength={80} autoComplete="off" enterKeyHint="done" placeholder="Třeba máslo 55" onChange={(e) => setName(e.target.value)} />
          {!name && suggestions.length > 0 && (
            <div className="nd-chips">
              {suggestions.slice(0, 6).map((s) => (
                <button key={s} type="button" className="nd-chip" onClick={() => confirm({ name: s, quantity: '', price: null })}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <Button type="submit" variant="primary" disabled={!typed}>
            Přidat
          </Button>
        </form>
      )}
    </Modal>
  );
}
