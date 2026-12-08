import { listCases, getCase, safeEq, sendJson } from './_lib.mjs';

// GET /v1/cases and /v1/cases/:id - reviewer view. Requires AKRYTH_MW_DEMO_TOKEN; no fallback token.
export default async function handler(req, res) {
  if (req.method !== 'GET') return sendJson(res, 405, { error: 'GET only' });
  const expected = process.env.AKRYTH_MW_DEMO_TOKEN;
  const token = String(req.headers?.authorization ?? '').replace(/^Bearer\s+/i, '');
  if (!expected || !token || !safeEq(token, expected)) return sendJson(res, 401, { error: 'unknown reviewer token' });
  const id = req.query?.id ?? new URL(req.url ?? '/', 'http://localhost').searchParams.get('id');
  if (id) {
    const c = getCase('demo-tenant', String(id));
    return sendJson(res, c ? 200 : 404, c ?? { error: 'not found' });
  }
  return sendJson(res, 200, { cases: listCases('demo-tenant') });
}
