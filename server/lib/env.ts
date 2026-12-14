import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value && process.env.NODE_ENV === "production") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? "";
}

function optional(name: string): string {
  return process.env[name] ?? "";
}

export const env = {
  jwtSecret: required("JWT_SECRET"),
  isProduction: process.env.NODE_ENV === "production",
  /** True when running as a Vercel Serverless Function */
  isVercel: Boolean(process.env.VERCEL),
  databaseUrl: required("DATABASE_URL"),

  // Gemini (direct Google API)
  geminiApiKey: optional("GEMINI_API_KEY"),
  geminiModel: optional("GEMINI_MODEL") || "gemini-3.8-flash",

  // Vercel AI Gateway (preferred when deployed on Vercel)
  aiGatewayApiKey: optional("AI_GATEWAY_API_KEY"),
  vercelOidcToken: optional("VERCEL_OIDC_TOKEN"),
  aiGatewayModel: optional("AI_GATEWAY_MODEL") || "google/gemini-3.8-flash",
};
