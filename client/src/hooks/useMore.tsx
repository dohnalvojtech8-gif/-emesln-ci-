import { useState } from 'react';
import { Button } from '../components';

/** Dlouhý seznam ukáže po částech, aby se i na starším telefonu vykreslil hned. */
export function useMore<T>(list: T[], step = 60) {
  const [count, setCount] = useState(step);
  const rest = list.length - count;
  const more = rest > 0 && (
    <div className="nd-more-rows">
      <Button onClick={() => setCount(count + step)}>Zobrazit další ({rest})</Button>
    </div>
  );
  return [list.slice(0, count), more] as const;
}
