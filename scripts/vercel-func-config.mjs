/**
 * Build Output API `.vc-config.json` for the single `/api` Node function.
 *
 * `useWebApi: true` is required: the handler returns a Web `Response` (Hono/tRPC).
 * Without it, the Node launcher treats the default export as `(req, res) => void`,
 * ignores the returned Response, hangs until maxDuration, then returns plain text
 * ("An error occurred…") — which the client fails to parse as JSON.
 */
export const vercelFuncConfig = {
  runtime: "nodejs22.x",
  handler: "index.js",
  launcherType: "Nodejs",
  useWebApi: true,
  shouldAddHelpers: false,
  supportsResponseStreaming: true,
  maxDuration: 60,
};
