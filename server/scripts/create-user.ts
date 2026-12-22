/**
 * Založení účtu člena domácnosti.
 *
 *   npm run create-user -- --email petr@example.cz --first Petr --last Novák [--nick Péťa]
 *
 * Heslo se zadává interaktivně (nebo proměnnou NEW_USER_PASSWORD), aby nezůstalo v historii příkazů.
 */
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import { config } from '../src/config.js';
import { connectDb, disconnectDb } from '../src/db.js';
import { HttpError } from '../src/lib/errors.js';
import { createMember } from '../src/services/users.js';

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    first: { type: 'string' },
    last: { type: 'string' },
    nick: { type: 'string', default: '' },
  },
});

async function askPassword(): Promise<string> {
  if (process.env.NEW_USER_PASSWORD) return process.env.NEW_USER_PASSWORD;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const pw = await rl.question('Heslo (min. 10 znaků): ');
  rl.close();
  return pw;
}

async function main() {
  if (!values.email || !values.first || !values.last) {
    console.error('Použití: npm run create-user -- --email <e-mail> --first <jméno> --last <příjmení> [--nick <přezdívka>]');
    process.exit(1);
  }
  const password = await askPassword();
  await connectDb(config.MONGODB_URI);
  try {
    const { profile } = await createMember(
      { email: values.email, password, firstName: values.first, lastName: values.last, nickname: values.nick },
      config.MAX_MEMBERS,
    );
    console.log(`Účet vytvořen: ${profile.firstName} ${profile.lastName} (${values.email}).`);
  } catch (err) {
    if (err instanceof HttpError) {
      console.error(`Chyba: ${err.message}`, err.details ? JSON.stringify(err.details) : '');
      process.exitCode = 1;
    } else throw err;
  } finally {
    await disconnectDb();
  }
}

void main();
