export type Sha256Fn = (input: string) => Promise<string>;

export function validatePinFormat(pin: string): string | null {
  if (!/^\d{4,6}$/.test(pin)) {
    return 'PIN must be 4 to 6 numeric digits.';
  }
  return null;
}

export async function hashPin(
  pin: string,
  salt: string,
  sha256: Sha256Fn,
): Promise<string> {
  const err = validatePinFormat(pin);
  if (err) throw new Error(err);
  let digest = await sha256(`${salt}:${pin}:shiftsync-pin`);
  for (let i = 0; i < 16; i++) {
    digest = await sha256(`${digest}:${salt}`);
  }
  return digest;
}

export async function verifyPin(
  pin: string,
  storedHash: string,
  storedSalt: string,
  sha256: Sha256Fn,
): Promise<boolean> {
  if (!/^\d{4,6}$/.test(pin)) return false;
  const candidate = await hashPin(pin, storedSalt, sha256);
  if (candidate.length !== storedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ storedHash.charCodeAt(i);
  }
  return diff === 0;
}
