import { Injectable } from '@nestjs/common';
import type { StringValue } from 'ms';
import envSchema from './env.schema';
import type { Env } from './env.type';

@Injectable()
export class EnvService {
  private readonly env: Env;

  constructor() {
    this.env = envSchema.parse(process.env);
  }

  get port(): number {
    return this.env.PORT;
  }

  get nodeEnv(): Env['NODE_ENV'] {
    return this.env.NODE_ENV;
  }

  get databaseUrl(): string {
    return this.env.DATABASE_URL;
  }

  get jwtSecret(): string {
    return this.env.JWT_SECRET;
  }

  get jwtExpiresIn(): StringValue {
    return this.env.JWT_EXPIRES_IN as StringValue;
  }

  get jwtRefreshSecret(): string {
    return this.env.JWT_REFRESH_SECRET;
  }

  get jwtRefreshExpiresIn(): StringValue {
    return this.env.JWT_REFRESH_EXPIRES_IN as StringValue;
  }

  get openaiApiKey(): string | undefined {
    return this.env.OPENAI_API_KEY;
  }

  get openaiModel(): string {
    return this.env.OPENAI_MODEL;
  }

  get ollamaBaseUrl(): string | undefined {
    return this.env.OLLAMA_BASE_URL;
  }

  get ollamaModel(): string {
    return this.env.OLLAMA_MODEL;
  }

  get aiProvider(): Env['AI_PROVIDER'] {
    return this.env.AI_PROVIDER;
  }

  get redisUrl(): string {
    return this.env.REDIS_URL;
  }

  get bulkUploadConcurrency(): number {
    return this.env.BULK_UPLOAD_CONCURRENCY;
  }

  get bulkScoreBatchSize(): number {
    return this.env.BULK_SCORE_BATCH_SIZE;
  }

  get maxFileSizeMb(): number {
    return this.env.MAX_FILE_SIZE_MB;
  }

  get uploadDir(): string {
    return this.env.UPLOAD_DIR;
  }

  get cloudinaryCloudName(): string | undefined {
    return this.env.CLOUDINARY_CLOUD_NAME;
  }

  get cloudinaryApiKey(): string | undefined {
    return this.env.CLOUDINARY_API_KEY;
  }

  get cloudinaryApiSecret(): string | undefined {
    return this.env.CLOUDINARY_API_SECRET;
  }

  get cloudinaryFolder(): string | undefined {
    return this.env.CLOUDINARY_FOLDER;
  }

  /** Đủ 3 biến mới upload lên Cloudinary; nếu không thì BE dùng lưu file local (dev). */
  get isCloudinaryConfigured(): boolean {
    return Boolean(
      this.cloudinaryCloudName &&
      this.cloudinaryApiKey &&
      this.cloudinaryApiSecret,
    );
  }
}
