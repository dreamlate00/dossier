import { AiError } from "../errors";

/** Enough for a server that moves /v1 around; more is a loop. */
const MAX_REDIRECTS = 3;

export const REDIRECT_REFUSED =
  "AI 服务器把请求转发到了另一个地址。Dossier 不会把你的 API 密钥发到那里：请改为在 设置 → AI 服务 中填写该地址。";

/**
 * A fetch for requests that carry an API key (E11-5): the AI server's address
 * is set by the user, so a redirect to another host is refused instead of
 * followed with the key attached. Same-origin redirects that keep the method
 * and body (307, 308) are still followed.
 */
export function keyGuardedFetch(fetchImpl: typeof fetch = fetch): typeof fetch {
  return async (input, init) => {
    let url = new URL(input instanceof Request ? input.url : String(input));
    for (let hops = 0; ; hops++) {
      const response = await fetchImpl(url, { ...init, redirect: "manual" });
      const location = response.headers.get("location");
      if (response.status < 300 || response.status >= 400 || !location) return response;

      const next = new URL(location, url);
      const keepsRequest = response.status === 307 || response.status === 308;
      if (next.origin !== url.origin || !keepsRequest || hops >= MAX_REDIRECTS) {
        throw AiError.config(REDIRECT_REFUSED);
      }
      url = next;
    }
  };
}
