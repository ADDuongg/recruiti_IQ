export type AppConfiguration = {
  port: number;
  database: { url: string };
  jwt: {
    secret: string;
    expiresIn: string;
    refreshSecret: string;
    refreshExpiresIn: string;
  };
  ai: {
    provider: 'openai' | 'ollama';
    openai: { apiKey?: string; model: string };
    ollama: { baseUrl?: string; model: string };
  };
  upload: { maxSizeMb: number; dir: string };
};
