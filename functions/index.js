// Optional: Spotr chat endpoint (Firebase Cloud Functions v2).
// Deploy:  firebase functions:secrets:set ANTHROPIC_API_KEY  &&  firebase deploy --only functions
// Then set VITE_COACH_ENDPOINT to the function URL and rebuild the app.
import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

const KEY = defineSecret('ANTHROPIC_API_KEY');

export const coach = onRequest({ secrets: [KEY], cors: true, maxInstances: 5 }, async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  const { system, context, messages } = req.body ?? {};
  if (typeof system !== 'string' || typeof context !== 'string' || !Array.isArray(messages)) return res.status(400).json({ error: 'bad request' });
  const msgs = messages.slice(-10).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text ?? '').slice(0, 2000) }));
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': KEY.value(), 'anthropic-version': '2023-06-01' },
    // Check https://docs.claude.com for the current model name before deploying.
    body: JSON.stringify({ model: 'claude-sonnet-5-5', max_tokens: 400, system: `${system}\n\nUSER DATA (the only facts you may use):\n${context.slice(0, 20000)}`, messages: msgs }),
  });
  if (!r.ok) return res.status(502).json({ error: 'upstream' });
  const data = await r.json();
  res.json({ reply: (data.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') });
});
