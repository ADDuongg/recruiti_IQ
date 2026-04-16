import { HttpStatus, Injectable } from '@nestjs/common';
import OpenAI from 'openai';
import { AppError } from '../../common/errors/app-error';
import ERROR_KEYS from '../../common/errors/error-keys';
import { EnvService } from '../../config/env/env.service';
import { resolveOllamaGenerateUrl } from './ollama-url.util';

type OllamaGenerateResponse = {
  response?: string;
  error?: string;
};

@Injectable()
export class AiProviderService {
  constructor(private readonly env: EnvService) {}

  get providerLabel(): 'openai' | 'ollama' {
    return this.env.aiProvider;
  }

  get modelLabel(): string {
    return this.env.aiProvider === 'openai'
      ? this.env.openaiModel
      : this.env.ollamaModel;
  }

  async complete(prompt: string): Promise<string> {
    const provider = this.env.aiProvider;
    if (provider === 'openai') return this.callOpenAI(prompt);
    return this.callOllama(prompt);
  }

  private async callOpenAI(prompt: string): Promise<string> {
    const apiKey = this.env.openaiApiKey;
    if (!apiKey) {
      throw new AppError({
        key: ERROR_KEYS.required,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        publicMessage:
          'Thiếu OPENAI_API_KEY trong cấu hình (AI_PROVIDER=openai).',
      });
    }

    try {
      const client = new OpenAI({ apiKey });
      const res = await client.chat.completions.create({
        model: this.env.openaiModel,
        messages: [{ role: 'user', content: prompt }],
      });

      const text = res.choices[0]?.message?.content?.trim();
      if (!text) {
        throw new AppError({
          key: ERROR_KEYS.internal_error,
          statusCode: HttpStatus.BAD_GATEWAY,
          publicMessage: 'OpenAI trả về nội dung rỗng.',
        });
      }
      return text;
    } catch (err) {
      if (err instanceof AppError) throw err;
      const msg = err instanceof Error ? err.message : 'OpenAI request failed';
      throw new AppError({
        key: ERROR_KEYS.internal_error,
        statusCode: HttpStatus.BAD_GATEWAY,
        publicMessage: `OpenAI: ${msg}`,
      });
    }
  }

  private async callOllama(prompt: string): Promise<string> {
    if (!this.env.ollamaBaseUrl) {
      throw new AppError({
        key: ERROR_KEYS.required,
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        publicMessage:
          'Thiếu OLLAMA_BASE_URL (AI_PROVIDER=ollama). Ví dụ: http://127.0.0.1:11434',
      });
    }

    const url = resolveOllamaGenerateUrl(this.env.ollamaBaseUrl);
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.env.ollamaModel,
          prompt,
          stream: false,
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'fetch failed';
      throw new AppError({
        key: ERROR_KEYS.internal_error,
        statusCode: HttpStatus.BAD_GATEWAY,
        publicMessage: `Ollama không kết nối được (${url}): ${msg}`,
      });
    }

    const raw = await res.text();

    if (!res.ok) {
      const hint404 =
        res.status === 404
          ? ' Kiểm tra OLLAMA_BASE_URL: phải là gốc Ollama (mặc định http://127.0.0.1:11434), không dùng cổng API Nest hay FE; chạy `ollama serve` và đừng thêm `/api/generate` nếu đã có `/api` ở cuối base.'
          : '';
      throw new AppError({
        key: ERROR_KEYS.internal_error,
        statusCode: HttpStatus.BAD_GATEWAY,
        publicMessage: `Ollama HTTP ${res.status} tại ${url}: ${raw.slice(0, 400)}.${hint404}`,
      });
    }

    let json: OllamaGenerateResponse;
    try {
      json = JSON.parse(raw) as OllamaGenerateResponse;
    } catch {
      throw new AppError({
        key: ERROR_KEYS.internal_error,
        statusCode: HttpStatus.BAD_GATEWAY,
        publicMessage: `Ollama trả về không phải JSON. Đoạn đầu: ${raw.slice(0, 400)}`,
      });
    }

    if (typeof json.error === 'string' && json.error.trim()) {
      throw new AppError({
        key: ERROR_KEYS.internal_error,
        statusCode: HttpStatus.BAD_GATEWAY,
        publicMessage: `Ollama: ${json.error.trim()}`,
      });
    }

    const text = json.response?.trim();
    if (!text) {
      throw new AppError({
        key: ERROR_KEYS.internal_error,
        statusCode: HttpStatus.BAD_GATEWAY,
        publicMessage:
          'Ollama trả về nội dung rỗng. Kiểm tra model đã tải (ollama pull <OLLAMA_MODEL>) và biến OLLAMA_MODEL khớp tên model.',
      });
    }
    return text;
  }
}
