// Answers POST /api/ask over HTTP, for both servers (Express and Vercel). When the screen asks for { stream: true }, progress is sent as it
// happens, one JSON object per line: { step } and { draft } (the answer as it is written) ... then { done: { status, body } }. Nothing is sent early until the first step exists, so a
// refused request (signed out, too fast, bad question) is still an ordinary reply with its own HTTP status.

import { handleAsk } from './handler.js';

export async function respondAsk(req, res, { ip, handle = handleAsk } = {}) {
  const wantsStream = !!(req.body && req.body.stream === true);
  let streaming = false;
  const line = (value) => { res.write(`${JSON.stringify(value)}\n`); res.flush?.(); };
  const send = (value) => {
    if (!streaming) {
      streaming = true;
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-transform'); // no-transform: nothing may hold the lines back to compress them
      res.setHeader('X-Accel-Buffering', 'no');
    }
    line(value);
  };
  const live = wantsStream ? { onStep: (step) => send({ step }), onDraft: (draft) => send({ draft }) } : {};

  const out = await handle({ method: req.method, body: req.body, headers: req.headers || {}, ...(ip ? { ip } : {}) }, live);
  if (streaming) { line({ done: { status: out.status, body: out.body } }); res.end(); return; }
  res.setHeader('Cache-Control', 'no-store');
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  res.status(out.status).json(out.body);
}
