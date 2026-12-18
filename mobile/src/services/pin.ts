import * as Crypto from 'expo-crypto';

import {
  hashPin as hashPinCore,
  validatePinFormat,
  verifyPin as verifyPinCore,
  type Sha256Fn,
} from './pinCore';

export { validatePinFormat, type Sha256Fn };

export async function expoSha256(input: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
}

export function generateSaltHex(bytes = 16): string {
  const arr = Crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPin(
  pin: string,
  salt: string,
  sha256: Sha256Fn = expoSha256,
): Promise<string> {
  return hashPinCore(pin, salt, sha256);
}

export async function verifyPin(
  pin: string,
  storedHash: string,
  storedSalt: string,
  sha256: Sha256Fn = expoSha256,
): Promise<boolean> {
  return verifyPinCore(pin, storedHash, storedSalt, sha256);
}
