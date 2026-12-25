// ضع هذا الملف في GitHub على المسار: netlify/functions/gemini.js
// ثم اربط المستودع في Netlify وأضف المتغير السري GEMINI_API_KEY

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8'
};

function jsonResp(obj, status = 200) {
  return {
    statusCode: status,
    headers: CORS_HEADERS,
    body: JSON.stringify(obj)
  };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return jsonResp({ error: 'Method not allowed' }, 405);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResp({ error: 'Missing GEMINI_API_KEY in Netlify Environment variables' }, 500);
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (_) {
    return jsonResp({ error: 'Invalid JSON body' }, 400);
  }

  const prompt = String(body.prompt || '').slice(0, 2000).trim();
  const system = String(body.system || 'أجب باللغة العربية بأسلوب ودود ومختصر وبدون تنوين.').slice(0, 600);
  if (!prompt) {
    return jsonResp({ error: 'Empty prompt' }, 400);
  }

  const models = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3.8-flash'];
  let lastStatus = 502;
  let lastMessage = 'Upstream error';

  try {
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `${system}\n\nسؤال المستخدم: ${prompt}` }] }]
        })
      });
      if (r.ok) {
        const data = await r.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        if (!text) return jsonResp({ error: 'Empty reply' }, 502);
        return jsonResp({ text: text.replace(/[\u064B\u064C\u064D]/g, '').trim() }, 200);
      }
      lastStatus = r.status;
      try {
        const errJson = await r.json();
        if (errJson?.error?.message) lastMessage = String(errJson.error.message).slice(0, 120);
      } catch (_) {}
      if (r.status !== 404) break;
    }
    return jsonResp({ error: lastMessage, status: lastStatus }, 502);
  } catch (_) {
    return jsonResp({ error: 'Request failed' }, 500);
  }
};
