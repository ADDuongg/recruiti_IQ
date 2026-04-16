# Database Schema (PostgreSQL) — RecruitiIQ API

Tài liệu mô tả **bảng + cột** theo TypeORM entities hiện tại để FE map trước.

> **API:** Repository map `id` (UUID) sang `_id` dạng string trong object trả về (giữ tương thích client). Trong DB cột khóa chính là `id` (UUID).

---

## Enums

### `RBACRole`

- `SUPER_ADMIN`
- `HR_MANAGER`
- `RECRUITER`
- `HIRING_MANAGER`
- `VIEWER`

### `AuditEventType`

- `AUTH`
- `CRUD`
- `ACCESS`
- `ACCESS_DENIED`
- `AI_ACTION`
- `EXPORT`

### `AuditAction` (subset đang dùng)

- Auth: `USER_LOGIN`, `USER_LOGOUT`, `USER_FAILED_LOGIN`, `PASSWORD_CHANGED`, `ACCOUNT_LOCKED`
- Resume: `UPLOAD_CV`, `DELETE_CV`
- RBAC: `RBAC_DENIED`
- (Có thêm nhiều action khác trong enum để dùng dần cho Candidate/Job/AI/Export)

### `ResourceType`

- `User`, `Job`, `Candidate`, `Resume`, `AIReport`, `Shortlist`, `AuditLog`, `Company`

---

## Table: `users`

**Mục đích**: tài khoản đăng nhập + role.

| Column (entity) | Ghi chú |
|-----------------|--------|
| `id` | UUID, PK |
| `name` | bắt buộc |
| `email` | bắt buộc, unique (lowercase ở tầng app) |
| `password` | bắt buộc; auth load có password, response user thường không gửi |
| `role` | `RBACRole`, default `RECRUITER` |
| `isActive` | boolean, default `true` |
| `companyId` | optional |
| `createdAt` / `updatedAt` | auto |

---

## Table: `resumes`

**Mục đích**: metadata CV, Cloudinary, parse.

| Column (entity) | Ghi chú |
|-----------------|--------|
| `id` | UUID, PK |
| `candidateId` | string opaque (client) |
| `jobId` | string |
| `uploadedBy` | `users.id` |
| `originalFileName`, `fileUrl`, `cloudinaryPublicId` | file |
| `fileType` | `pdf` \| `docx` \| `txt` |
| `fileSizeBytes` | int |
| `rawText` | text đã extract, optional |
| `parsedData` | jsonb, optional |
| `parseStatus` | `pending` \| `parsed` \| `failed` |
| `parseError` | optional |
| `aiScore` | int 0–100, optional (sau khi chạy AI scoring) |
| `scoreBreakdown` | jsonb, optional (5 tiêu chí con) |
| `aiScoreSummary` | text, optional (1 câu tóm tắt từ AI) |
| `createdAt` / `updatedAt` | auto |

---

## Table: `jobs`

**Mục đích**: Job description theo `jobId` (opaque string trùng `resumes.jobId`) để AI scoring lấy JD.

| Column (entity) | Ghi chú |
|-----------------|--------|
| `id` | varchar PK (client-provided UUID hoặc opaque id) |
| `title` | tiêu đề |
| `description` | full JD text |
| `createdAt` / `updatedAt` | auto |

---

## Table: `ai_reports`

**Mục đích**: lưu kết quả AI (scoring, …).

| Column (entity) | Ghi chú |
|-----------------|--------|
| `id` | UUID, PK |
| `resumeId` | FK logic → `resumes.id` |
| `jobId` | string |
| `candidateId` | string |
| `reportType` | ví dụ `scoring` |
| `result` | jsonb (score, breakdown, summary, …) |
| `provider` | `openai` \| `ollama` |
| `model` | tên model |
| `status` | `pending` \| `completed` \| `failed` |
| `createdAt` | auto |

---

## Table: `audit_logs`

**Mục đích**: audit (fail-open).

| Column (entity) | Ghi chú |
|-----------------|--------|
| `id` | UUID, PK |
| `eventType`, `action` | enum string |
| `actorId`, `actorRole` | actor |
| `targetUserId` | optional |
| `resourceType`, `resourceId` | resource |
| `httpMethod`, `requestPath`, `ipAddress`, `userAgent`, `requestId` | HTTP |
| `changedData`, `metadata` | jsonb, optional |
| `reason` | optional |
| `createdAt` | auto (không có `updatedAt`) |

---

## Quan hệ (logic-level)

- `resumes.uploadedBy` → `users.id`
- `resumes.jobId` → `jobs.id` (logic; cùng giá trị string)
- `ai_reports.resumeId` → `resumes.id`
- `audit_logs.actorId` → thường là `users.id`
- `audit_logs.resourceId` → tuỳ `resourceType` (vd `Resume` → `resumes.id`)

**Production:** dùng migration TypeORM và tắt `synchronize`. **Development:** `NODE_ENV=development` bật sync schema (xem `database.module.ts`).
