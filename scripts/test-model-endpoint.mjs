import fs from 'fs';
import path from 'path';

const cwdEnv = path.join(process.cwd(), '.env');
if (fs.existsSync(cwdEnv)) {
  const content = fs.readFileSync(cwdEnv, 'utf8');
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
      const [k, ...v] = trimmed.split('=');
      const key = k.trim();
      const val = v.join('=').trim().replace(/^["']|["']$/g, '');
      if (key && !process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

const targetModel = process.argv[2] || 'chatgpt-web/gpt-5.6-sol-high';
const apiProvider = (process.env.API_PROVIDER || 'omniroute').toLowerCase();
const timeoutMs = Math.max(1000, parseInt(process.env.FETCH_TIMEOUT_MS || '30000', 10) || 30000);

let baseUrl = process.env.OMNIROUTE_BASE_URL || 'http://localhost:20128/v1';
let apiKey = process.env.OMNIROUTE_API_KEY || 'omniroute-default-key';

if (apiProvider === 'openrouter') {
  baseUrl = 'https://openrouter.ai/api/v1';
  apiKey = process.env.OPENROUTER_API_KEY || '';
}

const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
console.log(`\n📡 Testing Model Endpoint...`);
console.log(`   Provider: ${apiProvider}`);
console.log(`   Model ID: ${targetModel}`);
console.log(`   Endpoint: ${endpoint}\n`);

const payload = {
  model: targetModel,
  messages: [{ role: 'user', content: 'Ping: Respond with "STATUS_OK" if online.' }],
  max_tokens: 50,
  temperature: 0.1
};

const startTime = Date.now();

try {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs)
  });

  const body = await res.text();
  const latency = Date.now() - startTime;
  console.log(`📥 Response Received (${latency} ms):`);
  console.log(`   HTTP Status: ${res.status} ${res.statusText}`);

  try {
    const json = JSON.parse(body);
    if (res.status === 200) {
      console.log(`\n✅ MODEL ACCEPTS REQUEST!`);
      console.log(`   Output: ${json.choices?.[0]?.message?.content || JSON.stringify(json)}`);
    } else {
      console.log(`\n⚠️ GATEWAY / MODEL ERROR (${res.status}):`);
      console.log(`   Error Details:`, JSON.stringify(json, null, 2));
    }
  } catch {
    console.log(`   Raw Output: ${body.slice(0, 300)}`);
  }
} catch (err) {
  console.error(`\n❌ Network Connection Error:`, err.message);
  process.exitCode = 1;
}
