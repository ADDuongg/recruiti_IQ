# Master Data Schema (MongoDB) — AI CV Screening Dashboard

Tài liệu này là **schema tổng** (collections + fields + relations + indexes) cho **toàn bộ module có liên quan DB** mà dự án dự kiến triển khai theo `plans/` và `docs/`.

Mục tiêu: FE có thể **map data model trước** (tables/columns) và chuẩn bị types/UI.

> Ghi chú quan trọng
> - Đây là MongoDB nên gọi là **collections/fields** (tương đương table/column).
> - Một số collections đã implement (✅), số còn lại là dự kiến (🟡).
> - Tất cả document đều có `_id: ObjectId`.

---

## Enums (shared)

### `RBACRole`

- `SUPER_ADMIN`
- `HR_MANAGER`
- `RECRUITER`
- `HIRING_MANAGER`
- `VIEWER`

### Candidate status

- `new` | `reviewing` | `shortlisted` | `rejected` | `hired`

### Job status

- `open` | `closed` | `draft`

### Resume parse status

- `pending` | `parsed` | `failed`

### AI report status

- `pending` | `completed` | `failed`

### AI report type

- `scoring` | `summary` | `interview_questions` | `jd_matching` | `missing_skills`

### `AuditEventType` / `AuditAction` / `ResourceType`

Theo `docs/audit-log.md` (đã có enums trong code cho phần audit nền tảng).

---

## Multi-tenant boundary (Company)

Toàn hệ thống là multi-tenant theo `companyId`.

- **Rule**: tất cả entities “nghiệp vụ” (jobs, candidates, resumes, ai_reports, shortlists, audit_logs) đều nên có `companyId` để filter theo tenant.

> Hiện BE đã có `users.companyId` và plan có `jobs.companyId`/`candidates.companyId`. Các collection khác bên dưới ghi rõ.

---

## Collections

### 1) `companies` (🟡 planned)

**Purpose**: tenant/company.

**Fields**
- `_id`
- `name`: string (required)
- `slug`: string (unique)
- `isActive`: boolean (default true)
- `createdAt`, `updatedAt`

**Indexes**
- unique `{ slug: 1 }`
- `{ isActive: 1 }`

---

### 2) `users` (✅ implemented)

**Purpose**: account + role.

**Fields**
- `_id`
- `name`: string (required)
- `email`: string (required, unique, lowercase)
- `password`: string (required, select:false)
- `role`: `RBACRole` (default `RECRUITER`)
- `isActive`: boolean (default true)
- `companyId`: string | null
- `createdAt`, `updatedAt`

**Indexes**
- unique `{ email: 1 }`
- `{ companyId: 1, role: 1 }`

---

### 3) RBAC tables (🟡 planned)

> Plan 15 hiện dùng role→permissions map trong code; docs `rbac-nextjs-nestjs.md` gợi ý lưu DB. Để FE map “đầy đủ”, dưới đây là schema dự kiến nếu chuyển RBAC sang DB.

#### 3.1) `roles`
- `_id`
- `name`: string (unique) — e.g. `HR_MANAGER`
- `isSystem`: boolean (default true)
- `active`: boolean (default true)
- `createdAt`, `updatedAt`

#### 3.2) `permissions`
- `_id`
- `code`: string (unique) — e.g. `candidate.view`
- `name`: string
- `category`: string (optional)
- `active`: boolean
- `createdAt`, `updatedAt`

#### 3.3) `role_permissions` (join)
- `_id`
- `roleId`: ObjectId
- `permissionId`: ObjectId
- `createdAt`

Indexes:
- unique `{ roleId: 1, permissionId: 1 }`

#### 3.4) `user_permission_overrides` (optional, GRANT/DENY)
- `_id`
- `userId`: ObjectId
- `permissionId`: ObjectId
- `effect`: `'GRANT' | 'DENY'`
- `expiresAt`: Date | null
- `reason`: string | null
- `createdAt`

Indexes:
- `{ userId: 1, expiresAt: 1 }`

---

### 4) `jobs` (🟡 planned — Plan 12)

**Purpose**: job openings + JD + requirements.

**Fields**
- `_id`
- `companyId`: string (required)
- `createdBy`: string (required) — userId
- `title`: string (required)
- `description`: string | null
- `requiredSkills`: string[] (default [])
- `experienceYears`: number | null
- `level`: `'junior' | 'mid' | 'senior'` | null
- `status`: `open|closed|draft` (default `open`)
- `createdAt`, `updatedAt`

**Indexes**
- `{ companyId: 1, status: 1, createdAt: -1 }`
- `{ companyId: 1, title: 'text', description: 'text' }` (search)

---

### 5) `candidates` (🟡 planned — Plan 10/11)

**Purpose**: candidate “record” cho 1 job, gắn resume + AI outputs + notes/status.

**Fields**
- `_id`
- `companyId`: string (required)
- `jobId`: string (required)
- `resumeId`: string (required)
- `name`: string (required)
- `email`: string | null
- `phone`: string | null
- `skills`: string[] (default [])
- `experienceYears`: number | null
- `score`: number (default 0)
- `scoreBreakdown`: Record<string, number> | null
- `aiSummary`: string | null
- `status`: `new|reviewing|shortlisted|rejected|hired` (default `new`)
- `notes`: string[] (default []) *(MVP)*
- `createdAt`, `updatedAt`

**Indexes**
- `{ companyId: 1, jobId: 1, score: -1 }`
- `{ companyId: 1, jobId: 1, status: 1, createdAt: -1 }`
- `{ companyId: 1, name: 'text', email: 'text' }` (search)

> Gợi ý mở rộng notes “đúng chuẩn”: thay `notes: string[]` bằng `candidate_notes` (xem mục 9).

---

### 6) `resumes` (✅ implemented, nhưng 🟡 planned nâng cấp companyId/detectedLanguage)

**Purpose**: file CV (Cloudinary) + parse results.

**Fields (hiện có)**
- `_id`
- `candidateId`: string (required)
- `jobId`: string (required)
- `uploadedBy`: string (required) — userId
- `originalFileName`: string (required)
- `fileUrl`: string (required)
- `cloudinaryPublicId`: string (required)
- `fileType`: `'pdf' | 'docx' | 'txt'` (required)
- `fileSizeBytes`: number
- `rawText`: string | null
- `parsedData`: object | null
- `parseStatus`: `pending|parsed|failed`
- `parseError`: string | null
- `createdAt`, `updatedAt`

**Planned fields (Plan 14)**
- `detectedLanguage`: `'vi' | 'en' | 'unknown'`
- `companyId`: string (to match tenant boundary)

**Indexes**
- `{ jobId: 1, candidateId: 1, createdAt: -1 }`

---

### 7) `ai_reports` (🟡 planned — Plan 04→08)

**Purpose**: lưu mọi output AI (score/summary/questions/jd-match/missing-skills), tách khỏi candidate/resume để có lịch sử.

**Fields**
- `_id`
- `companyId`: string (required)
- `jobId`: string (required)
- `candidateId`: string (required)
- `resumeId`: string (required)
- `reportType`: `scoring|summary|interview_questions|jd_matching|missing_skills` (required)
- `status`: `pending|completed|failed` (default pending)
- `provider`: `'openai' | 'ollama'` (default openai)
- `model`: string | null
- `result`: Record<string, unknown> | null
- `errorKey`: string | null *(nếu fail, theo rule error.key)*
- `createdBy`: string (userId) | null *(actor)*
- `createdAt`, `updatedAt`

**Indexes**
- `{ companyId: 1, candidateId: 1, createdAt: -1 }` (candidate detail timeline)
- `{ companyId: 1, jobId: 1, reportType: 1, createdAt: -1 }`
- `{ resumeId: 1, reportType: 1, createdAt: -1 }`

---

### 8) `shortlists` (🟡 planned)

**Purpose**: lưu danh sách shortlist theo job và/hoặc theo recruiter (productivity tool).

**Option A (simple)**
- `_id`
- `companyId`: string
- `jobId`: string
- `name`: string (e.g. “Top 10 Frontend”)
- `candidateIds`: string[]
- `createdBy`: string
- `createdAt`, `updatedAt`

**Indexes**
- `{ companyId: 1, jobId: 1, createdAt: -1 }`

---

### 9) `candidate_notes` (🟡 recommended)

**Purpose**: thay vì `candidates.notes: string[]` để có audit-friendly + delete by id.

**Fields**
- `_id`
- `companyId`: string
- `candidateId`: string
- `createdBy`: string (userId)
- `content`: string
- `createdAt`

**Indexes**
- `{ candidateId: 1, createdAt: -1 }`

---

### 10) `audit_logs` (✅ implemented nền tảng, 🟡 planned add companyId)

**Purpose**: audit trail (fail-open + redact).

**Fields (hiện có)**
- `_id`
- `eventType`: `AuditEventType`
- `action`: `AuditAction`
- `actorId`: string
- `actorRole`: `RBACRole`
- `targetUserId`: string | null
- `resourceType`: `ResourceType`
- `resourceId`: string | null
- `httpMethod`, `requestPath`, `ipAddress`, `userAgent`, `requestId`
- `changedData`: { before?, after? }
- `metadata`: object
- `reason`: string | null
- `createdAt`

**Planned**
- `companyId`: string (for tenant queries)

**Indexes**
- `{ createdAt: -1 }`
- `{ actorId: 1, createdAt: -1 }`
- `{ resourceType: 1, resourceId: 1, createdAt: -1 }`

---

### 11) Bulk screening “job tracking” (🟡 planned)

**Purpose**: chạy batch upload/score 50–500 CV theo job, cần tracking status/progress.

**Collection: `bulk_screening_jobs`**
- `_id`
- `companyId`: string
- `jobId`: string
- `createdBy`: string
- `status`: `pending|running|completed|failed`
- `totalFiles`: number
- `successCount`: number
- `failedCount`: number
- `resumeIds`: string[]
- `errorSummary`: string | null
- `createdAt`, `updatedAt`

**Indexes**
- `{ jobId: 1, createdAt: -1 }`

---

## Relations (logical, no FK)

### Core
- `users.companyId` → `companies._id`
- `jobs.companyId` → `companies._id`
- `candidates.companyId` → `companies._id`
- `resumes.jobId` → `jobs._id`
- `resumes.candidateId` → `candidates._id`
- `candidates.resumeId` → `resumes._id`
- `ai_reports.resumeId` → `resumes._id`
- `ai_reports.candidateId` → `candidates._id`
- `ai_reports.jobId` → `jobs._id`
- `audit_logs.actorId` → `users._id`
- `audit_logs.resourceId` → theo `resourceType`

### RBAC (nếu dùng DB)
- `roles` ↔ `permissions` via `role_permissions`
- `user_permission_overrides.userId` → `users._id`

---

## “Minimum API shapes” FE thường cần

### Candidate list item (Plan 10)
- `_id`, `name`, `email`, `jobId`, `score`, `status`, `skills`, `experienceYears`, `createdAt`

### Candidate detail (Plan 11)
- Candidate + Resume + list `ai_reports` (group by `reportType`)

---

## Status trong code hiện tại

- ✅ Implemented collections: `users`, `resumes`, `audit_logs`
- 🟡 Planned collections (theo plans/docs): `companies`, `jobs`, `candidates`, `ai_reports`, `shortlists`, `candidate_notes`, `bulk_screening_jobs`, RBAC DB tables (`roles`, `permissions`, ...)

