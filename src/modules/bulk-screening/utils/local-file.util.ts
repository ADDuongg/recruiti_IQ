import { normalize, resolve } from 'node:path';

export function localFileUrlToPath(
  fileUrl: string,
  uploadDir: string,
): string | null {
  if (!fileUrl.startsWith('local-file://')) return null;
  const relRaw = fileUrl.slice('local-file://'.length).replace(/^\/+/, '');
  const rel = normalize(relRaw).replace(/^(\.\.(\/|\\|$))+/, '');
  const full = resolve(process.cwd(), rel);

  const uploadRelRoot =
    uploadDir.replace(/^\.\//, '').replace(/\/+$/, '') || 'uploads';
  const uploadRoot = resolve(process.cwd(), uploadRelRoot);
  if (!full.startsWith(uploadRoot + (uploadRoot.endsWith('/') ? '' : '/'))) {
    // Ensure worker only reads within UPLOAD_DIR
    return null;
  }
  return full;
}
