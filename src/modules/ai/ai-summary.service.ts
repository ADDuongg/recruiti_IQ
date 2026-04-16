import { Injectable } from '@nestjs/common';
import { AiProviderService } from './ai-provider.service';

const MAX_CV_CHARS = 60_000;

@Injectable()
export class AiSummaryService {
  constructor(private readonly aiProvider: AiProviderService) {}

  async summarizeCandidate(
    resumeText: string,
    language: 'vi' | 'en',
  ): Promise<string> {
    const trimmed = resumeText.trim();
    const body =
      trimmed.length > MAX_CV_CHARS
        ? `${trimmed.slice(0, MAX_CV_CHARS)}\n\n[...truncated]`
        : trimmed;

    const prompt =
      language === 'vi'
        ? `Bạn là chuyên gia tuyển dụng. Tóm tắt hồ sơ ứng viên sau trong 2-3 câu ngắn gọn bằng Tiếng Việt.
Tập trung vào: số năm kinh nghiệm, kỹ năng nổi bật, dự án tiêu biểu.
CV:
${body}`
        : `You are an expert recruiter. Summarize this candidate's profile in 2-3 concise sentences in English.
Focus on: years of experience, key skills, notable projects.
CV:
${body}`;

    const text = (await this.aiProvider.complete(prompt)).trim();
    return text.length > 0 ? text : '—';
  }
}
