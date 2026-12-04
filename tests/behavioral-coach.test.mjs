import test from 'node:test';
import assert from 'node:assert/strict';
import { coachContext, createApi } from '../server/api.mjs';

test('Lantern uses the account consent endpoint and ignores client-supplied mindset counts', async () => {
  const origin = 'https://ledger.example';
  const evidence = { dimensions: ['Entry', 'Size', 'Leverage', 'Exit'].map(name => ({ name, count: 1, score: 100 })),
    summary: { mindsetCheckIns: 999, highStressCheckIns: 999, note: 'discard' } };
  const body = { consent: true, includeMindset: true, evidence };
  assert.deepEqual(coachContext(body).summary, {});
  assert.deepEqual(coachContext({ ...body, consent: false }, { mindsetCheckIns: 2 }).summary, {});
  let consent = true;
  let authorization;
  let forwarded;
  const server = createApi({
    SUPABASE_URL: 'https://ledger.supabase.co', SUPABASE_ANON_KEY: 'public',
    HELIUS_RPC_URL: 'https://devnet.helius-rpc.com', GROQ_API_KEY: 'mock',
    GROQ_MODEL: 'mock', FRONTEND_URL: origin, SOLANA_NETWORK: 'devnet',
  }, async (url, options) => {
    if (url.includes('/auth/v1/user')) return Response.json({ id: 'test-user' });
    if (url.includes('/rpc/lantern_mindset_summary')) {
      authorization = options.headers.Authorization;
      return Response.json(consent ? { mindsetCheckIns: 2, highStressCheckIns: 1, lowEnergyCheckIns: 4, note: 'discard' } : null);
    }
    forwarded = JSON.parse(JSON.parse(options.body).messages[1].content);
    return Response.json({ choices: [{ message: { content: 'A mock coaching review' } }] });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const token = 'Bearer mock-token-at-least-twenty';
  const request = () => fetch('http://127.0.0.1:' + server.address().port + '/api/coach', {
    method: 'POST',
    headers: { Origin: origin, Authorization: token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  try {
    assert.equal((await request()).status, 200);
    assert.equal(authorization, token);
    assert.deepEqual(forwarded.summary, { mindsetCheckIns: 2, highStressCheckIns: 1 });
    consent = false;
    assert.equal((await request()).status, 200);
    assert.deepEqual(forwarded.summary, {});
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
