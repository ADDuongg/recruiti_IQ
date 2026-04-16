import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { EnvService } from '../../config/env/env.service';
import type { CloudinaryUploadResult } from './cloudinary.service';

/**
 * Lưu file raw trên disk khi không cấu hình Cloudinary (local dev).
 */
@Injectable()
export class LocalUploadService {
  constructor(private readonly env: EnvService) {}

  async saveRawResume(args: {
    buffer: Buffer;
    originalFileName: string;
  }): Promise<CloudinaryUploadResult> {
    const relRoot =
      this.env.uploadDir.replace(/^\.\//, '').replace(/\/+$/, '') || 'uploads';
    const dir = join(process.cwd(), relRoot, 'resumes');
    await mkdir(dir, { recursive: true });

    const safe = this.safeBaseName(args.originalFileName);
    const storedName = `${randomUUID()}-${safe}`;
    const fullPath = join(dir, storedName);
    await writeFile(fullPath, args.buffer);

    const relPath = `${relRoot}/resumes/${storedName}`.replace(/\\/g, '/');
    const ext = safe.includes('.') ? (safe.split('.').pop() ?? 'bin') : 'bin';

    return {
      publicId: `local/${storedName}`,
      url: `local-file://${relPath}`,
      bytes: args.buffer.length,
      format: ext.toLowerCase(),
      resourceType: 'raw',
    };
  }

  private safeBaseName(originalFileName: string): string {
    const base = originalFileName.trim().split(/[/\\]/).pop() ?? 'file.bin';
    return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 200);
  }
}
