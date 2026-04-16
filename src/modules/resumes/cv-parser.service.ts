import { Injectable } from '@nestjs/common';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import { AiProviderService } from '../ai/ai-provider.service';

@Injectable()
export class CvParserService {
  constructor(private readonly aiProviderService: AiProviderService) {}

  async extractText(args: {
    buffer: Buffer;
    fileType: string;
  }): Promise<string> {
    if (args.fileType === 'txt') return args.buffer.toString('utf-8');
    if (args.fileType === 'pdf') {
      const parser = new PDFParse({ data: args.buffer });
      try {
        const result = await parser.getText();
        return (result.text ?? '').trim();
      } finally {
        await parser.destroy().catch(() => undefined);
      }
    }
    if (args.fileType === 'docx') {
      const result = await mammoth.extractRawText({ buffer: args.buffer });
      return result.value;
    }
    throw new Error('unsupported_file_type');
  }

  async parseStructuredData(rawText: string): Promise<Record<string, unknown>> {
    const prompt = `Extract structured information from this CV text and return ONLY valid JSON:
{
  "name": "",
  "email": "",
  "phone": "",
  "skills": [],
  "experience": [{ "company": "", "role": "", "duration": "" }],
  "education": [{ "school": "", "degree": "", "year": "" }],
  "languages": [],
  "projects": []
}
CV Text:
${rawText}`;

    try {
      const completion = await this.aiProviderService.complete(prompt);
      const jsonText = this.extractJson(completion);
      const parsedUnknown: unknown = JSON.parse(jsonText);
      if (!parsedUnknown || typeof parsedUnknown !== 'object') return {};
      return parsedUnknown as Record<string, unknown>;
    } catch {
      // Fail-open: fallback to minimal heuristic extraction
      const emailMatch = rawText.match(
        /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
      );
      const phoneMatch = rawText.match(/(\+?\d[\d\s().-]{7,}\d)/);
      return {
        email: emailMatch?.[0],
        phone: phoneMatch?.[0],
        skills: [],
        experience: [],
        education: [],
        languages: [],
        projects: [],
      };
    }
  }

  private extractJson(text: string): string {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end < 0 || end <= start) return text.trim();
    return text.slice(start, end + 1).trim();
  }
}
