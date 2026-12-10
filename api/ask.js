// Vercel serverless function: the production twin of POST /api/ask in server/index.js (Ask the Brain, answered on the server).
// Uses the same environment variables as the rest of the app (SUPABASE_*, GROQ_API_KEY*, optional GEMINI_API_KEY, ASK_RATE_PER_MIN, ASK_LOG).

import { respondAsk } from '../server/ask/respond.js';

// retrieving + two AI calls normally take 3-10 s, but a queue for the shared per-minute AI budget can add more
export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  await respondAsk(req, res);
}
