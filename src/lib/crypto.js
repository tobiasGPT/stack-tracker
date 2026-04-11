// Client-side encryption for Stack Tracker
// AES-256-GCM with PBKDF2 key derivation from user password
// The key never leaves the browser. Supabase only sees ciphertext.

const PBKDF2_ITERATIONS = 250_000;
const SALT_LENGTH = 16;
const IV_LENGTH = 12;
const KEY_LENGTH = 256;

const enc = new TextEncoder();
const dec = new TextDecoder();

// --- base64 helpers ---
const bufToB64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
};

const b64ToBuf = (b64) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
};

/**
 * Derive a 256-bit AES-GCM key from password + salt.
 * Uses PBKDF2-SHA256, 250k iterations.
 */
export async function deriveKey(password, saltB64) {
  const salt = b64ToBuf(saltB64);
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: KEY_LENGTH },
    false,
    ["encrypt", "decrypt"]
  );
}

/**
 * Generate a new random salt for a fresh account.
 * Stored alongside the user account (unencrypted — salt isn't secret).
 */
export function generateSalt() {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH));
  return bufToB64(salt);
}

/**
 * Encrypt a JS object with AES-GCM.
 * Returns { ciphertext, iv } as base64 strings.
 */
export async function encryptData(key, data) {
  const plaintext = enc.encode(JSON.stringify(data));
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );
  return {
    ciphertext: bufToB64(ciphertext),
    iv: bufToB64(iv),
  };
}

/**
 * Decrypt ciphertext back to a JS object.
 */
export async function decryptData(key, ciphertextB64, ivB64) {
  const ciphertext = b64ToBuf(ciphertextB64);
  const iv = b64ToBuf(ivB64);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: new Uint8Array(iv) },
    key,
    ciphertext
  );
  return JSON.parse(dec.decode(plaintext));
}

/**
 * Quick self-test — encrypt + decrypt a probe to verify the key works.
 * Used when unlocking the vault so we fail fast on wrong password.
 */
export async function verifyKey(key) {
  const probe = { _probe: "stack-tracker" };
  const { ciphertext, iv } = await encryptData(key, probe);
  const decrypted = await decryptData(key, ciphertext, iv);
  return decrypted._probe === "stack-tracker";
}
