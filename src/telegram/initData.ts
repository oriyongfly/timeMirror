interface InitDataUser {
  id: number;
  first_name: string;
  username?: string;
}

/**
 * Verifies a Telegram WebApp `initData` string against a bot token using the
 * algorithm documented at
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 *
 * Steps:
 *   1. Strip the `hash` field from initData.
 *   2. Sort the remaining `key=value` pairs alphabetically.
 *   3. Join with `\n` → `dataCheckString`.
 *   4. secretKey = HMAC-SHA256("WebAppData", botToken)
 *   5. expected  = HMAC-SHA256(secretKey, dataCheckString) as hex
 *   6. Return true iff expected === hash (constant-time comparison)
 *
 * Returns false for empty input, missing hash, or malformed data.
 */
export async function verifyInitData(
  initDataRaw: string,
  botToken: string
): Promise<boolean> {
  if (!initDataRaw || !botToken) return false;
  if (typeof crypto === 'undefined' || !crypto.subtle) return false;

  let hash = '';
  const pairs: [string, string][] = [];

  for (const segment of initDataRaw.split('&')) {
    const eq = segment.indexOf('=');
    if (eq === -1) continue;
    const key = segment.slice(0, eq);
    const value = segment.slice(eq + 1);
    if (key === 'hash') {
      hash = value;
    } else {
      pairs.push([key, value]);
    }
  }

  if (!hash) return false;

  pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  try {
    const enc = new TextEncoder();

    const baseKey = await crypto.subtle.importKey(
      'raw',
      enc.encode('WebAppData'),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const secretKeyBytes = await crypto.subtle.sign(
      'HMAC',
      baseKey,
      enc.encode(botToken)
    );

    const dataKey = await crypto.subtle.importKey(
      'raw',
      secretKeyBytes,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const signatureBytes = await crypto.subtle.sign(
      'HMAC',
      dataKey,
      enc.encode(dataCheckString)
    );

    const expected = Array.from(new Uint8Array(signatureBytes))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    return constantTimeEquals(expected, hash.toLowerCase());
  } catch (err) {
    console.warn('[telegram] verifyInitData failed', err);
    return false;
  }
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function extractInitDataUser(
  initDataRaw: string
): InitDataUser | null {
  if (!initDataRaw) return null;

  let userRaw: string | null = null;
  for (const segment of initDataRaw.split('&')) {
    const eq = segment.indexOf('=');
    if (eq === -1) continue;
    if (segment.slice(0, eq) === 'user') {
      userRaw = segment.slice(eq + 1);
      break;
    }
  }
  if (userRaw === null) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(userRaw);
  } catch {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decoded);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.id !== 'number' || typeof obj.first_name !== 'string') {
    return null;
  }

  const result: InitDataUser = {
    id: obj.id,
    first_name: obj.first_name,
  };
  if (typeof obj.username === 'string') result.username = obj.username;
  return result;
}

export type { InitDataUser };