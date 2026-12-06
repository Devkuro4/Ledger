import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApi } from '../server/api.mjs';

const env = {
  SUPABASE_URL: 'https://test.supabase.co',
  SUPABASE_ANON_KEY: 'test',
  HELIUS_RPC_URL: 'https://devnet.helius-rpc.com/?api-key=test',
  GROQ_API_KEY: 'test',
  GROQ_MODEL: 'test',
  FRONTEND_URL: 'https://ledger-f8g6.onrender.com',
  SOLANA_NETWORK: 'devnet',
};
const signature = '1'.repeat(64);
const genesis = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const transaction = { slot: 312, transaction: { signatures: [signature] }, meta: { fee: 5150, err: null, logMessages: ['private to response'] } };

test('receipt route verifies devnet and reports the finalized network fee without claiming a fill', async (t) => {
  let cluster = 'wrong-network';
  let receipt = transaction;
  let calls = 0;
  const server = createApi(env, async (url, request) => {
    if (String(url).endsWith('/auth/v1/user')) return Response.json({ id: 'fixture-user' });
    const body = JSON.parse(request.body);
    if (body.method === 'getGenesisHash') return Response.json({ result: cluster });
    calls++;
    assert.deepEqual(body.params, [signature, { commitment: 'finalized', encoding: 'json', maxSupportedTransactionVersion: 0 }]);
    assert.equal(body.method, 'getTransaction');
    return Response.json({ result: receipt });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const post = (sig = signature, authorization = 'Bearer abcdefghijklmnopqrstuvwxyz') =>
    fetch(`http://127.0.0.1:${server.address().port}/api/devnet/receipt`, {
      method: 'POST',
      headers: { Origin: env.FRONTEND_URL, Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({ signature: sig }),
    });

  assert.equal((await post(signature, '')).status, 401);
  assert.equal((await post('bad-signature')).status, 400);
  assert.equal((await post()).status, 503);
  assert.equal(calls, 0);

  cluster = genesis;
  const confirmed = await post();
  assert.equal(confirmed.status, 200);
  assert.deepEqual(await confirmed.json(), { network: 'devnet', signature, status: 'succeeded', slot: 312, networkFeeLamports: 5150 });

  receipt = { ...transaction, meta: { fee: 5000, err: { InstructionError: [0, 'InvalidArgument'] } } };
  const failed = await (await post()).json();
  assert.equal(failed.status, 'failed');
  assert.equal(failed.networkFeeLamports, 5000);

  receipt = null;
  const pending = await (await post()).json();
  assert.equal(pending.status, 'not-found');
  assert.equal(pending.networkFeeLamports, null);

  receipt = { ...transaction, meta: null };
  const unavailable = await (await post()).json();
  assert.equal(unavailable.status, 'metadata-unavailable');
  assert.equal(unavailable.networkFeeLamports, null);

  receipt = { ...transaction, transaction: { signatures: ['wrong'] } };
  assert.equal((await post()).status, 502);
});
