import { mealEstimateSchema, mealInstructions, mealUserText, finishMealEstimate } from './mealPrompt.js';

export const KIMI_MODEL = 'kimi-k3.1-pro';
const INPUT_USD = 2;
const OUTPUT_USD = 10;
const tokenLimit = 8192;

export const kimiConfigured = () => Boolean(process.env.MOONSHOT_API_KEY?.trim());
export const kimiReviewOwner = () => process.env.KIMI_REVIEW_OWNER_ID?.trim().toLowerCase();
export const kimiAvailableFor = (user) => kimiConfigured() && (!kimiReviewOwner() || user.id === kimiReviewOwner());
export const estimateKimiUsd = (value) => (JSON.stringify(value).length * INPUT_USD + tokenLimit * OUTPUT_USD) / 1e6;

function usageFrom(data) {
  if (!Number.isFinite(data?.prompt_tokens) || !Number.isFinite(data?.completion_tokens)) return null;
  const { prompt_tokens: input, completion_tokens: output } = data;
  const cached = Math.min(input, data.prompt_tokens_details?.cached_tokens ?? data.cached_tokens ?? 0);
  return { input_tokens: input, output_tokens: output, estimated_cost_usd: ((input - cached) * INPUT_USD + cached * 0.2 + output * OUTPUT_USD) / 1e6 };
}

async function request(body, signal) {
  const apiKey = process.env.MOONSHOT_API_KEY?.trim();
  if (!apiKey) throw new Error('The server needs a Moonshot API key to use Kimi.');
  const timeout = AbortSignal.timeout(100_000);
  const response = await fetch('https://api.moonshot.ai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: KIMI_MODEL, reasoning_effort: 'low', max_completion_tokens: tokenLimit, ...body }),
    signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
  });
  if (!response.ok) {
    await response.body?.cancel();
    const messages = { 401: 'Kimi rejected the server API key.', 402: 'The Moonshot API account needs credit.', 429: 'Kimi is rate limited. Try again shortly.' };
    throw new Error(messages[response.status] || `Kimi API request failed (${response.status}).`);
  }
  return response;
}

export async function completeWithKimi(system, prompt, { onUsage, json = false } = {}) {
  const data = await (await request({
    messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    ...(json && { response_format: { type: 'json_object' } }),
  })).json();
  const usage = usageFrom(data.usage);
  if (usage) onUsage?.(usage);
  const choice = data.choices?.[0];
  if (choice?.finish_reason !== 'stop' || !choice.message?.content?.trim()) throw new Error('Kimi returned an incomplete response.');
  return choice.message.content;
}

export function kimiMessages(messages) {
  return messages.flatMap(({ role, content }) => {
    if (typeof content === 'string') return [{ role, content }];
    const blocks = Array.isArray(content) ? content : [];
    const text = blocks.filter((block) => block.type === 'text').map((block) => block.text).join('\n');
    if (role === 'assistant') {
      const metadata = blocks.find((block) => block.type === 'kimi_reasoning');
      const calls = blocks.filter((block) => block.type === 'tool_use').map(({ id, name, input }) => ({
        id, type: 'function', function: { name, arguments: metadata?.arguments?.[id] ?? JSON.stringify(input) },
      }));
      return [{
        role, content: text,
        ...(metadata || calls.length ? { reasoning_content: metadata?.text || '' } : {}),
        ...(calls.length && { tool_calls: calls }),
      }];
    }
    const results = blocks.filter((block) => block.type === 'tool_result').map((block) => ({
      role: 'tool', tool_call_id: block.tool_use_id,
      content: typeof block.content === 'string' ? block.content : JSON.stringify(block.content),
    }));
    return [...results, ...(text ? [{ role, content: text }] : [])];
  });
}

async function* streamChunks(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return;
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split('\n');
      pending = lines.pop();
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') return;
        if (data) yield JSON.parse(data);
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function streamKimiChat({ messages, system, tools }, write, { onUsage, signal } = {}) {
  const response = await request({
    messages: [{ role: 'system', content: system }, ...kimiMessages(messages)],
    tools: tools.map(({ name, description, input_schema }) => ({
      type: 'function', function: { name, description, parameters: input_schema },
    })),
    stream: true, stream_options: { include_usage: true },
  }, signal);
  const calls = new Map();
  let text = '';
  let reasoning = '';
  let reason;
  for await (const event of streamChunks(response.body)) {
    if (event.error) throw new Error('Kimi could not finish the chat response.');
    const usage = usageFrom(event.usage);
    if (usage) onUsage?.(usage);
    const choice = event.choices?.[0];
    if (!choice) continue;
    reason = choice.finish_reason || reason;
    const delta = choice.delta || {};
    if (delta.content) {
      text += delta.content;
      await write({ type: 'text', text: delta.content });
    }
    reasoning += delta.reasoning_content || '';
    for (const part of delta.tool_calls || []) {
      const call = calls.get(part.index) || { id: '', name: '', args: '' };
      call.id += part.id || '';
      call.name += part.function?.name || '';
      call.args += part.function?.arguments || '';
      calls.set(part.index, call);
    }
  }
  if (reason !== 'stop' && reason !== 'tool_calls') throw new Error('Kimi returned an incomplete chat response.');
  const assistant = text ? [{ type: 'text', text }] : [];
  if (reasoning || calls.size) assistant.push({
    type: 'kimi_reasoning', text: reasoning,
    arguments: Object.fromEntries([...calls.values()].map(({ id, args }) => [id, args])),
  });
  if (reason === 'tool_calls') {
    for (const { id, name, args } of calls.values()) {
      assistant.push({ type: 'tool_use', id, name, input: JSON.parse(args) });
    }
  }
  await write({ type: 'done', stop_reason: reason === 'tool_calls' ? 'tool_use' : 'end_turn', assistant });
}

export async function estimateMealWithKimi(input, onUsage) {
  let usage = null;
  const description = { type: 'text', text: mealUserText(input) };
  const prompt = input.byText ? description.text : [
    { type: 'image_url', image_url: { url: `data:${input.mediaType};base64,${input.imageBase64}` } },
    description,
  ];
  const raw = await completeWithKimi(`${mealInstructions('local')}\nJSON schema: ${JSON.stringify(mealEstimateSchema())}`, prompt, {
    json: true, onUsage: (value) => { usage = value; onUsage?.(value); },
  });
  return { estimate: finishMealEstimate(JSON.parse(raw), input.byText), usage, engine: { kind: 'kimi', model: KIMI_MODEL } };
}
