import { describe, it, expect } from 'vitest';
import {
  verifyInitData,
  extractInitDataUser,
} from '../../src/telegram/initData';

// ---------------------------------------------------------------------------
// Helpers: build a valid initData string with a freshly computed hash.
// ---------------------------------------------------------------------------

async function computeHash(
  dataCheckString: string,
  botToken: string
): Promise<string> {
  const enc = new TextEncoder();

  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode('WebAppData'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const secret = await crypto.subtle.sign('HMAC', baseKey, enc.encode(botToken));

  const dataKey = await crypto.subtle.importKey(
    'raw',
    secret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', dataKey, enc.encode(dataCheckString));

  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function buildInitData(
  fields: Record<string, string>,
  botToken: string
): Promise<string> {
  const pairs = Object.entries(fields).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0
  );
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');
  const hash = await computeHash(dataCheckString, botToken);
  const all = [...pairs, ['hash', hash] as [string, string]];
  return all.map(([k, v]) => `${k}=${v}`).join('&');
}

// ---------------------------------------------------------------------------
// verifyInitData
// ---------------------------------------------------------------------------

describe('verifyInitData', () => {
  const BOT_TOKEN = 'test_token';

  it('returns true for a valid initData string', async () => {
    const initData = await buildInitData(
      {
        auth_date: '1700000000',
        query_id: 'AAHdF6IQAAAAAN0Xoha',
        user: encodeURIComponent(
          JSON.stringify({ id: 12345, first_name: 'Alice', username: 'alice' })
        ),
      },
      BOT_TOKEN
    );
    await expect(verifyInitData(initData, BOT_TOKEN)).resolves.toBe(true);
  });

  it('returns false for tampered initData', async () => {
    const initData = await buildInitData(
      { auth_date: '1700000000', query_id: 'abc' },
      BOT_TOKEN
    );
    const tampered = initData.replace('query_id=abc', 'query_id=xyz');
    await expect(verifyInitData(tampered, BOT_TOKEN)).resolves.toBe(false);
  });

  it('returns false for empty input', async () => {
    await expect(verifyInitData('', BOT_TOKEN)).resolves.toBe(false);
  });

  it('returns false when the hash field is missing', async () => {
    const noHash = 'auth_date=1700000000&query_id=abc';
    await expect(verifyInitData(noHash, BOT_TOKEN)).resolves.toBe(false);
  });

  it('returns false when the bot token is wrong', async () => {
    const initData = await buildInitData(
      { auth_date: '1700000000', query_id: 'abc' },
      BOT_TOKEN
    );
    await expect(verifyInitData(initData, 'wrong_token')).resolves.toBe(false);
  });
});

// ---------------------------------------------------------------------------
// extractInitDataUser
// ---------------------------------------------------------------------------

describe('extractInitDataUser', () => {
  it('parses a valid user field', () => {
    const user = { id: 42, first_name: 'Bob', username: 'bob42' };
    const initData = `auth_date=1&user=${encodeURIComponent(JSON.stringify(user))}`;
    const parsed = extractInitDataUser(initData);
    expect(parsed).toEqual({ id: 42, first_name: 'Bob', username: 'bob42' });
  });

  it('returns null when the user field is absent', () => {
    expect(extractInitDataUser('auth_date=1&query_id=abc')).toBeNull();
  });

  it('returns null for malformed JSON in the user field', () => {
    const initData = 'auth_date=1&user=not_json';
    expect(extractInitDataUser(initData)).toBeNull();
  });

  it('returns null for empty input', () => {
    expect(extractInitDataUser('')).toBeNull();
  });

  it('omits username when absent', () => {
    const user = { id: 1, first_name: 'Only First' };
    const initData = `user=${encodeURIComponent(JSON.stringify(user))}`;
    const parsed = extractInitDataUser(initData);
    expect(parsed).toEqual({ id: 1, first_name: 'Only First' });
    expect(parsed).not.toHaveProperty('username');
  });
});