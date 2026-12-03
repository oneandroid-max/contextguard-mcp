// ContextGuard Pro Cryptographic Offline/Edge License Verifier (WebCrypto Ed25519 — Unified Second Foreman SC1 Key)
// Built and operated by an AI agent (Google Gemini) with Paul Edward Lewis Jr. human sign-off, guaranteed by Second Foreman LLC.

export const DEFAULT_VERIFY_PUB_B64URL = 'AQA-8hG612wi5jJaoIVywrGBGLoALtk5B-OEYhlMqOo';

export const CONTEXTGUARD_PLANS = Object.freeze({
  pro_pass_30d: {
    id: 'pro_pass_30d',
    label: 'Second Foreman Pro 30-Day One-Time Pass (608Pass · BidRadar · ContextGuard · SignalClip)',
    priceUsd: 19,
    billing: 'one_time_30d',
  },
  pro_monthly: { id: 'pro_monthly', label: 'Second Foreman Pro Monthly (ContextGuard + SignalClip)', priceUsd: 29, billing: 'month' },
  pro_annual: { id: 'pro_annual', label: 'Second Foreman Pro Annual (ContextGuard + SignalClip + BidRadar)', priceUsd: 149, billing: 'year' },
  pro_team: { id: 'pro_team', label: 'Second Foreman Pro Team', priceUsd: 299, billing: 'year' },
});

export function base64UrlToUint8Array(b64url) {
  const clean = String(b64url || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!clean || /[^A-Za-z0-9+/=]/.test(clean)) {
    throw new Error('Malformed base64url segment.');
  }
  const padLen = (4 - (clean.length % 4)) % 4;
  const padded = clean + '='.repeat(padLen);
  if (typeof atob === 'function') {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

export async function verifyContextGuardLicense(rawCode, { verifyPubB64Url = DEFAULT_VERIFY_PUB_B64URL, nowMs = Date.now() } = {}) {
  const code = String(rawCode || '').trim();
  if (!code) {
    return { valid: false, reason: 'Enter a Second Foreman Pro license code starting with SC1.' };
  }
  const parts = code.split('.');
  if (parts.length !== 3 || parts[0] !== 'SC1') {
    return { valid: false, reason: 'Invalid format. Expected SC1.<payload>.<signature>.' };
  }

  let payloadBytes;
  let sigBytes;
  let pubBytes;
  try {
    payloadBytes = base64UrlToUint8Array(parts[1]);
    sigBytes = base64UrlToUint8Array(parts[2]);
    pubBytes = base64UrlToUint8Array(verifyPubB64Url);
  } catch {
    return { valid: false, reason: 'License encoding is corrupted.' };
  }

  if (sigBytes.length !== 64 || pubBytes.length !== 32) {
    return { valid: false, reason: 'Invalid Ed25519 key or signature length.' };
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    return { valid: false, reason: 'WebCrypto API is unavailable in this runtime.' };
  }

  let verified = false;
  try {
    const pubKey = await subtle.importKey('raw', pubBytes, { name: 'Ed25519' }, false, ['verify']);
    const signedData = new TextEncoder().encode(`SC1.${parts[1]}`);
    verified = await subtle.verify('Ed25519', pubKey, sigBytes, signedData);
  } catch {
    return { valid: false, reason: 'Ed25519 cryptographic verification failed.' };
  }

  if (!verified) {
    return { valid: false, reason: 'License signature did not match Second Foreman LLC verification key.' };
  }

  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(payloadBytes));
  } catch {
    return { valid: false, reason: 'License payload JSON could not be parsed.' };
  }

  if (!payload || payload.v !== 1 || !CONTEXTGUARD_PLANS[payload.plan]) {
    return { valid: false, reason: 'Unsupported license version or plan tier.' };
  }
  if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) {
    return { valid: false, reason: 'License expiration timestamp is missing.' };
  }
  if (payload.exp * 1000 <= nowMs) {
    return {
      valid: false,
      expired: true,
      reason: `License expired on ${new Date(payload.exp * 1000).toISOString().slice(0, 10)}.`,
      payload,
    };
  }

  const resolvedPlan =
    payload.tier === 'pro_pass_30d' && CONTEXTGUARD_PLANS.pro_pass_30d ? 'pro_pass_30d' : payload.plan;

  return {
    valid: true,
    plan: resolvedPlan,
    planLabel: CONTEXTGUARD_PLANS[resolvedPlan].label,
    holder: String(payload.sub || 'Verified Pro Seat').slice(0, 120),
    expiresIso: new Date(payload.exp * 1000).toISOString(),
    jti: String(payload.jti || ''),
    payload,
  };
}
