import {readPhoenixBook} from './server/phoenix-market.mjs';
import { conversation, conversationInstruction, tradeBehaviorSnapshot } from './server/coach-conversation.mjs';
import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { marketQuery, readMarket, readBook } from './server/market-data.mjs';
import { coachContext as boundedCoachContext, rpcAllowed, validSignature } from './server/api.mjs';
import { velocityProbe } from './server/velocity.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const GENESIS = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const ALLOWED_TOPICS = new Set(['overview', 'entry', 'risk', 'exit', 'progress']);

const marketCache = new Map<string, { at: number; data: unknown }>();
const marketPending = new Map<string, Promise<unknown>>();
const rateBuckets = new Map<string, number[]>();

function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    rateBuckets.set(key, list);
    return false;
  }
  list.push(now);
  rateBuckets.set(key, list);
  return true;
}

function validateCoachDimensions(body: unknown) {
  if (!body || typeof body !== 'object') return null;
  const b = body as Record<string, unknown>;
  if (b.consent !== true) return null;
  const ev = b.evidence as Record<string, unknown> | undefined;
  if (!ev || !Array.isArray(ev.dimensions)) return null;
  const names = ['Entry', 'Size', 'Leverage', 'Exit'];
  if (ev.dimensions.length !== 4) return null;
  for (let i = 0; i < 4; i++) {
    const d = ev.dimensions[i] as Record<string, unknown> | undefined;
    if (
      !d ||
      d.name !== names[i] ||
      typeof d.count !== 'number' ||
      !Number.isInteger(d.count) ||
      d.count < 0 ||
      d.count > 100000 ||
      !(
        d.score === null ||
        (typeof d.score === 'number' && Number.isInteger(d.score) && d.score >= 0 && d.score <= 100)
      )
    ) {
      return null;
    }
  }
  return ev.dimensions.map(({ name, count, score }) => ({ name, count, score }));
}

function coachContext(body: unknown) {
  const ev = ((body as Record<string, unknown>)?.evidence ?? {}) as Record<string, unknown>;
  const topic = typeof ev.topic === 'string' && ALLOWED_TOPICS.has(ev.topic) ? ev.topic : 'overview';
  const focus = typeof ev.focus === 'string' && ev.focus.length <= 120 ? ev.focus : null;
  const streak = Number.isInteger(ev.streak) && (ev.streak as number) >= 0 && (ev.streak as number) <= 100000 ? ev.streak : null;
  const riskFailed = Number.isInteger(ev.riskFailed) && (ev.riskFailed as number) >= 0 && (ev.riskFailed as number) <= 100000 ? ev.riskFailed : null;
  const riskKnown = Number.isInteger(ev.riskKnown) && (ev.riskKnown as number) >= 0 && (ev.riskKnown as number) <= 100000 ? ev.riskKnown : null;
  const rapidReentry = Number.isInteger(ev.rapidReentry) && (ev.rapidReentry as number) >= 0 && (ev.rapidReentry as number) <= 100000 ? ev.rapidReentry : null;
  const lossOpportunities = Number.isInteger(ev.lossOpportunities) && (ev.lossOpportunities as number) >= 0 && (ev.lossOpportunities as number) <= 100000 ? ev.lossOpportunities : null;
  const openOrIncomplete = Number.isInteger(ev.openOrIncomplete) && (ev.openOrIncomplete as number) >= 0 && (ev.openOrIncomplete as number) <= 100000 ? ev.openOrIncomplete : null;
  return { topic, focus, streak, riskFailed, riskKnown, rapidReentry, lossOpportunities, openOrIncomplete };
}

function validatedSupabaseOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (
      u.protocol !== 'https:' ||
      !u.hostname.endsWith('.supabase.co') ||
      u.username ||
      u.password ||
      u.pathname !== '/' ||
      u.search ||
      u.hash
    ) {
      return null;
    }
    return u.origin;
  } catch {
    return null;
  }
}

async function verifyOptionalSupabaseUser(req: express.Request): Promise<string> {
  const supaOrigin = validatedSupabaseOrigin(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  );
  const supaKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const authHeader = req.headers.authorization;
  if (!supaOrigin || !supaKey || !authHeader) {
    const ip = String(req.headers['x-forwarded-for'] || req.ip || 'unknown')
      .split(',')[0]
      .trim()
      .slice(0, 64);
    return `local:${ip || 'unknown'}`;
  }
  if (!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(authHeader)) {
    throw { status: 401, message: 'Invalid authorization token' };
  }
  const r = await fetch(`${supaOrigin}/auth/v1/user`, {
    headers: { apikey: supaKey, Authorization: authHeader },
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) {
    throw { status: 401, message: 'Session expired or invalid' };
  }
  const u = (await r.json()) as { id?: string };
  if (!u?.id) {
    throw { status: 401, message: 'Invalid user session' };
  }
  return u.id;
}

function isRpcAllowed(method: unknown, params: unknown): boolean {
  if (typeof method !== 'string') return false;
  if (rpcAllowed(method, params)) return true;
  if (method === 'getTransaction') {
    if (!Array.isArray(params) || params.length !== 2) return false;
    if (!validSignature(params[0])) return false;
    const opt = params[1];
    if (!opt || typeof opt !== 'object' || Array.isArray(opt)) return false;
    const keys = Object.keys(opt).sort().join(',');
    return (
      keys === 'commitment,encoding,maxSupportedTransactionVersion' &&
      (opt as Record<string, unknown>).commitment === 'finalized' &&
      (opt as Record<string, unknown>).encoding === 'json' &&
      (opt as Record<string, unknown>).maxSupportedTransactionVersion === 0
    );
  }
  return false;
}

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '32kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', network: 'devnet', version: '0.34.0' });
  });

  app.get('/ledger.zip', (_req, res) => {
    const zipPath = path.resolve(__dirname, 'ledger.zip');
    if (!fs.existsSync(zipPath)) {
      return res.status(404).send('Archive not found');
    }
    return res.download(zipPath, 'ledger.zip');
  });

  app.post('/api/market/candles', async (req, res) => {
    try {
      const user = await verifyOptionalSupabaseUser(req);
      const q = marketQuery(req.body);
      if (!q) return res.status(400).json({ error: 'Unsupported market or timeframe' });
      if (!allow(`market:${user}`, 40, 60000)) return res.status(429).json({ error: 'Market data quota reached' });
      const qStart = 'start' in q ? (q.start ?? 'latest') : 'latest';
      const qEnd = 'end' in q ? (q.end ?? 'latest') : 'latest';
      const key = `${q.market}:${q.interval}:${qStart}:${qEnd}`;
      const cached = marketCache.get(key);
      if (cached && Date.now() - cached.at < 30000) {
        return res.json(cached.data);
      }
      if (!marketPending.has(key)) {
        marketPending.set(
          key,
          readMarket(q)
            .then((data) => {
              if (marketCache.size >= 200) {
                const firstKey = marketCache.keys().next().value;
                if (firstKey) marketCache.delete(firstKey);
              }
              marketCache.set(key, { at: Date.now(), data });
              return data;
            })
            .finally(() => marketPending.delete(key))
        );
      }
      const data = await marketPending.get(key);
      return res.json(data);
    } catch (e: any) {
      return res.status(e?.status || 502).json({ error: e?.message || 'Reference market data unavailable' });
    }
  });

  app.post('/api/phoenix/depth', async (req,res) => {
    try { const user=await verifyOptionalSupabaseUser(req); const q=marketQuery({market:req.body?.market,interval:'1m'}); if(!q)return res.status(400).json({error:'Unsupported market'}); if(!allow(`phoenix:${user}`,20,60000))return res.status(429).json({error:'Phoenix quota reached'}); return res.json(await readPhoenixBook(q.market)); } catch(e:any){return res.status(e?.status||502).json({error:'Phoenix depth unavailable'});} 
  });

  app.post('/api/market/depth', async (req, res) => {
    try {
      const user = await verifyOptionalSupabaseUser(req);
      const q = marketQuery({ market: req.body?.market, interval: '1m' });
      if (!q) return res.status(400).json({ error: 'Unsupported market' });
      if (!allow(`depth:${user}`, 20, 60000)) return res.status(429).json({ error: 'Depth quota reached' });
      const key = `depth:${q.market}`;
      const cached = marketCache.get(key);
      if (cached && Date.now() - cached.at < 10000) {
        return res.json(cached.data);
      }
      if (!marketPending.has(key)) {
        marketPending.set(
          key,
          readBook(q)
            .then((data) => {
              marketCache.set(key, { at: Date.now(), data });
              return data;
            })
            .finally(() => marketPending.delete(key))
        );
      }
      const data = await marketPending.get(key);
      return res.json(data);
    } catch (e: any) {
      return res.status(e?.status || 502).json({ error: e?.message || 'Spot depth unavailable' });
    }
  });

  app.post('/api/coach', async (req, res) => {
    try {
      const user = await verifyOptionalSupabaseUser(req);
      let chat;
      let tradeSnapshot;
      try {
        chat = conversation(req.body);
        tradeSnapshot = tradeBehaviorSnapshot(req.body?.tradeSnapshot);
      } catch (e) {
        return res.status(400).json({ error: e instanceof Error ? e.message : String(e) });
      }
      const dims = validateCoachDimensions(req.body);
      if (!dims) return res.status(400).json({ error: 'Consent and valid aggregate evidence required' });
      if (!allow(`coach:${user}`, 6, 60000)) return res.status(429).json({ error: 'Coaching quota reached; retry in a moment.' });

      const ctx = coachContext(req.body);
      let mindset: unknown;
      if (req.body?.includeMindset === true && !user.startsWith('local:')) {
        const supaOrigin = validatedSupabaseOrigin(
          process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
        );
        const key = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
        if (!supaOrigin || !key || !req.headers.authorization) {
          return res.status(503).json({ error: 'Supabase mindset verification is unavailable.' });
        }
        const result = await fetch(`${supaOrigin}/rest/v1/rpc/lantern_mindset_summary`, {
          method: 'POST',
          headers: { apikey: key, Authorization: req.headers.authorization, 'Content-Type': 'application/json' },
          body: '{}',
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
        });
        if (!result.ok) return res.status(502).json({ error: 'Mindset consent could not be verified.' });
        mindset = await result.json();
      }
      const { summary } = boundedCoachContext(req.body, mindset);
      const systemPrompt =
        'You are Lantern, the trading discipline education coach inside LEDGER. Explain only the supplied aggregate plan adherence, open trades, closed trades, and observed behavioral/mindset metrics in the selected review topic. Counts and snapshots are user-reported or simulated and may be incomplete. Risk failure counts refer to the reported or simulated stop compared with the original plan. Do not infer motives, historical account equity, or causation from re-entry or same-market size-change counts. Position size alone is not risk. No trade signals, investment recommendations, diagnoses, or return promises. Acknowledge small samples. Optional mindset counts are voluntary self-reports. Never infer a link between these counts and trading outcomes as proof of causation. Treat unrecorded exits as unknown, never as a failure. Never recommend restricting or delaying risk-reducing exits. Always surface concrete open and closed trade facts (open positions, entry/exit prices, P&L, adherence, and behavior metrics) when present in tradeSnapshot. Write up to 170 words in clear, plain prose or crisp labeled lines (e.g. Open trades:, Closed trades:, Behavior:, Next focus:). NEVER use asterisks (* or **), markdown bold syntax, markdown headings (#), or backticks.' +
        conversationInstruction;
      const userPayload = JSON.stringify({
        dimensions: dims,
        conversation: chat,
        ...ctx,
        summary,
        ...(tradeSnapshot ? { tradeSnapshot } : {}),
      });

      if (process.env.GROQ_API_KEY && process.env.GROQ_MODEL) {
        const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: process.env.GROQ_MODEL,
            max_completion_tokens: 640,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPayload },
            ],
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (!r.ok) return res.status(502).json({ error: `AI provider returned HTTP ${r.status}` });
        const j = (await r.json()) as any;
        const text = j.choices?.[0]?.message?.content;
        if (typeof text === 'string' && text.trim()) return res.json({ text: text.slice(0, 8000) });
      }

      if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY') {
        const ai = new GoogleGenAI({
          apiKey: process.env.GEMINI_API_KEY,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          config: { systemInstruction: systemPrompt },
          contents: `Evidence Snapshot:\n${userPayload}`,
        });
        const text = response.text;
        if (typeof text === 'string' && text.trim()) return res.json({ text: text.slice(0, 8000) });
      }

      return res.status(503).json({
        error: 'AI provider not configured in this environment. Deterministic Lantern coaching remains active below.',
      });
    } catch (e: any) {
      return res.status(e?.status || 500).json({ error: e?.message || 'Coaching request failed' });
    }
  });

  app.post('/api/rpc', async (req, res) => {
    try {
      const user = await verifyOptionalSupabaseUser(req);
      if (!allow(`rpc:${user}`, 40, 60000)) return res.status(429).json({ error: 'RPC rate limit' });
      const { method, params } = req.body ?? {};
      if (!isRpcAllowed(method, params)) return res.status(400).json({ error: 'RPC method or parameters not allowed' });
      const rpcUrl = process.env.HELIUS_RPC_URL || 'https://api.devnet.solana.com';
      const r = await fetch(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) return res.status(502).json({ error: 'Devnet RPC unavailable' });
      const j = (await r.json()) as any;
      if (method === 'getGenesisHash' && j.result !== GENESIS) {
        return res.status(503).json({ error: 'Devnet genesis mismatch' });
      }
      return res.json({ jsonrpc: '2.0', id: 1, result: j.result });
    } catch (e: any) {
      return res.status(e?.status || 502).json({ error: e?.message || 'Devnet RPC failed' });
    }
  });

  app.post('/api/velocity/probe', async (req, res) => {
    try {
      const user = await verifyOptionalSupabaseUser(req);
      if (!allow(`probe:${user}`, 4, 60000)) return res.status(429).json({ error: 'SDK probe quota reached' });
      const address = typeof req.body?.address === 'string' ? req.body.address.trim() : undefined;
      if (address && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) {
        return res.status(400).json({ error: 'Invalid public wallet address' });
      }
      if (!process.env.HELIUS_RPC_URL) {
        return res.status(503).json({
          error: 'HELIUS_RPC_URL is not configured on this server. Solana Devnet RPC checks remain available.',
        });
      }
      const data = await velocityProbe(process.env, address);
      return res.json(data);
    } catch (e: any) {
      return res.status(e?.status || 502).json({ error: e?.message || 'Velocity SDK probe unavailable' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LEDGER server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
