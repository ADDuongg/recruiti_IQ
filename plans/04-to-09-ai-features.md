# Plan 04 — AI Scoring

**Mô tả**: AI tự động chấm điểm CV (0–100) dựa trên yêu cầu của Job Description.

**Depends on**: Plan 03

---

## Step 1 — AI Provider Service (BE)

**Mô tả**: Tạo abstraction layer cho AI provider (OpenAI hoặc Ollama), switch qua env.

**Input**: `OPENAI_API_KEY`, `AI_PROVIDER` env var

**Cài thêm**: `openai`

**Các bước**:

- Tạo `src/modules/ai/ai-provider.service.ts`:

```typescript
@Injectable()
export class AiProviderService {
  async complete(prompt: string): Promise<string> {
    const provider = this.config.get('ai.provider');
    if (provider === 'openai') return this.callOpenAI(prompt);
    return this.callOllama(prompt);
  }

  private async callOpenAI(prompt: string): Promise<string> {
    const client = new OpenAI({ apiKey: this.config.get('ai.openai.apiKey') });
    const res = await client.chat.completions.create({
      model: this.config.get('ai.openai.model'),
      messages: [{ role: 'user', content: prompt }],
    });
    return res.choices[0].message.content;
  }

  private async callOllama(prompt: string): Promise<string> {
    const res = await axios.post(
      `${this.config.get('ai.ollama.baseUrl')}/api/generate`,
      {
        model: this.config.get('ai.ollama.model'),
        prompt,
        stream: false,
      },
    );
    return res.data.response;
  }
}
```

**Output**: `ai-provider.service.ts`

---

## Step 2 — AI Score Service (BE)

**Mô tả**: Tạo prompt chấm điểm CV vs JD, parse kết quả về số.

**Input**: `AiProviderService`, `rawText` của resume, `description` của job

**Các bước**:

- Tạo `src/modules/ai/ai-scoring.service.ts` với method `scoreResume(resumeText, jobDescription)`:

```
Prompt template:
You are an expert HR recruiter. Score this CV against the job requirements.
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
{jobDescription}

CV:
{resumeText}
```

- Parse JSON response, validate `score` trong range 0–100
- Fallback: nếu parse lỗi, trả `{ score: 0, error: 'parse_failed' }`

**Output**: `ai-scoring.service.ts`

---

## Step 3 — AIReport Schema & Lưu kết quả (BE)

**Mô tả**: Lưu kết quả AI scoring vào collection `ai_reports`.

**Input**: Kết quả từ Step 2

**Các bước**:

- Tạo `src/modules/ai/schemas/ai-report.schema.ts`:

```typescript
@Schema({ timestamps: true })
export class AiReport {
  @Prop({ required: true }) resumeId: string;
  @Prop({ required: true }) jobId: string;
  @Prop({ required: true }) candidateId: string;
  @Prop({
    enum: [
      'scoring',
      'summary',
      'interview_questions',
      'jd_matching',
      'missing_skills',
    ],
  })
  reportType: string;
  @Prop({ type: Object }) result: Record<string, unknown>;
  @Prop({ default: 'openai' }) provider: string;
  @Prop() model: string;
  @Prop({ enum: ['pending', 'completed', 'failed'], default: 'pending' })
  status: string;
}
```

**Output**: `ai-report.schema.ts`

---

## Step 4 — Score Endpoint (BE)

**Mô tả**: Expose endpoint để trigger AI scoring cho 1 resume.

**Input**: Step 2, 3 xong

**Các bước**:

- Tạo `POST /ai/score` trong `src/modules/ai/ai.controller.ts`:
  - Body: `{ resumeId, jobId }`
  - Lấy `rawText` từ resume, `description` từ job
  - Gọi `AiScoringService.scoreResume()`
  - Lưu vào `ai_reports`
  - Cập nhật `score` vào collection `candidates`
  - Response: `{ score, breakdown, summary }`

**Output**: `POST /ai/score` endpoint

---

## Step 5 — Hiển thị Score trên FE

**Mô tả**: Nút "Chấm điểm AI" và hiển thị kết quả score dạng badge + breakdown.

**Input**: API `POST /ai/score`

**Các bước**:

- Tạo `src/features/candidates/components/AiScoreButton.tsx`:
  - Nút "Chấm điểm AI" với loading state
  - Sau khi có kết quả: hiển thị score dạng vòng tròn hoặc badge màu
  - Màu theo ngưỡng: >= 80 xanh, 60–79 vàng, < 60 đỏ
  - Hiển thị breakdown 5 tiêu chí dạng progress bar

**Output**: `AiScoreButton.tsx`

---

## Checklist hoàn thành Plan 04

- [ ] `AiProviderService` switch được giữa OpenAI và Ollama qua env
- [ ] `POST /ai/score` trả về `{ score, breakdown, summary }`
- [ ] Kết quả lưu vào `ai_reports` collection
- [ ] Score được cập nhật vào candidate record
- [ ] FE hiển thị score badge với màu đúng ngưỡng
- [ ] FE hiển thị breakdown 5 tiêu chí

---

---

# Plan 05 — AI Summary

**Mô tả**: AI tạo tóm tắt ngắn về ứng viên bằng Tiếng Việt hoặc Tiếng Anh.

**Depends on**: Plan 03, Plan 04 (AiProviderService)

---

## Step 1 — AI Summary Service (BE)

**Mô tả**: Tạo prompt sinh tóm tắt ứng viên.

**Input**: `AiProviderService`, `rawText`, ngôn ngữ output (`vi` hoặc `en`)

**Các bước**:

- Tạo method `summarizeCandidate(resumeText, language)` trong `src/modules/ai/ai-summary.service.ts`:

```
Prompt (vi):
Bạn là chuyên gia tuyển dụng. Tóm tắt hồ sơ ứng viên sau trong 2-3 câu ngắn gọn bằng Tiếng Việt.
Tập trung vào: số năm kinh nghiệm, kỹ năng nổi bật, dự án tiêu biểu.
CV: {resumeText}

Prompt (en):
You are an expert recruiter. Summarize this candidate's profile in 2-3 concise sentences in English.
Focus on: years of experience, key skills, notable projects.
CV: {resumeText}
```

- Trả về string text thuần (không cần JSON)

**Output**: `ai-summary.service.ts`

**Note**: SQL thủ công cho prod: `database/migrations/20260415120000_add_resume_ai_summary.sql`.

---

## Step 2 — Summary Endpoint (BE)

**Mô tả**: Expose endpoint tạo tóm tắt.

**Input**: Step 1 xong

**Các bước**:

- Thêm `POST /ai/summary` vào `ai.controller.ts`:
  - Body: `{ resumeId, language: 'vi' | 'en' }`
  - Gọi `AiSummaryService.summarizeCandidate()`
  - Lưu vào `ai_reports` với `reportType: 'summary'`
  - Cập nhật `aiSummary` + `aiSummaryLanguage` trên bản ghi `resumes` (BE chưa có bảng `candidates`; khi có Plan 10/11 có thể đồng bộ lên candidate).
  - Response: `{ summary: string, language: string, resumeId, aiReportId }`

**Output**: `POST /ai/summary` endpoint

---

## Step 3 — Hiển thị Summary trên FE

**Mô tả**: Hiển thị tóm tắt AI trong Candidate Detail Page với lựa chọn ngôn ngữ.

**Input**: API `POST /ai/summary`

**Các bước**:

- Tạo `src/features/candidates/components/AiSummaryCard.tsx`:
  - Toggle chọn ngôn ngữ: 🇻🇳 Tiếng Việt / 🇺🇸 English
  - Nút "Tạo tóm tắt" với loading state
  - Hiển thị text summary trong card sau khi có kết quả
  - Nút "Tạo lại" để regenerate

**Output**: `AiSummaryCard.tsx`

---

## Checklist hoàn thành Plan 05

- [x] `POST /ai/summary` với `language: 'vi'` trả về tóm tắt Tiếng Việt
- [x] `POST /ai/summary` với `language: 'en'` trả về tóm tắt Tiếng Anh
- [x] Kết quả lưu vào `ai_reports`
- [x] Đồng bộ tóm tắt mới nhất lên `resumes` (`aiSummary`, `aiSummaryLanguage`)
- [x] FE toggle ngôn ngữ trước khi generate (`AiSummaryCard.tsx` — repo FE)
- [x] FE hiển thị summary đúng ngôn ngữ đã chọn

---

---

# Plan 06 — JD Matching

**Mô tả**: HR paste Job Description, hệ thống so khớp tất cả CV với JD và trả về match % + danh sách ứng viên phù hợp.

**Depends on**: Plan 04, Plan 05

---

## Step 1 — JD Matching Service (BE)

**Mô tả**: Tạo prompt so khớp CV với JD.

**Input**: `AiProviderService`, `rawText` của resume, `jobDescription` string

**Các bước**:

- Tạo `src/modules/ai/ai-jd-matching.service.ts` với method `matchWithJD(resumeText, jobDescription)`:

```
Prompt:
Compare this CV against the job description. Return ONLY valid JSON:
{
  "matchPercent": <0-100>,
  "matchedSkills": [],
  "missingSkills": [],
  "recommendation": "strong_match | good_match | weak_match | not_match"
}

Job Description:
{jobDescription}

CV:
{resumeText}
```

**Output**: `ai-jd-matching.service.ts`

---

## Step 2 — JD Matching Endpoint (BE)

**Mô tả**: Endpoint nhận JD text + jobId, chạy matching cho tất cả resume thuộc job đó.

**Input**: Step 1, Resume collection

**Các bước**:

- Thêm `POST /ai/jd-match` vào `ai.controller.ts`:
  - Body: `{ jobId, jobDescription }`
  - Lấy tất cả resume thuộc jobId
  - Với mỗi resume: gọi `matchWithJD()` (có thể chạy song song với `Promise.all`)
  - Lưu từng kết quả vào `ai_reports`
  - Response: array kết quả sắp xếp theo `matchPercent` giảm dần

**Output**: `POST /ai/jd-match` endpoint

---

## Step 3 — JD Matching UI (FE)

**Mô tả**: Form paste JD và hiển thị kết quả matching.

**Input**: API `POST /ai/jd-match`

**Các bước**:

- Tạo `src/features/ai/components/JdMatchingPanel.tsx`:
  - Textarea paste JD (min 3 dòng)
  - Nút "So khớp tất cả CV" với loading
  - Sau khi xong: hiển thị bảng kết quả sorted theo match %
  - Mỗi row: tên ứng viên, match %, matched skills (tag xanh), missing skills (tag đỏ), recommendation badge

**Output**: `JdMatchingPanel.tsx`

---

## Checklist hoàn thành Plan 06

- [x] `POST /ai/jd-match` chạy matching cho tất cả resume của job
- [x] Kết quả sắp xếp theo `matchPercent` giảm dần
- [x] `matchedSkills` và `missingSkills` được liệt kê rõ
- [ ] FE textarea nhận JD, nút trigger matching
- [ ] FE hiển thị bảng kết quả với badge recommendation

---

---

# Plan 07 — Interview Questions Generator

**Mô tả**: AI sinh câu hỏi phỏng vấn phù hợp với CV và vị trí ứng tuyển.

**Depends on**: Plan 03, Plan 04 (AiProviderService)

---

## Step 1 — Interview Questions Service (BE)

**Input**: `AiProviderService`, `parsedData` của resume, `jobDescription`

**Các bước**:

- Tạo method `generateQuestions(resumeText, jobDescription, language)` trong `src/modules/ai/ai-interview.service.ts`:

```
Prompt:
Based on this CV and job requirements, generate 5-8 tailored interview questions.
Return ONLY valid JSON:
{
  "questions": [
    { "question": "", "category": "technical|behavioral|situational", "difficulty": "easy|medium|hard" }
  ]
}
Language for questions: {language}

Job: {jobDescription}
CV: {resumeText}
```

**Output**: `ai-interview.service.ts`

---

## Step 2 — Interview Questions Endpoint (BE)

**Các bước**:

- Thêm `POST /ai/interview-questions` vào `ai.controller.ts`:
  - Body: `{ resumeId, jobId, language: 'vi' | 'en' }`
  - Lưu vào `ai_reports` với `reportType: 'interview_questions'`
  - Response: `{ questions: [...] }`

**Output**: `POST /ai/interview-questions` endpoint

---

## Step 3 — Interview Questions UI (FE)

**Các bước**:

- Tạo `src/features/candidates/components/InterviewQuestionsCard.tsx`:
  - Toggle ngôn ngữ câu hỏi: VI / EN
  - Nút "Sinh câu hỏi" với loading
  - Sau khi xong: hiển thị danh sách câu hỏi nhóm theo category (Technical / Behavioral / Situational)
  - Badge difficulty cho mỗi câu
  - Nút copy câu hỏi ra clipboard

**Output**: `InterviewQuestionsCard.tsx`

---

## Checklist hoàn thành Plan 07

- [x] `POST /ai/interview-questions` trả về 5–8 câu hỏi có category + difficulty
- [x] Câu hỏi sinh được bằng cả VI và EN
- [ ] FE nhóm câu hỏi theo category
- [ ] FE có nút copy từng câu hỏi

---

---

# Plan 08 — Missing Skills Detection

**Mô tả**: So sánh kỹ năng trong CV với yêu cầu JD, liệt kê các kỹ năng còn thiếu.

**Depends on**: Plan 03, Plan 04 (AiProviderService)

---

## Step 1 — Missing Skills Service (BE)

**Input**: `parsedData.skills` từ resume, required skills từ job

**Các bước**:

- Tạo method `detectMissingSkills(resumeSkills, jobRequirements)` trong `src/modules/ai/ai-missing-skills.service.ts`:

```
Prompt:
Candidate skills: {skills}
Job requirements: {jobRequirements}

List skills the candidate is missing. Return ONLY valid JSON:
{
  "missingSkills": [
    { "skill": "", "importance": "required|preferred", "suggestion": "" }
  ],
  "presentSkills": [],
  "skillCoveragePercent": <0-100>
}
```

**Output**: `ai-missing-skills.service.ts`

---

## Step 2 — Missing Skills Endpoint (BE)

**Các bước**:

- Thêm `POST /ai/missing-skills` vào `ai.controller.ts`:
  - Body: `{ resumeId, jobId }`
  - Response: `{ missingSkills, presentSkills, skillCoveragePercent }`

**Output**: `POST /ai/missing-skills` endpoint

---

## Step 3 — Missing Skills UI (FE)

**Các bước**:

- Tạo `src/features/candidates/components/MissingSkillsCard.tsx`:
  - Hiển thị `skillCoveragePercent` dạng progress bar
  - Danh sách kỹ năng thiếu: tag đỏ kèm importance badge
  - Danh sách kỹ năng có: tag xanh
  - Suggestion text nhỏ bên dưới mỗi missing skill

**Output**: `MissingSkillsCard.tsx`

---

## Checklist hoàn thành Plan 08

- [x] `POST /ai/missing-skills` trả đúng danh sách kỹ năng thiếu
- [x] `importance` phân biệt `required` vs `preferred`
- [ ] FE hiển thị coverage % và danh sách có màu

---

---

# Plan 09 — Bulk Screening

**Mô tả**: Upload 50–500 CV cùng lúc, hệ thống tự động parse và chấm điểm tất cả, trả về bảng xếp hạng.

**Depends on**: Plan 03, Plan 04

---

## Step 1 — Bulk Upload Endpoint (BE)

**Input**: Multer array upload, `jobId`

**Các bước**:

- Thêm `POST /resumes/bulk-upload` vào `resumes.controller.ts`:
  - Nhận tối đa 500 file cùng lúc (`multer.array('files', 500)`)
  - Với mỗi file: parse text + structured data (tuần tự hoặc batch để tránh timeout)
  - Lưu tất cả vào `resumes` collection
  - Response: `{ total, successCount, failedCount, resumeIds: [] }`

**Output**: `POST /resumes/bulk-upload` endpoint

---

## Step 2 — Bulk Score Endpoint (BE)

**Input**: Danh sách `resumeIds`, `jobId`

**Các bước**:

- Thêm `POST /ai/bulk-score` vào `ai.controller.ts`:
  - Body: `{ jobId }` — tự lấy tất cả resume chưa được score của job
  - Chạy scoring theo batch (10 CV/batch) để tránh rate limit AI
  - Cập nhật score vào từng candidate
  - Response: array candidates sorted theo score

**Output**: `POST /ai/bulk-score` endpoint

---

## Step 3 — Bulk Screening UI (FE)

**Các bước**:

- Tạo `src/features/candidates/components/BulkUploader.tsx`:
  - Drag & drop zone nhận nhiều file
  - Hiển thị danh sách file đã chọn + tổng số
  - Progress bar khi upload
  - Sau upload: tự động trigger bulk score
  - Hiển thị bảng kết quả xếp hạng real-time (refresh mỗi 3s hoặc dùng polling)

**Output**: `BulkUploader.tsx`

---

## Checklist hoàn thành Plan 09

- [x] Upload 10+ file cùng lúc thành công
- [x] Tất cả file được parse và lưu DB
- [x] Bulk score chạy theo batch, không timeout
- [x] FE hiển thị progress khi upload + score (WebSocket `bulk:*` + GET trạng thái)
- [x] Kết quả cuối là bảng xếp hạng sorted theo score (FE bảng ranking)
