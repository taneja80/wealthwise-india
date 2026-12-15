import { env } from "./env";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type ChatCompletionResponse = {
  choices?: Array<{ message?: { content?: string } }>;
};

export type LlmProvider = "ai-gateway" | "gemini" | "none";

export function resolveLlmProvider(): LlmProvider {
  if (env.aiGatewayApiKey || (env.isVercel && !env.geminiApiKey)) {
    return "ai-gateway";
  }
  if (env.geminiApiKey) {
    return "gemini";
  }
  return "none";
}

/**
 * Call Gemini 3.8 Flash via Vercel AI Gateway (preferred on Vercel) or the
 * Google Gemini OpenAI-compatible Chat Completions API.
 */
export async function generateChatCompletion(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number; timeoutMs?: number; oidcToken?: string } = {},
): Promise<{ content: string; provider: Exclude<LlmProvider, "none"> }> {
  const provider = resolveLlmProvider();
  if (provider === "none") {
    throw new Error(
      "No LLM configured. Set GEMINI_API_KEY or AI_GATEWAY_API_KEY (or deploy on Vercel with OIDC).",
    );
  }

  const temperature = options.temperature ?? 0.7;
  const maxTokens = options.maxTokens ?? 500;
  const timeoutMs = options.timeoutMs ?? 45_000;

  if (provider === "ai-gateway") {
    const token =
      env.aiGatewayApiKey ||
      options.oidcToken ||
      process.env.VERCEL_OIDC_TOKEN ||
      env.vercelOidcToken;
    if (!token) {
      throw new Error("AI Gateway selected but no AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN is set");
    }

    const response = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.aiGatewayModel,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`AI Gateway returned ${response.status}: ${body.slice(0, 200)}`);
    }

    const data = (await response.json()) as ChatCompletionResponse;
    const content =
      data.choices?.[0]?.message?.content ??
      "I'm sorry, I couldn't generate a response at the moment. Please try again.";
    return { content, provider };
  }

  // Direct Gemini OpenAI-compatible API
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.geminiApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.geminiModel,
        messages,
        temperature,
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    },
  );

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Gemini returned ${response.status}: ${body.slice(0, 200)}`);
  }

  const data = (await response.json()) as ChatCompletionResponse;
  const content =
    data.choices?.[0]?.message?.content ??
    "I'm sorry, I couldn't generate a response at the moment. Please try again.";
  return { content, provider: "gemini" };
}
