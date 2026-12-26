import ApiError from '../utils/ApiError.js';

const model = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
export const geminiConfigured = () => Boolean(process.env.GEMINI_API_KEY);

const FALLBACK = "I could not come up with an answer for that. Could you rephrase your question?";

function parseReply(text) {
  if (!text) return { reply: FALLBACK, productIds: [] };
  const clean = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    const json = JSON.parse(clean);
    return {
      reply: String(json.reply || '').trim() || FALLBACK,
      productIds: Array.isArray(json.productIds) ? json.productIds.map(String) : [],
    };
  } catch {
    return { reply: text.slice(0, 600), productIds: [] };
  }
}

// system: instructions + catalogue, history: [{ role: 'user'|'assistant', text }], message: latest user text
export async function askGemini({ system, history, message }) {
  const contents = [
    ...history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.text }] })),
    { role: 'user', parts: [{ text: message }] },
  ];

  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: { responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new ApiError(504, 'The assistant took too long to answer. Please try again');
  }

  if (res.status === 429) {
    throw new ApiError(429, 'The assistant is getting a lot of requests right now. Please try again in a minute');
  }
  if (!res.ok) {
    console.error('Gemini error', res.status, (await res.text()).slice(0, 300));
    throw new ApiError(503, 'The assistant is unavailable right now. Please try again later');
  }

  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || [])
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim();
  return parseReply(text);
}
