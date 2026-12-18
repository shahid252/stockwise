/** class-transformer helpers for request bodies. */
export const trim = ({ value }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

/** Blank text means "not set" and is stored as null. */
export const blankToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || null : value;

export const lowerBlankToNull = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() || null : value;

/** `ValidateIf` predicate: validate only when a value (not null) was sent. */
export const isPresent = (_object: object, value: unknown): boolean => value !== null && value !== undefined;
