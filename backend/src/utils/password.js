import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

/**
 * Hash a plaintext password using bcryptjs.
 */
export function hashPassword(plainPassword) {
  const salt = bcrypt.genSaltSync(10);
  return bcrypt.hashSync(String(plainPassword), salt);
}

/**
 * Verify a plaintext password against either standard 60-char bcrypt hashes
 * or legacy 73-char HMAC-SHA256 hashes produced by the local zero-dependency shim.
 */
export function verifyPassword(plainPassword, storedHash) {
  if (!plainPassword || !storedHash) return false;
  const plain = String(plainPassword);
  const hash = String(storedHash);

  if (bcrypt.compareSync(plain, hash)) {
    return true;
  }

  // Legacy offline shim format: "$2a$10$<22-char-salt><44-char-base64-hmac>"
  if (hash.startsWith('$2a$10$') && hash.length === 73) {
    const salt = hash.slice(0, 29);
    const expectedHmac = crypto
      .createHmac('sha256', salt)
      .update(plain)
      .digest('base64')
      .replace(/\+/g, '.');
    const candidate = `${salt}${expectedHmac}`;
    if (candidate.length === hash.length) {
      return crypto.timingSafeEqual(Buffer.from(candidate, 'utf8'), Buffer.from(hash, 'utf8'));
    }
  }

  return false;
}
