import { Injectable } from '@nestjs/common';
import { AiProviderService } from './ai-provider.service';

export type MissingSkillItem = {
  skill: string;
  importance: 'required' | 'preferred';
  suggestion: string;
};

export type MissingSkillsOutcome = {
  missingSkills: MissingSkillItem[];
  presentSkills: string[];
  skillCoveragePercent: number;
  parseFailed?: true;
};

@Injectable()
export class AiMissingSkillsService {
  constructor(private readonly aiProvider: AiProviderService) {}

  async detectMissingSkills(
    resumeSkills: string[],
    jobRequirements: string,
  ): Promise<MissingSkillsOutcome> {
    const prompt = this.buildPrompt(resumeSkills, jobRequirements);
    const raw = await this.aiProvider.complete(prompt);
    try {
      const parsed = this.parseJson(raw);
      return this.normalize(parsed);
    } catch {
      return this.parseFailureOutcome();
    }
  }

  private buildPrompt(skills: string[], jobRequirements: string): string {
    const skillsText = skills
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');
    return `Candidate skills: ${skillsText}
Job requirements: ${jobRequirements}

List skills the candidate is missing. Return ONLY valid JSON:
{
  "missingSkills": [
    { "skill": "", "importance": "required|preferred", "suggestion": "" }
  ],
  "presentSkills": [],
  "skillCoveragePercent": <0-100>
}`;
  }

  private parseJson(text: string): unknown {
    const trimmed = text.trim();
    const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence?.[1]) return JSON.parse(fence[1].trim()) as unknown;
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start < 0 || end < 0 || end <= start) throw new Error('invalid_json');
    return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
  }

  private normalize(o: unknown): MissingSkillsOutcome {
    if (!o || typeof o !== 'object') return this.parseFailureOutcome();
    const obj = o as Record<string, unknown>;

    const presentSkills: string[] = Array.isArray(obj.presentSkills)
      ? obj.presentSkills
          .filter((x) => typeof x === 'string')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 200)
      : [];

    const missingSkills: MissingSkillItem[] = Array.isArray(obj.missingSkills)
      ? obj.missingSkills
          .map((x) => {
            if (!x || typeof x !== 'object') return null;
            const it = x as Record<string, unknown>;
            const skill = typeof it.skill === 'string' ? it.skill.trim() : '';
            if (!skill) return null;
            const impRaw =
              typeof it.importance === 'string' ? it.importance.trim() : '';
            const importance: 'required' | 'preferred' =
              impRaw === 'required' || impRaw === 'preferred'
                ? impRaw
                : 'preferred';
            const suggestion =
              typeof it.suggestion === 'string' ? it.suggestion.trim() : '';
            return { skill, importance, suggestion } satisfies MissingSkillItem;
          })
          .filter((x): x is MissingSkillItem => Boolean(x))
          .slice(0, 100)
      : [];

    const pctRaw = obj.skillCoveragePercent;
    const pctNum =
      typeof pctRaw === 'number'
        ? pctRaw
        : typeof pctRaw === 'string'
          ? Number(pctRaw)
          : NaN;
    const skillCoveragePercent = Number.isFinite(pctNum)
      ? Math.max(0, Math.min(100, Math.round(pctNum)))
      : 0;

    return { missingSkills, presentSkills, skillCoveragePercent };
  }

  private parseFailureOutcome(): MissingSkillsOutcome {
    return {
      missingSkills: [],
      presentSkills: [],
      skillCoveragePercent: 0,
      parseFailed: true,
    };
  }
}
