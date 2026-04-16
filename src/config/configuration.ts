import envSchema from './env/env.schema';
import type { AppConfiguration } from './app-configuration.type';

export default (): AppConfiguration => {
  const env = envSchema.parse(process.env);

  return {
    port: env.PORT,
    database: { url: env.DATABASE_URL },
    jwt: {
      secret: env.JWT_SECRET,
      expiresIn: env.JWT_EXPIRES_IN,
      refreshSecret: env.JWT_REFRESH_SECRET,
      refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
    },
    ai: {
      provider: env.AI_PROVIDER,
      openai: { apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL },
      ollama: { baseUrl: env.OLLAMA_BASE_URL, model: env.OLLAMA_MODEL },
    },
    upload: { maxSizeMb: env.MAX_FILE_SIZE_MB, dir: env.UPLOAD_DIR },
  };
};
