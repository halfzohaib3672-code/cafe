import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_FILE } from './paths.js';

let cachedSecret = null;

/**
 * Resolve JWT signing secret:
 * 1. Use process.env.JWT_SECRET when explicitly configured.
 * 2. Otherwise, generate & persist a cryptographically random 256-bit secret
 *    alongside DATA_FILE (never a hardcoded source-code fallback).
 */
export function getJwtSecret() {
  if (cachedSecret) return cachedSecret;
  const envSecret = String(process.env.JWT_SECRET || '').trim();
  if (envSecret && envSecret.length >= 16) {
    cachedSecret = envSecret;
    return cachedSecret;
  }

  const secretFile = path.join(path.dirname(DATA_FILE), '.jwt_secret');
  try {
    if (fs.existsSync(secretFile)) {
      const stored = fs.readFileSync(secretFile, 'utf8').trim();
      if (stored.length >= 32) {
        cachedSecret = stored;
        return cachedSecret;
      }
    }
    fs.mkdirSync(path.dirname(secretFile), { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
    cachedSecret = generated;
    return cachedSecret;
  } catch {
    // Ephemeral per-process fallback if filesystem is read-only
    cachedSecret = crypto.randomBytes(32).toString('hex');
    return cachedSecret;
  }
}
