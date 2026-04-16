import { Injectable } from '@nestjs/common';
import { AiProviderService } from './ai-provider.service';

export type InterviewQuestionCategory =
  | 'technical'
  | 'behavioral'
  | 'situational';
export type InterviewQuestionDifficulty = 'easy' | 'medium' | 'hard';

export type InterviewQuestion = {
  question: string;
  category: InterviewQuestionCategory;
  difficulty: InterviewQuestionDifficulty;
};

export type InterviewQuestionsOutcome = {
  questions: InterviewQuestion[];
  parseFailed?: true;
};

@Injectable()
export class AiInterviewService {
  constructor(private readonly aiProvider: AiProviderService) {}

  async generateQuestions(
    resumeText: string,
    jobDescription: string,
    language: 'vi' | 'en',
  ): Promise<InterviewQuestionsOutcome> {
    const prompt = this.buildPrompt(resumeText, jobDescription, language);
    const raw = await this.aiProvider.complete(prompt);
    try {
      const parsed = this.parseJson(raw);
      return this.normalize(parsed);
    } catch {
      return { questions: [], parseFailed: true };
    }
  }

  private buildPrompt(
    resumeText: string,
    jobDescription: string,
    language: 'vi' | 'en',
  ): string {
    return `Based on this CV and job requirements, generate 5-8 tailored interview questions.
Return ONLY valid JSON:
{
  "questions": [
    { "question": "", "category": "technical|behavioral|situational", "difficulty": "easy|medium|hard" }
  ]
}
Language for questions: ${language}

Job: ${jobDescription}
CV: ${resumeText}`;
  }

  private parseJson(text: string): unknown {
    const trimmed = text.trim();
    const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence?.[1]) {
      return JSON.parse(fence[1].trim()) as unknown;
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start < 0 || end < 0 || end <= start) throw new Error('invalid_json');
    return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
  }

  private normalize(o: unknown): InterviewQuestionsOutcome {
    const toCategory = (v: unknown): InterviewQuestionCategory => {
      const s = typeof v === 'string' ? v.trim() : '';
      if (s === 'technical' || s === 'behavioral' || s === 'situational')
        return s;
      return 'technical';
    };
    const toDifficulty = (v: unknown): InterviewQuestionDifficulty => {
      const s = typeof v === 'string' ? v.trim() : '';
      if (s === 'easy' || s === 'medium' || s === 'hard') return s;
      return 'medium';
    };

    if (!o || typeof o !== 'object')
      return { questions: [], parseFailed: true };
    const obj = o as Record<string, unknown>;
    const qs = Array.isArray(obj.questions) ? obj.questions : [];

    const questions: InterviewQuestion[] = qs
      .map((q) => {
        if (!q || typeof q !== 'object') return null;
        const qq = q as Record<string, unknown>;
        const question =
          typeof qq.question === 'string' ? qq.question.trim() : '';
        if (!question) return null;
        return {
          question,
          category: toCategory(qq.category),
          difficulty: toDifficulty(qq.difficulty),
        } satisfies InterviewQuestion;
      })
      .filter((x): x is InterviewQuestion => Boolean(x))
      .slice(0, 8);

    if (questions.length < 5) return { questions, parseFailed: true };
    return { questions };
  }
}
