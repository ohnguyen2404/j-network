import { describe, expect, it } from 'vitest';

import { PasswordHasher } from './password-hasher.js';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('accepts the right password and rejects a wrong one', async () => {
    const hash = await hasher.hash('correct horse battery');

    await expect(hasher.verify(hash, 'correct horse battery')).resolves.toBe(true);
    await expect(hasher.verify(hash, 'Correct horse battery')).resolves.toBe(false);
  });

  it('uses Argon2id with the recommended cost, and never contains the password', async () => {
    const hash = await hasher.hash('correct horse battery');

    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(hash).not.toContain('correct');
  });

  it('gives a different hash each time, because the salt is random', async () => {
    const [first, second] = await Promise.all([hasher.hash('same'), hasher.hash('same')]);

    expect(first).not.toBe(second);
  });

  it('accepts the same letters from different keyboards', async () => {
    const oneCharacter = 'ti\u1EBFng Vi\u1EC7t';
    const withSeparateAccents = oneCharacter.normalize('NFD');
    expect(withSeparateAccents).not.toBe(oneCharacter);

    const hash = await hasher.hash(oneCharacter);

    await expect(hasher.verify(hash, withSeparateAccents)).resolves.toBe(true);
  });
});
