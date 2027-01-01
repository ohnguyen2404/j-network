import { hash, verify } from '@node-rs/argon2';
import { Injectable } from '@nestjs/common';

/**
 * How much work one hash costs. OWASP, a well-known security organization, recommends at least
 * these numbers for Argon2id: https://cheatsheetseries.owasp.org (Password Storage).
 *
 * They are the defaults of the library too. We repeat them, so an update of the library can't
 * change them without anyone noticing.
 */
const HASH_COST = {
  memoryCost: 19_456, // KiB, about 19 MB for each hash
  timeCost: 2, // how many times it goes through that memory
  parallelism: 1,
};

/**
 * Turns a password into a hash, and checks a password against a hash. A hash can't be turned back
 * into the password, so nobody can read passwords from our database, and neither can we.
 *
 * BEST PRACTICE: use a slow hash that is made for passwords, from a tested library. A normal hash
 * such as SHA-256 is so fast that a stolen database can be attacked with billions of guesses per
 * second. Argon2id is slow on purpose and needs much memory, which makes each guess expensive.
 */
@Injectable()
export class PasswordHasher {
  /**
   * BEST PRACTICE: every hash gets its own random "salt". Two people with the same password then
   * have different hashes, and an attacker must guess for each person separately. The library adds
   * the salt and writes it into the result, together with the cost:
   *
   *   $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>
   *
   * That is why verify() needs no other settings, and old hashes still work if we raise the cost.
   */
  async hash(password: string): Promise<string> {
    return hash(normalize(password), HASH_COST);
  }

  async verify(passwordHash: string, password: string): Promise<boolean> {
    return verify(passwordHash, normalize(password));
  }
}

/**
 * Some letters can be stored in two ways: "ế" is one character on one keyboard, and "e" plus two
 * accents on another. They look the same but give different hashes, so the password would work on
 * the phone and fail on the laptop. This turns both into the same form.
 */
function normalize(password: string): string {
  return password.normalize('NFKC');
}
