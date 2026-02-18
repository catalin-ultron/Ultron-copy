import OpenAI from "openai";

export function getOpenClawClient() {
  return new OpenAI({
    baseURL: process.env.OPENCLAW_API_URL,
    apiKey: process.env.OPENCLAW_AUTH_TOKEN,
    timeout: 30_000, // 30s connection timeout
  });
}

export async function streamChat(
  systemPrompt: string,
  messages: Array<{ role: string; content: string }>
) {
  const client = getOpenClawClient();

  const stream = await client.chat.completions.create({
    model: process.env.OPENCLAW_MODEL || "openrouter/anthropic/claude-sonnet-4",
    messages: [
      { role: "system", content: systemPrompt },
      ...messages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
    ],
    stream: true,
  });

  return stream;
}
