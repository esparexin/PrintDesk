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
