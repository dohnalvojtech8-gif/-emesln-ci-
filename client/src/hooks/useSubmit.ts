import { useCallback, useState } from 'react';
import { errorMessage } from '../api/client';

/** Odeslání formuláře: hlídá průběh a chybu, aby nešlo odeslat dvakrát. */
export function useSubmit(action: () => Promise<void>, fallback?: string) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  }, [action, fallback]);
  return { busy, error, submit };
}
