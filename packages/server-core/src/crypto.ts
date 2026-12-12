import crypto from 'node:crypto';

/**
 * Generates a cryptographically random numeric OTP of the requested length.
 */
export function generateNumericOtp(digits = 6): string {
  const max = 10 ** digits;
  return crypto.randomInt(0, max).toString().padStart(digits, '0');
}

/**
 * Computes an HMAC-SHA256 hex digest bound to a server secret.
 */
export function hashWithSecret(value: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

/**
 * Compares a plaintext value against an expected HMAC-SHA256 hex digest in constant time.
 */
export function verifyHmacHash(value: string, expectedHex: string, secret: string): boolean {
  const actualHex = hashWithSecret(value, secret);
  const actualBuf = Buffer.from(actualHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length === 0 || actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

/**
 * Generates a high-entropy URL-safe opaque token.
 */
export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

/**
 * Hashes an opaque session or CSRF token using SHA-256 for storage.
 */
export function hashOpaqueToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts short recovery secrets using AES-256-GCM bound to server secret.
 */
export function encryptOpaqueSecret(plaintext: string, secret: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveAesKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/**
 * Decrypts AES-256-GCM ciphertext created by encryptOpaqueSecret, returning null on tampering or key mismatch.
 */
export function decryptOpaqueSecret(ciphertext: string, secret: string): string | null {
  const parts = ciphertext.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [ivB64, tagB64, dataB64] = parts as [string, string, string];
  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      deriveAesKey(secret),
      Buffer.from(ivB64, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}
