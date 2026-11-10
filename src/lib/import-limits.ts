/**
 * The largest export an import takes: the proxy's body limit
 * (proxyClientMaxBodySize, 10 MB by default), beyond which bodies are cut
 * off rather than refused.
 */
export const IMPORT_MAX_BYTES = 10 * 1024 * 1024;
export const IMPORT_TOO_BIG = "文件超过 10 MB，超出了这台服务器的接收上限。请参阅 wiki 中的“故障排查”。";
