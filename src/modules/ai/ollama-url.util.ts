/**
 * Từ gốc Ollama (vd `http://127.0.0.1:11434` hoặc `http://host:11434/api`) → URL POST generate.
 * Không truyền sẵn path `/api/generate` trong env (trừ khi đã là full path).
 */
export function resolveOllamaGenerateUrl(baseUrl: string): string {
  const u = baseUrl.trim().replace(/\/+$/, '');
  if (/\/api\/generate$/i.test(u)) {
    return u;
  }
  if (/\/api$/i.test(u)) {
    return `${u}/generate`;
  }
  return `${u}/api/generate`;
}
