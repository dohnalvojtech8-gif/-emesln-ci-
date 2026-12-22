/** Jednotná chyba aplikace. Zpráva je vždy česky a smí se ukázat uživateli. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

interface RawError {
  message: string;
  code?: string;
  status?: number;
  name?: string;
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'Nesprávný e-mail nebo heslo.',
  email_not_confirmed: 'E-mail ještě není ověřený. Otevři odkaz, který ti přišel.',
  user_already_exists: 'Účet s tímto e-mailem už existuje. Vrať se na přihlášení, tam jde heslo i obnovit.',
  email_exists: 'Účet s tímto e-mailem už existuje. Vrať se na přihlášení, tam jde heslo i obnovit.',
  email_address_not_authorized: 'Na tuhle adresu teď e-mail odeslat nejde. Dej vědět správci domácnosti.',
  email_address_invalid: 'E-mail nemá platný tvar.',
  validation_failed: 'E-mail nemá platný tvar.',
  weak_password: 'Heslo je příliš slabé. Zvol alespoň 10 znaků.',
  same_password: 'Nové heslo musí být jiné než to současné.',
  current_password_invalid: 'Současné heslo není správně.',
  over_email_send_rate_limit: 'E-mailů se odeslalo příliš mnoho. Zkus to prosím později.',
  over_request_rate_limit: 'Příliš mnoho pokusů. Zkus to prosím za chvíli.',
  signup_disabled: 'Registrace je teď vypnutá.',
  otp_expired: 'Odkaz už neplatí. Nech si poslat nový.',
  session_not_found: 'Přihlášení vypršelo. Přihlas se prosím znovu.',
  PGRST301: 'Přihlášení vypršelo. Přihlas se prosím znovu.',
  PGRST303: 'Přihlášení vypršelo. Přihlas se prosím znovu.',
  '23514': 'Některý z údajů nemá platnou hodnotu.',
};

/** Převede chybu databáze nebo přihlášení na srozumitelnou českou zprávu. */
export function toApiError(err: RawError, status = err.status ?? 0): ApiError {
  const code = err.code ?? '';
  const known = MESSAGES[code];
  if (known) return new ApiError(status, code, known);
  // Vlastní pravidla v databázi posílají zprávu rovnou česky.
  if (code === 'P0001') return new ApiError(status || 400, code, err.message);
  if (code === '42501') {
    const technical = /permission denied|row-level security/i.test(err.message);
    return new ApiError(status || 403, code, technical ? 'K této akci nemáš oprávnění.' : err.message);
  }
  if (err.name === 'AuthRetryableFetchError' || /failed to fetch|network|load failed/i.test(err.message)) {
    return new ApiError(0, 'NETWORK', 'Nelze se spojit se serverem. Zkontroluj připojení k internetu.');
  }
  return new ApiError(status || 500, code || 'UNKNOWN', 'Něco se nepovedlo. Zkus to prosím znovu.');
}

/** Vrátí data odpovědi, nebo vyhodí srozumitelnou chybu. */
export async function unwrap<T>(query: PromiseLike<{ data: T; error: RawError | null; status?: number }>): Promise<NonNullable<T>> {
  const { data, error, status } = await query;
  if (error) throw toApiError(error, status);
  if (data === null || data === undefined) throw new ApiError(404, 'NOT_FOUND', 'Záznam tu není, nebo k němu nemáš přístup.');
  return data as NonNullable<T>;
}

const PAGE = 1000;
/** Načte všechny řádky po stránkách. Server jich najednou vydá nejvýš tisíc a zbytek by tiše chyběl. */
export async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: RawError | null; status: number }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const part = await unwrap(page(rows.length, rows.length + PAGE - 1));
    rows.push(...part);
    if (part.length < PAGE) return rows;
  }
}
/** Dotaz podle mnoha čísel záznamů po částech, aby se vešel do adresy. */
export async function inChunks<T>(ids: string[], query: (part: string[]) => Promise<T[]>, size = 100): Promise<T[]> {
  const parts = Array.from({ length: Math.ceil(ids.length / size) }, (_, i) => ids.slice(i * size, (i + 1) * size));
  return (await Promise.all(parts.map(query))).flat();
}

/** Pro úpravy: pravidla přístupu cizí řádek tiše přeskočí, proto ověříme, že se opravdu něco změnilo. */
export async function mustChange(query: PromiseLike<{ data: unknown[] | null; error: RawError | null; status?: number }>): Promise<void> {
  const rows = await unwrap(query);
  if (!rows.length) throw new ApiError(403, 'FORBIDDEN', 'K této akci nemáš oprávnění.');
}

export const errorMessage = (err: unknown, fallback = 'Uložení se nezdařilo.') => (err instanceof ApiError ? err.message : fallback);
