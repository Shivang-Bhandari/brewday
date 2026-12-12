/**
 * Typed errors the data layer throws when it rejects input at the edge.
 *
 * The wave 1 brief (section 3.4) asks for "a typed error from src/contracts/errors.ts",
 * but the contracts only define the wave 0 stub error. Contracts change only with the
 * owner's approval, so these live here until the owner decides whether to move them.
 */

/** The input breaks a rule: negative grams, a bad date, ranks that are not 1..n, and so on. */
export class DataValidationError extends Error {
  readonly field: string | undefined;

  constructor(message: string, field?: string) {
    super(message);
    this.name = 'DataValidationError';
    this.field = field;
  }
}

/** The input names a record that does not exist. */
export class RecordNotFoundError extends Error {
  readonly entity: string;
  readonly key: string;

  constructor(entity: string, key: string) {
    super(`No ${entity} with id ${key}`);
    this.name = 'RecordNotFoundError'; // not 'NotFoundError': Dexie remaps that DOMException name
    this.entity = entity;
    this.key = key;
  }
}
