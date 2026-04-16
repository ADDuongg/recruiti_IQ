import { Injectable } from '@nestjs/common';
import { AiProviderService } from './ai-provider.service';

export type ScoreBreakdown = {
  skillMatch: number;
  experience: number;
  projectRelevance: number;
  seniorityLevel: number;
  communication: number;
};

export type AiScoreOutcome = {
  score: number;
  breakdown: ScoreBreakdown;
  summary: string;
  parseFailed?: true;
};

@Injectable()
export class AiScoringService {
  constructor(private readonly aiProvider: AiProviderService) {}

  async scoreResume(
    resumeText: string,
    jobDescription: string,
  ): Promise<AiScoreOutcome> {
    const prompt = this.buildPrompt(resumeText, jobDescription);
    const raw = await this.aiProvider.complete(prompt);

    try {
      const parsed = this.parseScoreJson(raw);
      return this.normalizeOutcome(parsed);
    } catch {
      return this.parseFailureOutcome();
    }
  }

  private buildPrompt(resumeText: string, jobDescription: string): string {
    return `You are an expert HR recruiter. Score this CV against the job requirements.
Return ONLY valid JSON, no explanation:
{
  "score": <0-100>,
  "breakdown": {
    "skillMatch": <0-100>,
    "experience": <0-100>,
    "projectRelevance": <0-100>,
    "seniorityLevel": <0-100>,
    "communication": <0-100>
  },
  "summary": "<1 sentence reason>"
}

Job Requirements:
${jobDescription}

CV:
${resumeText}`;
  }

  private parseScoreJson(text: string): unknown {
    const trimmed = text.trim();
    const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence?.[1]) {
      return JSON.parse(fence[1].trim());
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    return JSON.parse(trimmed);
  }

  private normalizeOutcome(parsed: unknown): AiScoreOutcome {
    if (!parsed || typeof parsed !== 'object') {
      return this.parseFailureOutcome();
    }
    const o = parsed as Record<string, unknown>;
    const score = this.clampScore(o.score);
    const b = o.breakdown;
    const breakdown: ScoreBreakdown =
      b && typeof b === 'object'
        ? {
            skillMatch: this.clampScore(
              (b as Record<string, unknown>).skillMatch,
            ),
            experience: this.clampScore(
              (b as Record<string, unknown>).experience,
            ),
            projectRelevance: this.clampScore(
              (b as Record<string, unknown>).projectRelevance,
            ),
            seniorityLevel: this.clampScore(
              (b as Record<string, unknown>).seniorityLevel,
            ),
            communication: this.clampScore(
              (b as Record<string, unknown>).communication,
            ),
          }
        : {
            skillMatch: 0,
            experience: 0,
            projectRelevance: 0,
            seniorityLevel: 0,
            communication: 0,
          };

    const summary =
      typeof o.summary === 'string' && o.summary.trim().length > 0
        ? o.summary.trim()
        : 'No summary provided.';

    return { score, breakdown, summary };
  }

  private clampScore(value: unknown): number {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return 0;
    return Math.min(100, Math.max(0, Math.round(n)));
  }

  private parseFailureOutcome(): AiScoreOutcome {
    return {
      score: 0,
      breakdown: {
        skillMatch: 0,
        experience: 0,
        projectRelevance: 0,
        seniorityLevel: 0,
        communication: 0,
      },
      summary: 'Unable to parse AI scoring response.',
      parseFailed: true,
    };
  }
}
