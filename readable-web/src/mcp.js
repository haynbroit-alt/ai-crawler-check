// MCP server over Streamable HTTP. Stateless, no authentication, read-only tools. JSON-RPC 2.0.
// One JSON answer per POST; no server-sent stream.
//
// Dual-era, as described in the MCP specification "Versioning and Compatibility" (2026-07-28):
//   - modern requests (revision 2026-07-28): no handshake; every request carries its protocol
//     version in params._meta and in the MCP-Protocol-Version header; server/discover; results
//     carry resultType; list results carry ttlMs and cacheScope; mirrored headers are validated.
//   - legacy requests (2024-11-05 to 2025-11-25): the initialize handshake.
import { TOOLS, runTool, InputError } from "./service.js";
import { readBodyCapped } from "./body.js";

export const MODERN = ["2026-07-28"];
export const LEGACY = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const SUPPORTED = [...MODERN, ...LEGACY];
const K = { pv: "io.modelcontextprotocol/protocolVersion", server: "io.modelcontextprotocol/serverInfo" };
const INFO = { name: "readable-web", title: "Readable Web", version: "1.0.0" };
const INSTRUCTIONS = "Readable Web answers questions about what websites tell AI crawlers in robots.txt. Use check_site for a live reading of any site, get_atlas_site and get_atlas_stats for dated measurements of the most visited sites, build_ai_policy to write robots.txt lines for a site owner, identify_bot for a user agent. Answers describe what a robots.txt asks; they do not prove what a crawler does. Quote the collection date when you cite Atlas numbers.";
const CODE = { parse: -32700, invalid: -32600, notFound: -32601, params: -32602, headerMismatch: -32020, unsupportedVersion: -32022 };

const rpcError = (id, code, message, data) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });
const answer = (status, body) => ({ status, body });

function decodeHeaderValue(v) {
  const m = /^=\?base64\?(.*)\?=$/.exec(v);
  if (!m) return v;
  try { return new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))); } catch { return null; }
}

async function callTool(params, deps, onEvent) {
  const name = params && params.name;
  if (typeof name !== "string" || !TOOLS.some((t) => t.name === name)) return { unknown: String(name).slice(0, 60) };
  onEvent("mcp_tool_call", name);
  try {
    const out = await runTool(name, params.arguments, deps);
    return { result: { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out, isError: false } };
  } catch (e) {
    const message = e instanceof InputError ? e.message : "The tool failed. Try again later.";
    return { result: { content: [{ type: "text", text: message }], isError: true } };
  }
}

// ----- modern era (2026-07-28) -----
async function handleModern(msg, headers, deps, onEvent) {
  const { id, method, params } = msg;
  const meta = (params && typeof params === "object" && params._meta) || {};
  const bodyVersion = typeof meta[K.pv] === "string" ? meta[K.pv] : null;
  const headerVersion = headers.get("mcp-protocol-version");
  const mismatch = (m) => answer(400, rpcError(id, CODE.headerMismatch, `Header mismatch: ${m}`));
  if (!headerVersion) return mismatch("the MCP-Protocol-Version header is missing");
  if (!bodyVersion) return mismatch(`params._meta["${K.pv}"] is missing`);
  if (headerVersion !== bodyVersion) return mismatch(`MCP-Protocol-Version header value '${headerVersion.slice(0, 20)}' does not match body value '${bodyVersion.slice(0, 20)}'`);
  if (!MODERN.includes(bodyVersion)) return answer(400, rpcError(id, CODE.unsupportedVersion, "Unsupported protocol version", { supported: SUPPORTED, requested: bodyVersion.slice(0, 20) }));
  const hMethod = headers.get("mcp-method");
  if (!hMethod) return mismatch("the Mcp-Method header is missing");
  if (hMethod !== method) return mismatch(`Mcp-Method header value '${hMethod.slice(0, 40)}' does not match body value '${method.slice(0, 40)}'`);
  const serverMeta = { [K.server]: { name: INFO.name, version: INFO.version } };
  const ok = (result) => answer(200, { jsonrpc: "2.0", id, result: { resultType: "complete", ...result, _meta: serverMeta } });
  switch (method) {
    case "server/discover":
      onEvent("mcp_discover");
      return ok({ supportedVersions: SUPPORTED, capabilities: { tools: {} }, instructions: INSTRUCTIONS, ttlMs: 3600000, cacheScope: "public" });
    case "tools/list":
      return ok({ tools: TOOLS, ttlMs: 3600000, cacheScope: "public" });
    case "tools/call": {
      const hName = headers.get("mcp-name");
      if (!hName) return mismatch("the Mcp-Name header is missing");
      const decoded = decodeHeaderValue(hName);
      if (decoded !== (params && params.name)) return mismatch(`Mcp-Name header value '${String(decoded).slice(0, 60)}' does not match body value '${String(params && params.name).slice(0, 60)}'`);
      const r = await callTool(params, deps, onEvent);
      if (r.unknown !== undefined) return answer(400, rpcError(id, CODE.params, `Unknown tool: ${r.unknown}`));
      return ok(r.result);
    }
    case "resources/list": return ok({ resources: [], ttlMs: 3600000, cacheScope: "public" });
    case "prompts/list": return ok({ prompts: [], ttlMs: 3600000, cacheScope: "public" });
    default:
      return answer(404, rpcError(id, CODE.notFound, `Method not found: ${method.slice(0, 60)}`));
  }
}

// ----- legacy era (initialize handshake) -----
async function handleLegacy(msg, deps, onEvent) {
  const { id, method, params } = msg;
  switch (method) {
    case "initialize": {
      onEvent("mcp_initialize");
      const asked = params && typeof params.protocolVersion === "string" ? params.protocolVersion : null;
      return answer(200, { jsonrpc: "2.0", id, result: { protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], capabilities: { tools: { listChanged: false } }, serverInfo: INFO, instructions: INSTRUCTIONS } });
    }
    case "ping": return answer(200, { jsonrpc: "2.0", id, result: {} });
    case "tools/list": return answer(200, { jsonrpc: "2.0", id, result: { tools: TOOLS } });
    case "tools/call": {
      const r = await callTool(params, deps, onEvent);
      if (r.unknown !== undefined) return answer(200, rpcError(id, CODE.params, `Unknown tool: ${r.unknown}`));
      return answer(200, { jsonrpc: "2.0", id, result: r.result });
    }
    case "resources/list": return answer(200, { jsonrpc: "2.0", id, result: { resources: [] } });
    case "prompts/list": return answer(200, { jsonrpc: "2.0", id, result: { prompts: [] } });
    default: return answer(200, rpcError(id, CODE.notFound, `Method not found: ${method.slice(0, 60)}`));
  }
}

// Returns { status, body } or null for a notification.
export async function handleRpc(msg, headers, deps, onEvent = () => {}) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return answer(400, rpcError(msg && typeof msg === "object" && !Array.isArray(msg) ? msg.id : null, CODE.invalid, "Invalid JSON-RPC request"));
  }
  if (msg.id === undefined || msg.method.startsWith("notifications/")) return null;
  const meta = (msg.params && typeof msg.params === "object" && msg.params._meta) || {};
  const headerVersion = headers.get("mcp-protocol-version");
  const isLegacyVersion = (v) => LEGACY.includes(v);
  const modern = msg.method === "server/discover" || typeof meta[K.pv] === "string" || (headerVersion && !isLegacyVersion(headerVersion) && msg.method !== "initialize");
  return modern ? handleModern(msg, headers, deps, onEvent) : handleLegacy(msg, deps, onEvent);
}

export async function handleMcpHttp(request, deps, onEvent) {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id", "access-control-allow-methods": "POST, OPTIONS" };
  const send = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...cors, ...(body === null ? {} : { "content-type": "application/json" }), "cache-control": "no-store" } });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return new Response(JSON.stringify(rpcError(null, -32000, "This MCP endpoint accepts POST only. Supported protocol versions: " + SUPPORTED.join(", "))), { status: 405, headers: { ...cors, allow: "POST, OPTIONS", "content-type": "application/json" } });
  let body;
  try {
    let text;
    try { text = await readBodyCapped(request, 600000); } catch { return send(413, rpcError(null, CODE.invalid, "Request too large")); }
    body = JSON.parse(text);
  } catch {
    return send(400, rpcError(null, CODE.parse, "Parse error"));
  }
  if (Array.isArray(body)) {
    // JSON-RPC batches existed only in protocol version 2025-03-26; answered for those clients.
    if (!body.length || body.length > 20) return send(400, rpcError(null, CODE.invalid, "Invalid batch"));
    const answers = [];
    for (const m of body) { const r = await handleRpc(m, request.headers, deps, onEvent); if (r) answers.push(r.body); }
    return answers.length ? send(200, answers) : send(202, null);
  }
  const r = await handleRpc(body, request.headers, deps, onEvent);
  return r === null ? send(202, null) : send(r.status, r.body);
}
