import { Injectable } from '@nestjs/common';
import { AiProviderService } from './ai-provider.service';

export type JdRecommendation =
  | 'strong_match'
  | 'good_match'
  | 'weak_match'
  | 'not_match';

export type JdMatchOutcome = {
  matchPercent: number;
  matchedSkills: string[];
  missingSkills: string[];
  recommendation: JdRecommendation;
  parseFailed?: true;
};

@Injectable()
export class AiJdMatchingService {
  constructor(private readonly aiProvider: AiProviderService) {}

  async matchWithJD(
    resumeText: string,
    jobDescription: string,
  ): Promise<JdMatchOutcome> {
    const prompt = this.buildPrompt(resumeText, jobDescription);
    const raw = await this.aiProvider.complete(prompt);
    try {
      const parsed = this.parseJson(raw);
      return this.normalize(parsed);
    } catch {
      return this.parseFailureOutcome();
    }
  }

  private buildPrompt(resumeText: string, jobDescription: string): string {
    return `Compare this CV against the job description. Return ONLY valid JSON:
{
  "matchPercent": <0-100>,
  "matchedSkills": [],
  "missingSkills": [],
  "recommendation": "strong_match | good_match | weak_match | not_match"
}

Job Description:
${jobDescription}

CV:
${resumeText}`;
  }

  private parseJson(text: string): unknown {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < 0 || end <= start) throw new Error('invalid_json');
    const jsonText = text.slice(start, end + 1);
    return JSON.parse(jsonText) as unknown;
  }

  private normalize(o: unknown): JdMatchOutcome {
    if (!o || typeof o !== 'object') return this.parseFailureOutcome();
    const obj = o as Record<string, unknown>;

    const matchPercentRaw = obj.matchPercent;
    const matchPercentNum =
      typeof matchPercentRaw === 'number'
        ? matchPercentRaw
        : typeof matchPercentRaw === 'string'
          ? Number(matchPercentRaw)
          : NaN;
    const matchPercent = Number.isFinite(matchPercentNum)
      ? Math.max(0, Math.min(100, Math.round(matchPercentNum)))
      : 0;

    const toStringArray = (v: unknown): string[] => {
      if (!Array.isArray(v)) return [];
      return v
        .filter((x) => typeof x === 'string')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .slice(0, 100);
    };

    const recRaw =
      typeof obj.recommendation === 'string' ? obj.recommendation : '';
    const rec = recRaw.trim() as JdRecommendation;
    const recommendation: JdRecommendation =
      rec === 'strong_match' ||
      rec === 'good_match' ||
      rec === 'weak_match' ||
      rec === 'not_match'
        ? rec
        : 'not_match';

    return {
      matchPercent,
      matchedSkills: toStringArray(obj.matchedSkills),
      missingSkills: toStringArray(obj.missingSkills),
      recommendation,
    };
  }

  private parseFailureOutcome(): JdMatchOutcome {
    return {
      matchPercent: 0,
      matchedSkills: [],
      missingSkills: [],
      recommendation: 'not_match',
      parseFailed: true,
    };
  }
}
