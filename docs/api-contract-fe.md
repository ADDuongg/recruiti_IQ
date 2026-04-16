# recruitiIQ API Contract (for FE)

Tài liệu này mô tả các endpoint BE hiện có để FE tích hợp nhanh.

## Base rules

### Auth header

- Với endpoint **Auth required**: gửi header
  - `Authorization: Bearer <accessToken>`

### Error response format

BE trả **`error.message`** (chuỗi mô tả cho người đọc / debug). Production: lỗi không bắt được có thể chỉ hiện thông điệp chung; development: có thể kèm chi tiết lỗi kỹ thuật.

```json
{
  "success": false,
  "error": { "message": "Chưa đăng nhập hoặc phiên hết hạn." }
}
```

Ví dụ nội dung `message` (không cố định, tùy tình huống):

- Thiếu field / cấu hình (JWT, Ollama URL, OpenAI key…)
- DTO / validation không hợp lệ
- Sai credentials / token
- Không đủ quyền
- Xung đột (email đã tồn tại)
- Không tìm thấy tài nguyên
- Lỗi AI upstream (Ollama/OpenAI) — thường có chi tiết trong `message` ở môi trường dev

## Auth

### POST `/auth/register` (Public)

**Body (JSON)**:

```json
{ "name": "Jane Doe", "email": "jane@acme.com", "password": "123456" }
```

**Response 200**:

```json
{
  "accessToken": "<jwt>",
  "refreshToken": "<jwt>",
  "user": {
    "_id": "<userId>",
    "name": "Jane Doe",
    "email": "jane@acme.com",
    "role": "RECRUITER",
    "isActive": true
  }
}
```

**Errors**:

- `conflict`: email đã tồn tại
- `invalid`: DTO không hợp lệ

---

### POST `/auth/login` (Public)

**Body (JSON)**:

```json
{ "email": "jane@acme.com", "password": "123456" }
```

**Response 200**:

```json
{
  "accessToken": "<jwt>",
  "refreshToken": "<jwt>",
  "user": {
    "_id": "<userId>",
    "name": "Jane Doe",
    "email": "jane@acme.com",
    "role": "RECRUITER",
    "isActive": true
  }
}
```

**Errors**:

- `unauthorized`: sai email hoặc password
- `invalid`: DTO không hợp lệ

---

### POST `/auth/refresh` (Public)

**Body (JSON)**:

```json
{ "refreshToken": "<refreshToken>" }
```

**Response 200**:

```json
{ "accessToken": "<newAccessToken>" }
```

**Errors**:

- `unauthorized`: refresh token không hợp lệ/hết hạn
- `invalid`: DTO không hợp lệ

---

### POST `/auth/logout` (Auth required)

**Header**: `Authorization: Bearer <accessToken>`

**Response 200**:

```json
{ "success": true }
```

---

### GET `/auth/me` (Auth required)

**Header**: `Authorization: Bearer <accessToken>`

**Response 200**:

```json
{ "userId": "<userId>", "role": "RECRUITER" }
```

## Resumes (CV Upload & Parse)

### POST `/resumes/upload` (Auth required)

Upload 1 CV, parse, và trả về resume object.

**Header**: `Authorization: Bearer <accessToken>`

**Content-Type**: `multipart/form-data`

**FormData fields**:

- `file`: file `.pdf` | `.docx` | `.txt`
- `jobId`: string
- `candidateId`: string

**Response 200** (ví dụ):

```json
{
  "_id": "<resumeId>",
  "candidateId": "<candidateId>",
  "jobId": "<jobId>",
  "uploadedBy": "<userId>",
  "originalFileName": "cv.pdf",
  "fileUrl": "https://...cloudinary.../raw/upload/...",
  "cloudinaryPublicId": "<publicId>",
  "fileType": "pdf",
  "fileSizeBytes": 123456,
  "parseStatus": "parsed",
  "rawText": "....",
  "parsedData": {
    "name": "Jane Doe",
    "email": "jane@acme.com",
    "skills": ["Node.js", "NestJS"]
  },
  "createdAt": "2026-04-14T00:00:00.000Z",
  "updatedAt": "2026-04-14T00:00:00.000Z"
}
```

**Notes**:

- Nếu parse lỗi: `parseStatus = "failed"` và có `parseError`.
- Giới hạn size: theo env `MAX_FILE_SIZE_MB` (mặc định 10MB).
- File type được detect theo extension.
- **Lưu trữ**: Nếu cấu hình đủ `CLOUDINARY_*` thì upload lên Cloudinary. Nếu không (thường là local dev), BE lưu file vào `UPLOAD_DIR/resumes/` và trả `fileUrl` dạng `local-file://uploads/resumes/...` (chỉ để tham chiếu nội bộ; không phải URL công khai).
- Body phải có **nội dung file thật** — file rỗng trả `invalid`.

**Errors**:

- `required`: thiếu `file`
- `invalid`: sai file type hoặc file size vượt giới hạn hoặc DTO không hợp lệ
- `unauthorized`: thiếu/invalid access token

---

### GET `/resumes?jobId=<jobId>` (Auth required)

List resume theo `jobId` (mới nhất trước).

**Header**: `Authorization: Bearer <accessToken>`

**Query**:

- `jobId` (required)

**Response 200**:

```json
[
  {
    "_id": "<resumeId>",
    "candidateId": "<candidateId>",
    "jobId": "<jobId>",
    "uploadedBy": "<userId>",
    "originalFileName": "cv.pdf",
    "fileUrl": "https://...cloudinary.../raw/upload/...",
    "cloudinaryPublicId": "<publicId>",
    "fileType": "pdf",
    "fileSizeBytes": 123456,
    "parseStatus": "parsed",
    "createdAt": "2026-04-14T00:00:00.000Z",
    "updatedAt": "2026-04-14T00:00:00.000Z"
  }
]
```

**Errors**:

- `invalid` / `required`: thiếu `jobId`
- `unauthorized`: thiếu/invalid access token

**Ghi chú**: Mỗi phần tử trong list có thể có thêm `aiScore`, `scoreBreakdown`, `aiScoreSummary` sau khi gọi `POST /ai/score`; và `aiSummary`, `aiSummaryLanguage` sau khi gọi `POST /ai/summary`.

---

## AI — CV scoring (Plan 04)

### POST `/ai/score` (Auth required)

Chấm điểm CV (0–100) so với Job Description bằng LLM (`AI_PROVIDER`: `openai` hoặc `ollama`).

**Header**: `Authorization: Bearer <accessToken>`

**Content-Type**: `application/json`

**Body**:

```json
{
  "resumeId": "<uuid>",
  "jobId": "<opaque job id — phải trùng resume.jobId>",
  "jobDescription": "Optional. Bắt buộc nếu DB chưa có bản ghi jobs với id = jobId; nếu có jobs thì có thể bỏ qua (BE lấy jobs.description)."
}
```

**Response 200** (hoặc 201 tùy HTTP client):

```json
{
  "score": 78,
  "breakdown": {
    "skillMatch": 80,
    "experience": 75,
    "projectRelevance": 82,
    "seniorityLevel": 70,
    "communication": 78
  },
  "summary": "Strong backend fit with relevant NestJS experience.",
  "parseFailed": false,
  "resumeId": "<uuid>",
  "jobId": "<jobId>",
  "aiReportId": "<uuid>"
}
```

- `parseFailed`: `true` nếu model trả về JSON không đọc được; khi đó `score` thường là `0` và vẫn lưu `ai_reports` với `status: failed`.
- Sau khi chạy thành công, bản ghi `resumes` được cập nhật `aiScore`, `scoreBreakdown`, `aiScoreSummary`.

**Errors** (HTTP status + `error.message`):

- **404**: không có resume với `resumeId`
- **403**: không đủ quyền chấm (vd role `VIEWER`, hoặc không phải người upload và không thuộc nhóm được phép chấm hộ)
- **400**: `jobId` không khớp resume; resume chưa `parsed`; thiếu JD khi không có bản ghi `jobs` và không gửi `jobDescription`
- **401**: token thiếu / không hợp lệ
- **502/500**: lỗi Ollama/OpenAI hoặc lỗi không mong đợi — `message` thường mô tả nguyên nhân (dev chi tiết hơn production)

`parseFailed` trong **body 200** khi chấm xong nhưng JSON model lỗi — khác với lỗi HTTP ở trên.

**Env (BE)**:

- `AI_PROVIDER=openai` cần `OPENAI_API_KEY` (và `OPENAI_MODEL`).
- `AI_PROVIDER=ollama` cần `OLLAMA_BASE_URL` (và `OLLAMA_MODEL`).

**Seed**: `yarn db:seed` tạo một `jobs` mẫu cùng `jobId` với resume seed — có thể chấm điểm mà không cần `jobDescription` trong body.

---

## AI — Candidate summary (Plan 05)

### POST `/ai/summary` (Auth required)

Sinh tóm tắt 2–3 câu về ứng viên từ nội dung CV đã parse (`resumes.rawText`), theo ngôn ngữ output `vi` hoặc `en`.

**Header**: `Authorization: Bearer <accessToken>`

**Content-Type**: `application/json`

**Body**:

```json
{
  "resumeId": "<uuid>",
  "language": "vi"
}
```

- `language`: `"vi"` | `"en"` (bắt buộc).

**Response 200**:

```json
{
  "summary": "Ứng viên có khoảng 5 năm kinh nghiệm backend, thành thạo NestJS và PostgreSQL...",
  "language": "vi",
  "resumeId": "<uuid>",
  "aiReportId": "<uuid>"
}
```

**Side effects**:

- Insert một bản ghi `ai_reports` với `reportType: "summary"` và `result: { summary, language }`.
- Cập nhật bản ghi `resumes` tương ứng: `aiSummary`, `aiSummaryLanguage` (bản tóm tắt mới nhất theo resume).

**Ghi chú kiến trúc**: BE hiện chưa có bảng `candidates`; `candidateId` trên resume là id logic từ FE/seed. Khi có module Candidate (Plan 10/11), có thể đồng bộ `aiSummary` lên entity ứng viên nếu cần.

**Production DB**: nếu `synchronize` tắt (không phải dev), chạy SQL migration: `database/migrations/20260415120000_add_resume_ai_summary.sql`.

**Errors** (tương tự `POST /ai/score`):

- **404**: không có resume với `resumeId`
- **403**: không đủ quyền (cùng rule với chấm điểm AI)
- **400**: resume chưa `parsed` hoặc không có `rawText`
- **401**: token thiếu / không hợp lệ
- **502/500**: lỗi LLM upstream

**Env (BE)**: cùng `AI_PROVIDER` / `OPENAI_*` / `OLLAMA_*` như scoring.

---

## AI — JD matching (Plan 06)

### POST `/ai/jd-match` (Auth required)

So khớp **tất cả CV** thuộc `jobId` với Job Description do HR paste và trả về danh sách kết quả sorted theo `matchPercent` giảm dần.

**Header**: `Authorization: Bearer <accessToken>`

**Content-Type**: `application/json`

**Body**:

```json
{
  "jobId": "<jobId>",
  "jobDescription": "Paste JD tại đây"
}
```

**Response 200**:

```json
[
  {
    "resumeId": "<uuid>",
    "candidateId": "<candidateId>",
    "matchPercent": 82,
    "matchedSkills": ["NestJS", "PostgreSQL"],
    "missingSkills": ["BullMQ"],
    "recommendation": "good_match",
    "parseFailed": false,
    "errorReason": null,
    "aiReportId": "<uuid>"
  }
]
```

**Side effects**:

- Insert `ai_reports` cho từng resume với `reportType: "jd_matching"` và `result: { matchPercent, matchedSkills, missingSkills, recommendation, parseFailed, errorReason }`.

**Notes**:

- Có giới hạn số CV mỗi job để chạy matching trực tiếp (hiện tại: tối đa 200). Vượt ngưỡng sẽ trả 400.
- `parseFailed` có thể là: CV chưa parse (`errorReason: "resume_not_parsed"`), model trả JSON lỗi (`"model_output_invalid"`), hoặc lỗi provider (`errorReason` là message).

**Errors**:

- **404**: không có job với `jobId` **và** không có resume nào thuộc `jobId`
- **400**: job có quá nhiều CV để chạy trực tiếp; hoặc `jobDescription` rỗng/invalid DTO
- **403**: role không đủ quyền chạy bulk matching (VIEWER)
- **401**: token thiếu / không hợp lệ

---

## AI — Interview questions (Plan 07)

### POST `/ai/interview-questions` (Auth required)

Sinh 5–8 câu hỏi phỏng vấn dựa trên CV đã parse và Job Description. Mỗi câu hỏi có `category` + `difficulty`. Hỗ trợ ngôn ngữ `vi` và `en`.

**Header**: `Authorization: Bearer <accessToken>`

**Content-Type**: `application/json`

**Body**:

```json
{
  "resumeId": "<uuid>",
  "jobId": "<opaque job id — phải trùng resume.jobId>",
  "language": "vi",
  "jobDescription": "Optional. Bắt buộc nếu DB chưa có bản ghi jobs với id = jobId; nếu có jobs thì có thể bỏ qua (BE lấy jobs.description)."
}
```

**Response 200**:

```json
{
  "questions": [
    {
      "question": "Hãy mô tả một dự án gần đây bạn dùng React và cách bạn tối ưu hiệu năng.",
      "category": "technical",
      "difficulty": "medium"
    }
  ],
  "parseFailed": false,
  "resumeId": "<uuid>",
  "jobId": "<jobId>",
  "aiReportId": "<uuid>"
}
```

**Side effects**:

- Insert một bản ghi `ai_reports` với `reportType: "interview_questions"` và `result: { questions, language, parseFailed }`.

**Errors**:

- **404**: không có resume với `resumeId`
- **403**: không đủ quyền (cùng rule với chấm điểm AI)
- **400**: `jobId` không khớp resume; resume chưa `parsed`; thiếu JD khi không có bản ghi `jobs` và không gửi `jobDescription`
- **401**: token thiếu / không hợp lệ
- **502/500**: lỗi LLM upstream

**Env (BE)**: cùng `AI_PROVIDER` / `OPENAI_*` / `OLLAMA_*` như scoring.

---

## AI — Missing skills (Plan 08)

### POST `/ai/missing-skills` (Auth required)

Phân tích kỹ năng trong CV (từ `parsedData.skills`) so với yêu cầu job (từ `jobs.description`) để trả về danh sách kỹ năng còn thiếu + độ phủ kỹ năng.

**Header**: `Authorization: Bearer <accessToken>`

**Content-Type**: `application/json`

**Body**:

```json
{
  "resumeId": "<uuid>",
  "jobId": "<opaque job id — phải trùng resume.jobId>",
  "jobDescription": "Optional. Bắt buộc nếu DB chưa có bản ghi jobs với id = jobId; nếu có jobs thì có thể bỏ qua (BE lấy jobs.description)."
}
```

**Response 200**:

```json
{
  "missingSkills": [
    {
      "skill": "Redis",
      "importance": "required",
      "suggestion": "Ôn lại cache-aside, TTL và pub/sub; làm 1 mini project dùng ioredis."
    }
  ],
  "presentSkills": ["NestJS", "PostgreSQL"],
  "skillCoveragePercent": 72,
  "parseFailed": false,
  "resumeId": "<uuid>",
  "jobId": "<jobId>",
  "aiReportId": "<uuid>"
}
```

**Side effects**:

- Insert một bản ghi `ai_reports` với `reportType: "missing_skills"` và `result: { missingSkills, presentSkills, skillCoveragePercent, parseFailed }`.

**Errors**:

- **404**: không có resume với `resumeId`
- **403**: không đủ quyền (cùng rule với chấm điểm AI)
- **400**: `jobId` không khớp resume; resume chưa `parsed`; thiếu requirements khi không có bản ghi `jobs` và không gửi `jobDescription`
- **401**: token thiếu / không hợp lệ
- **502/500**: lỗi LLM upstream

**Env (BE)**: cùng `AI_PROVIDER` / `OPENAI_*` / `OLLAMA_*` như scoring.

---

## Bulk screening (Plan 09)

### POST `/resumes/bulk-upload` (Auth required)

Upload **10–500** CV một lần và xử lý parse ở background (BullMQ). Trả về `bulkJobId` để FE theo dõi progress qua WebSocket và có thể resume khi reload/tab mới.

**Header**: `Authorization: Bearer <accessToken>`

**Content-Type**: `multipart/form-data`

**FormData fields**:

- `files`: multiple files `.pdf` | `.docx` | `.txt` (tối đa 500)
- `jobId`: string
- `candidateId` (optional): string (nếu không gửi, BE tự generate candidateId cho từng resume)

**Response 201/200**:

```json
{
  "bulkJobId": "<uuid>",
  "total": 12,
  "resumeIds": ["<resumeId1>", "<resumeId2>"]
}
```

**Notes**:

- Parse chạy async; dùng `GET /bulk-screening/:bulkJobId` hoặc WebSocket để xem tiến độ.
- Sau khi parse hoàn tất, BE sẽ **tự động kick-off phase `score`** (enqueue BullMQ) cho tất cả resume đã `parsed`. FE **không cần** gọi `/ai/bulk-score` trong luồng chuẩn.
- Nếu DB chưa có `jobs.description` cho `jobId` tương ứng, score worker sẽ fail item với `missing_job_description`. Lúc đó FE có thể gọi `/ai/bulk-score` với `jobDescription` để chạy lại score.

**Errors**:

- **400**: thiếu `jobId` hoặc không có file
- **401**: token thiếu / không hợp lệ

---

### GET `/bulk-screening/:bulkJobId` (Auth required)

Fetch trạng thái job hiện tại để FE **hydrate** UI sau reload/tab mới.

**Header**: `Authorization: Bearer <accessToken>`

**Response 200**:

```json
{
  "job": {
    "_id": "<uuid>",
    "jobId": "<jobId>",
    "createdBy": "<userId>",
    "createdByRole": "RECRUITER",
    "status": "queued|running|completed|failed|cancelled",
    "phase": "upload|parse|score",
    "total": 12,
    "processed": 7,
    "successCount": 6,
    "failedCount": 1
  },
  "items": [
    {
      "_id": "<uuid>",
      "bulkJobId": "<uuid>",
      "resumeId": "<uuid>",
      "originalFileName": "cv.pdf",
      "fileUrl": "local-file://uploads/resumes/...",
      "status": "queued|uploaded|parsed|scored|failed",
      "error": null
    }
  ]
}
```

---

### POST `/ai/bulk-score` (Auth required)

Chạy scoring hàng loạt cho tất cả resume đã parse trong `bulkJobId` (async) và stream progress qua WebSocket.
Endpoint này chủ yếu dùng để **chạy lại** hoặc **override** `jobDescription` khi auto-score không đủ dữ liệu.

**Header**: `Authorization: Bearer <accessToken>`

**Content-Type**: `application/json`

**Body**:

```json
{
  "bulkJobId": "<uuid>",
  "jobDescription": "Optional. Bắt buộc nếu DB chưa có jobs.description cho jobId tương ứng."
}
```

**Response 200**:

```json
{ "bulkJobId": "<uuid>", "enqueued": 12 }
```

**Notes**:

- Kết quả scoring được lưu vào `ai_reports` (`reportType: "scoring"`) và cập nhật `resumes.aiScore`/`scoreBreakdown`/`aiScoreSummary`.

---

## WebSocket (Socket.IO) — Bulk progress

**URL**: Socket.IO mặc định cùng host với BE (vd `http://localhost:9998`).

**Auth**:

- FE truyền access token qua `auth: { token }` khi connect, hoặc header `Authorization: Bearer ...`.

**Client → Server**:

- Event `bulk:join` payload `{ bulkJobId }`

**Server → Client** (room `bulk:{bulkJobId}`):

- `bulk:progress`: `{ bulkJobId, status, phase, total, processed, successCount, failedCount }`
- `bulk:item`: `{ bulkJobId, itemId, status, resumeId?, error? }`
- `bulk:done`: `{ bulkJobId, status, phase }`

---

## Candidate Dashboard (Plan 10)

### GET `/candidates` (Auth required)

List ứng viên theo `jobId` với filter/sort/search + pagination.

**Header**: `Authorization: Bearer <accessToken>`

**Query**:

- `jobId` (required)
- `scoreMin`, `scoreMax` (optional, 0–100)
- `status` (optional): `new|reviewing|shortlisted|rejected|hired` (hiện tại BE lưu trên resume row)
- `skills` (optional): comma-separated, vd `nestjs,postgres`
- `search` (optional): match theo `name|email|phone`
- `sortBy` (optional): `score|experienceYears|createdAt`
- `sortDir` (optional): `asc|desc`
- `page` (optional): default 1
- `pageSize` (optional): default 20, max 100

**Response 200**:

```json
{
  "items": [
    {
      "resumeId": "<uuid>",
      "candidateId": "<candidateId>",
      "jobId": "<jobId>",
      "name": "Jane Doe",
      "email": "jane@acme.com",
      "phone": "090...",
      "score": 82,
      "experienceYears": 5,
      "skills": ["NestJS", "PostgreSQL"],
      "status": "new",
      "notes": [],
      "createdAt": "2026-04-15T00:00:00.000Z"
    }
  ],
  "total": 123,
  "page": 1,
  "pageSize": 20
}
```

---

### GET `/candidates/metrics?jobId=<jobId>` (Auth required)

Trả về số liệu cho dashboard cards + top skills.

**Header**: `Authorization: Bearer <accessToken>`

**Response 200**:

```json
{
  "totalCvs": 120,
  "strongMatches": 18,
  "averageScore": 63.4,
  "newUploadsToday": 7,
  "topSkills": [
    { "skill": { "name": "NestJS" }, "count": 40 },
    {
      "skill": { "type": "Backend", "technologies": ["NestJS", "PostgreSQL"] },
      "count": 12
    }
  ]
}
```

---

## Candidate Detail (Plan 11)

### GET `/candidates/:id` (Auth required)

Trả về:

- Candidate summary (status/notes/score…)
- Resume detail (parsedData + rawText)
- Danh sách `ai_reports` liên quan resume (scoring/summary/interview_questions/missing_skills…)

**Header**: `Authorization: Bearer <accessToken>`

**Params**:

- `id`: có thể là **`resumeId` (uuid)** hoặc **`candidateId` (string)**. Nếu truyền `candidateId`, BE sẽ lấy **resume mới nhất** của candidate đó.

**Response 200**:

```json
{
  "candidate": {
    "resumeId": "<uuid>",
    "candidateId": "<candidateId>",
    "jobId": "<jobId>",
    "name": "Jane Doe",
    "email": "jane@acme.com",
    "phone": "090...",
    "cvUrl": "https://res.cloudinary.com/.../raw/upload/...pdf",
    "skills": ["NestJS", "PostgreSQL"],
    "experienceYears": 5,
    "status": "new",
    "notes": [
      {
        "id": "<noteId>",
        "text": "Looks promising",
        "createdAt": "2026-04-15T00:00:00.000Z",
        "createdBy": "<userId>"
      }
    ],
    "score": 82,
    "createdAt": "2026-04-15T00:00:00.000Z"
  },
  "resume": {
    "_id": "<uuid>",
    "candidateId": "<candidateId>",
    "jobId": "<jobId>",
    "originalFileName": "cv.pdf",
    "fileUrl": "local-file://uploads/resumes/...",
    "publicFileUrl": "https://res.cloudinary.com/.../raw/upload/...pdf",
    "fileType": "pdf",
    "fileSizeBytes": 12345,
    "parseStatus": "parsed",
    "rawText": "...",
    "parsedData": { "name": "Jane Doe" },
    "aiScore": 82
  },
  "aiReports": [
    {
      "_id": "<aiReportId>",
      "reportType": "scoring",
      "status": "completed",
      "provider": "ollama",
      "model": "llama3",
      "result": { "score": 82 },
      "createdAt": "2026-04-15T00:00:00.000Z"
    }
  ]
}
```

---

### PATCH `/candidates/:id/status` (Auth required)

Update status ứng viên.

**Header**: `Authorization: Bearer <accessToken>`

**Body**:

```json
{ "status": "reviewing" }
```

**Allowed**: `new|reviewing|shortlisted|rejected|hired`

**Response 200**:

```json
{ "success": true }
```

---

### POST `/candidates/:id/notes` (Auth required)

Thêm note.

**Header**: `Authorization: Bearer <accessToken>`

**Body**:

```json
{ "text": "Looks promising" }
```

**Response 200**:

```json
{
  "note": {
    "id": "<noteId>",
    "text": "Looks promising",
    "createdAt": "2026-04-15T00:00:00.000Z",
    "createdBy": "<userId>"
  }
}
```

---

### DELETE `/candidates/:id/notes/:noteId` (Auth required)

Xóa note theo `noteId`.

**Header**: `Authorization: Bearer <accessToken>`

**Response 200**:

```json
{ "success": true }
```

## Jobs — vị trí tuyển dụng (Plan 12)

Tất cả route dưới đây **Auth required** (`Authorization: Bearer <accessToken>`).

**Quyền ghi** (POST / PATCH / DELETE): mọi role trừ `VIEWER`. `VIEWER` chỉ được GET.

`jobs.id` là **opaque string** (thường dùng làm `jobId` khi upload CV / bulk-screening); khi tạo job có thể gửi `id` tùy chọn hoặc để BE sinh UUID.

### GET `/jobs`

**Query (optional)**:

- `status`: `open` | `closed` | `draft`
- `companyId`: string
- `page`: default `1`
- `pageSize`: default `20`, max `100`

**Response 200**:

```json
{
  "items": [
    {
      "_id": "<jobId>",
      "title": "Senior Backend Engineer",
      "description": "JD đầy đủ…",
      "requiredSkills": ["NestJS", "PostgreSQL"],
      "experienceYears": 5,
      "level": "senior",
      "companyId": "acme-corp",
      "createdBy": "<userId>",
      "status": "open",
      "candidateCount": 12,
      "createdAt": "2026-04-15T00:00:00.000Z",
      "updatedAt": "2026-04-15T00:00:00.000Z"
    }
  ],
  "total": 42,
  "page": 1,
  "pageSize": 20
}
```

---

### POST `/jobs`

**Body (JSON)**:

```json
{
  "id": "optional-custom-job-id",
  "title": "Frontend Developer",
  "description": "JD đầy đủ…",
  "requiredSkills": ["React", "TypeScript"],
  "experienceYears": 3,
  "level": "mid",
  "companyId": "acme-corp",
  "status": "open"
}
```

- `id`: optional — nếu bỏ qua BE tự sinh UUID làm primary key.
- `level`: optional — `junior` | `mid` | `senior`
- `status`: optional — default `open` (`open` | `closed` | `draft`)

**Response 200**: cùng shape như `GET /jobs/:id` (có `candidateCount`, thường là `0` sau khi tạo).

---

### GET `/jobs/:id`

**Response 200**: job + `candidateCount` (số resume có `jobId` trùng).

```json
{
  "_id": "<jobId>",
  "title": "…",
  "description": "…",
  "requiredSkills": [],
  "experienceYears": null,
  "level": "senior",
  "companyId": "acme-corp",
  "createdBy": "<userId>",
  "status": "open",
  "candidateCount": 5,
  "createdAt": "…",
  "updatedAt": "…"
}
```

---

### PATCH `/jobs/:id`

**Body**: partial — chỉ gửi field cần đổi (`title`, `description`, `requiredSkills`, `experienceYears`, `level`, `companyId`, `status`).

**Response 200**: cùng shape như `GET /jobs/:id` (có `candidateCount`).

---

### DELETE `/jobs/:id`

Chỉ xóa được khi **không còn resume** nào gắn `jobId` này; nếu còn CV thì **409** với message hướng dẫn.

**Response 200**: `{ "success": true }`

---

## Reports — báo cáo (Plan 13)

Tất cả route dưới đây **Auth required** (`Authorization: Bearer <accessToken>`).

Dữ liệu funnel / score / skills **gắn theo `jobId`** (resume thuộc job). `jobId` không tồn tại → **404**.

### GET `/reports/funnel`

**Query**:

- `jobId`: bắt buộc
- `from`, `to` (optional): ISO 8601 — lọc theo `createdAt` của **resume** trong job (khoảng thời gian upload CV vào pipeline).

**Response 200** — số lượng resume theo `candidateStatus`:

```json
{
  "new": 12,
  "reviewing": 4,
  "shortlisted": 3,
  "rejected": 1,
  "hired": 0
}
```

---

### GET `/reports/score-distribution`

**Query**: `jobId` (bắt buộc)

Phân phối `aiScore` (null coi như 0) theo bucket cố định.

**Response 200**:

```json
[
  { "range": "0-20", "count": 2 },
  { "range": "21-40", "count": 5 },
  { "range": "41-60", "count": 8 },
  { "range": "61-80", "count": 4 },
  { "range": "81-100", "count": 1 }
]
```

---

### GET `/reports/skills-frequency`

**Query**: `jobId` (bắt buộc)

Đếm tần suất từ cột `candidateSkills` (mảng string trên resume), tối đa **50** skill xếp theo `count` giảm dần.

**Response 200**:

```json
[
  { "skill": "React", "count": 45 },
  { "skill": "TypeScript", "count": 38 }
]
```

---

### GET `/reports/time-saved`

**Query** (optional):

- `from`, `to`: ISO 8601 — cửa sổ thời gian áp dụng cho bảng `ai_reports`

**Mặc định khoảng thời gian** (khi không gửi đủ cả `from` và `to`):

- Không có `from` và không có `to`: **30 ngày** trước `now` → `now`
- Chỉ có `to`: `from` = `to` − 30 ngày
- Chỉ có `from`: `to` = `now`

Đếm các bản ghi `ai_reports` có `status: "completed"` trong khoảng (mọi job).  
Ước tính: `estimatedMinutesSaved = totalAiActions × 2`; `equivalentHours` làm tròn **một chữ số thập phân**.

**Response 200**:

```json
{
  "totalAiActions": 120,
  "estimatedMinutesSaved": 240,
  "equivalentHours": 4
}
```

`from` > `to` → **400** (`invalid`).

---
