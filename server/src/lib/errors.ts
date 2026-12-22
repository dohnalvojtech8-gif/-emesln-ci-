export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new HttpError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Nejste přihlášen.') => new HttpError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'K této akci nemáte oprávnění.') => new HttpError(403, 'FORBIDDEN', message);
/** Záznamy, které uživatel nesmí vidět, hlásíme jako neexistující, aby nešlo zjistit jejich existenci. */
export const notFound = (message = 'Záznam nebyl nalezen.') => new HttpError(404, 'NOT_FOUND', message);
export const conflict = (message: string) => new HttpError(409, 'CONFLICT', message);
