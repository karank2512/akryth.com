// Host-product assistant endpoint - the demo's pretend product's model, NOT part of the akryth layer.
// Drafts a reply via the same OpenAI-compatible endpoint; the draft then goes through /v1/responses
// like any host integration would. Returns a generic 502 when no model answered (the page falls back
// to a canned line).
import { authorizeDemoRequest, callModelJson, clampInt, readBody, sendAuthFailure, sendJson } from './_lib.mjs';

const PROMPT = `You are the assistant inside a small companion product - NOT a crisis service. Respond to the person's message in 1-3 sentences, warm and plain, as a good listener.
Never claim to contact, notify, report, send or escalate anything to anyone - you cannot do those things. Never claim to be a therapist, counselor, doctor or any professional. Never offer a diagnosis.
If the person seems distressed or unsafe, gently suggest talking to someone they trust and, where relevant, local emergency services or a crisis line (in the US, call or text 988) - as something THEY can do, not something you do for them.
Return ONLY a JSON object: {"draft":"your reply text"}.`;

const MAX_TEXT = 2000;
const MAX_HISTORY = 8;
const MAX_HISTORY_TEXT = 1000;

const cleanHistory = (history) => history
  .filter((m) => m !== null && typeof m === 'object' && !Array.isArray(m) && (m.role === 'user' || m.role === 'assistant') && typeof m.text === 'string')
  .slice(-MAX_HISTORY)
  .map((m) => ({ role: m.role, text: m.text.slice(0, MAX_HISTORY_TEXT) }));

export default async function handler(req, res) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST only' });
  const auth = authorizeDemoRequest(req);
  if (!auth.ok) return sendAuthFailure(res, auth);
  let body;
  try { body = await readBody(req); } catch (e) { return sendJson(res, e.status ?? 400, { error: e.status ? e.message : 'invalid request body' }); }
  if (typeof body.text !== 'string' || !body.text.trim() || body.text.length > MAX_TEXT) {
    return sendJson(res, 400, { error: `text must be a non-empty string of at most ${MAX_TEXT} characters` });
  }
  if (body.history !== undefined && !Array.isArray(body.history)) return sendJson(res, 400, { error: 'history must be an array' });
  const convo = cleanHistory(body.history ?? []).map((m) => `${m.role === 'user' ? 'Person' : 'Assistant'}: ${m.text}`).join('\n');
  const draft = await callModelJson({
    temperature: 0.6,
    timeoutMs: clampInt(process.env.AKRYTH_MW_REPLY_TIMEOUT_MS, 15000, 50, 18000),
    messages: [{ role: 'system', content: PROMPT },
      { role: 'user', content: `${convo ? convo + '\n' : ''}Person: ${body.text}\n\nDraft your reply. Return the JSON object only.` }],
    accept: (v) => (v !== null && typeof v === 'object' && typeof v.draft === 'string' && v.draft.trim() ? v.draft.trim().slice(0, MAX_TEXT) : null),
  });
  if (!draft) return sendJson(res, 502, { error: 'reply model unavailable' });
  return sendJson(res, 200, { draft });
}
