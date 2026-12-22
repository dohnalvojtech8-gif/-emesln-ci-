import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Chybí VITE_SUPABASE_URL nebo VITE_SUPABASE_PUBLISHABLE_KEY (viz .env.example).');

const hash = new URLSearchParams(window.location.hash.slice(1));
/** Aplikaci otevřel odkaz pro obnovu hesla. Zjišťujeme to dřív, než klient adresu vyčistí. */
export const openedFromRecovery = hash.get('type') === 'recovery' && hash.has('access_token');
/** Kód chyby z odkazu v e-mailu, například když vypršel. */
export const linkError = hash.get('error_code');

/**
 * Přímé spojení s databází. Klíč je veřejný: o každém přístupu rozhodují pravidla RLS na serveru.
 * Tok „implicit“ dovolí otevřít odkaz z e-mailu i v jiném prohlížeči, než kde vznikl.
 */
export const supabase = createClient<Database>(url, key, { auth: { flowType: 'implicit' } });
