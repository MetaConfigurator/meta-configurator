import hash from 'hash.js';

// SHA-256 of the raw bytes as lowercase hex.
// Not crypto.subtle: browsers provide it only on HTTPS and localhost, but MetaConfigurator can
// also be hosted on plain HTTP.
export function sha256Hex(bytes: Uint8Array): string {
  return hash.sha256().update(bytes).digest('hex');
}
