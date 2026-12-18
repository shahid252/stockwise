import { hash, verify } from '@node-rs/argon2';

// Argon2id with the OWASP-recommended minimum cost (19 MiB, 2 passes, 1 lane).
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false; // malformed hash: treat as a mismatch, never as an error
  }
}

let decoy: Promise<string> | undefined;

/**
 * Spend the same time as a real check when the email is unknown, so response time does not
 * reveal which addresses have accounts.
 */
export async function verifyAgainstDecoy(password: string): Promise<void> {
  decoy ??= hashPassword('decoy-password-for-timing-only');
  await verifyPassword(await decoy, password);
}
