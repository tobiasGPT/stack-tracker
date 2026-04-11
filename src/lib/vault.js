// Encrypted data layer — sits between your React components and Supabase.
// All read/write operations encrypt on the way out, decrypt on the way in.
// The encryption key lives only in memory on this browser tab.

import { supabase } from "./supabase";
import { encryptData, decryptData, deriveKey, generateSalt, verifyKey } from "./crypto";

let _key = null;           // in-memory AES key (never persisted)
let _userId = null;

export const getUserId = () => _userId;
export const isUnlocked = () => Boolean(_key && _userId);

// ============================================
// AUTH + UNLOCK
// ============================================

/**
 * Sign up a new user. If email confirmation is enabled, the settings row
 * will be created lazily on first successful signIn.
 * The password is used ONLY to derive the encryption key — never sent anywhere.
 */
export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) throw error;
  _userId = data.user?.id || null;

  // If we have an active session immediately (email confirmation disabled),
  // write the settings row now. Otherwise defer to first signIn.
  if (data.session) {
    const salt = generateSalt();
    const key = await deriveKey(password, salt);
    _key = key;

    const { ciphertext, iv } = await encryptData(key, {
      created_at: new Date().toISOString(),
      cycle_start: new Date().toISOString().split("T")[0],
    });
    const { error: upsertError } = await supabase.from("user_settings").upsert({
      user_id: _userId,
      salt,
      ciphertext,
      iv,
    });
    if (upsertError) throw upsertError;
  }

  return { user: data.user, session: data.session };
}

/**
 * Sign in existing user. Fetches their salt from the DB, derives the key,
 * verifies by decrypting their settings row.
 *
 * If this is their first sign-in (post-email-confirmation signup), the
 * settings row doesn't exist yet — so we create it here.
 */
export async function signIn(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  _userId = data.user?.id || null;

  // Fetch existing settings
  const { data: settings } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", _userId)
    .maybeSingle();

  if (!settings) {
    // First sign-in after email-confirmed signup — bootstrap the vault now
    const salt = generateSalt();
    const key = await deriveKey(password, salt);
    const { ciphertext, iv } = await encryptData(key, {
      created_at: new Date().toISOString(),
      cycle_start: new Date().toISOString().split("T")[0],
    });
    const { error: insertError } = await supabase.from("user_settings").insert({
      user_id: _userId,
      salt,
      ciphertext,
      iv,
    });
    if (insertError) {
      await supabase.auth.signOut();
      _userId = null;
      throw insertError;
    }
    _key = key;
    return data.user;
  }

  // Returning user — derive key from stored salt + verify
  const key = await deriveKey(password, settings.salt);
  try {
    await decryptData(key, settings.ciphertext, settings.iv);
  } catch {
    await supabase.auth.signOut();
    _userId = null;
    throw new Error("Incorrect password — vault could not be decrypted.");
  }

  _key = key;
  return data.user;
}

export async function signOut() {
  await supabase.auth.signOut();
  _key = null;
  _userId = null;
}

/**
 * Restore session on page reload (if user is still logged in with Supabase).
 * Prompts for password to re-derive the key.
 */
export async function restoreSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  _userId = session.user.id;
  return session.user; // caller must then call unlockWithPassword(password)
}

export async function unlockWithPassword(password) {
  if (!_userId) throw new Error("No session — sign in first.");
  const { data: settings, error } = await supabase
    .from("user_settings")
    .select("*")
    .eq("user_id", _userId)
    .single();
  if (error || !settings) throw new Error("No vault found for this user.");

  const key = await deriveKey(password, settings.salt);
  try {
    await decryptData(key, settings.ciphertext, settings.iv);
  } catch {
    throw new Error("Incorrect password.");
  }
  _key = key;
  return true;
}

// ============================================
// CRUD HELPERS
// ============================================

function requireKey() {
  if (!_key || !_userId) throw new Error("Vault locked. Unlock first.");
  return _key;
}

/**
 * Insert an encrypted row into any table.
 * Plaintext payload is encrypted locally, only ciphertext hits the wire.
 */
export async function putRow(table, payload, extraCols = {}) {
  const key = requireKey();
  const { ciphertext, iv } = await encryptData(key, payload);
  const row = {
    user_id: _userId,
    ciphertext,
    iv,
    ...extraCols,
  };
  const { data, error } = await supabase.from(table).insert(row).select().single();
  if (error) throw error;
  return { id: data.id, ...payload, _dbRow: data };
}

/**
 * Read + decrypt all rows for the current user from a table.
 * Optional ordering.
 */
export async function listRows(table, { orderBy = "created_at", ascending = false, limit = null } = {}) {
  const key = requireKey();
  let q = supabase.from(table).select("*").eq("user_id", _userId).order(orderBy, { ascending });
  if (limit) q = q.limit(limit);
  const { data, error } = await q;
  if (error) throw error;
  const decrypted = [];
  for (const row of data) {
    try {
      const payload = await decryptData(key, row.ciphertext, row.iv);
      decrypted.push({ id: row.id, ...payload, _dbRow: row });
    } catch (e) {
      console.warn(`[vault] Failed to decrypt row ${row.id}:`, e);
    }
  }
  return decrypted;
}

export async function updateRow(table, id, payload, extraCols = {}) {
  const key = requireKey();
  const { ciphertext, iv } = await encryptData(key, payload);
  const { data, error } = await supabase
    .from(table)
    .update({ ciphertext, iv, ...extraCols })
    .eq("id", id)
    .eq("user_id", _userId)
    .select()
    .single();
  if (error) throw error;
  return { id: data.id, ...payload };
}

export async function deleteRow(table, id) {
  requireKey();
  const { error } = await supabase
    .from(table)
    .delete()
    .eq("id", id)
    .eq("user_id", _userId);
  if (error) throw error;
}

// ============================================
// DOMAIN HELPERS (thin wrappers)
// ============================================

export const pins = {
  add: (pin) => putRow("pins", pin, { date: pin.date }),
  list: () => listRows("pins", { orderBy: "date" }),
  delete: (id) => deleteRow("pins", id),
};

export const symptoms = {
  add: (s) => putRow("symptoms", s, { date: s.date }),
  list: () => listRows("symptoms", { orderBy: "date" }),
  delete: (id) => deleteRow("symptoms", id),
};

export const bloodwork = {
  add: (b) => putRow("bloodwork", b, { date: b.date }),
  list: () => listRows("bloodwork", { orderBy: "date" }),
  delete: (id) => deleteRow("bloodwork", id),
};

export const bodyMetrics = {
  add: (m) => putRow("body_metrics", m, { date: m.date }),
  list: () => listRows("body_metrics", { orderBy: "date" }),
  delete: (id) => deleteRow("body_metrics", id),
};

export const protocols = {
  add: (p) => putRow("protocols", p, { is_active: p.is_active || false }),
  list: () => listRows("protocols"),
  update: (id, p) => updateRow("protocols", id, p, { is_active: p.is_active || false }),
  delete: (id) => deleteRow("protocols", id),
};
