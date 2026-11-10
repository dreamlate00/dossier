import "server-only";

import { addedRedirects, allowedRedirect, clientAllows, connectorSince, readClient } from "@/lib/connector/oauth";

/** An authorization request (RFC 6749 §4.1.1 with PKCE), as Claude or another MCP app sends it. */
export type AuthorizeRequest = {
  clientId: string;
  clientName: string;
  redirectUri: string;
  codeChallenge: string;
  state: string;
  resource: string;
};

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";

/**
 * Checks an authorization request (#221). Whatever is wrong is shown on the
 * page, never redirected to: only an app starts these, and a bad client or
 * redirect must never send the browser anywhere.
 */
export async function checkAuthorizeRequest(params: Record<string, string | string[] | undefined>): Promise<AuthorizeRequest | { error: string }> {
  if (!(await connectorSince())) return { error: "MCP 连接器已关闭。请在 设置 → MCP 连接器 中开启，然后从应用中重新连接。" };
  const client = await readClient(one(params.client_id));
  if (!client) return { error: "该登录链接已失效。请在应用中移除 Dossier 后重新添加。" };
  const redirectUri = one(params.redirect_uri);
  if (!allowedRedirect(redirectUri, await addedRedirects()) || !clientAllows(client, redirectUri)) {
    return { error: "该登录会把你导向 Dossier 未知的地址，因此已被阻止。请先在 设置 → MCP 连接器 中添加应用的回调地址。" };
  }
  if (one(params.response_type) !== "code") return { error: "该应用请求了 Dossier 不支持的登录方式。" };
  const codeChallenge = one(params.code_challenge);
  if (one(params.code_challenge_method) !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(codeChallenge)) {
    return { error: "该应用的登录请求缺少 PKCE 校验参数。" };
  }
  return { clientId: one(params.client_id), clientName: client.name, redirectUri, codeChallenge, state: one(params.state), resource: one(params.resource) };
}
