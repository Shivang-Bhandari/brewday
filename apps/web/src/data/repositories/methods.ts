import type { BrewMethod, Id } from '../../contracts';
import type { BrewdayDB } from '../db';
import { RecordNotFoundError } from '../errors';

export async function listMethods(db: BrewdayDB): Promise<BrewMethod[]> {
  return (await db.methods.toArray()).sort(
    (a, b) => a.name.localeCompare(b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

export async function requireMethod(db: BrewdayDB, id: Id): Promise<BrewMethod> {
  const method = await db.methods.get(id);
  if (!method) throw new RecordNotFoundError('method', id);
  return method;
}
