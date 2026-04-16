# Plan 10 — Candidate Dashboard

**Mô tả**: Trang danh sách ứng viên với bảng có thể filter, sort, search theo nhiều tiêu chí.

**Depends on**: Plan 04 (candidates đã có score)

---

## Step 1 — Candidate Schema (BE)

**Mô tả**: Tạo Mongoose schema cho collection `candidates`.

**Các bước**:
- Tạo `src/modules/candidates/schemas/candidate.schema.ts`:

```typescript
@Schema({ timestamps: true })
export class Candidate {
  @Prop({ required: true }) name: string;
  @Prop() email: string;
  @Prop() phone: string;
  @Prop({ required: true }) jobId: string;
  @Prop({ required: true }) companyId: string;
  @Prop({ default: 0 }) score: number;
  @Prop({ type: Object }) scoreBreakdown: Record<string, number>;
  @Prop() aiSummary: string;
  @Prop({ enum: ['new','reviewing','shortlisted','rejected','hired'], default: 'new' })
  status: string;
  @Prop([String]) skills: string[];
  @Prop() experienceYears: number;
  @Prop() resumeId: string;
  @Prop([String]) notes: string[];
}
```

**Output**: `candidate.schema.ts`

---

## Step 2 — Candidate List Endpoint (BE)

**Các bước**:
- Tạo `GET /candidates` với query params:
  - `jobId` — filter theo job
  - `scoreMin`, `scoreMax` — range score
  - `status` — filter status
  - `skills` — filter có skill
  - `search` — tìm theo tên/email
  - `sortBy` — `score | experienceYears | createdAt`
  - `page`, `pageSize`
- Response: `{ items: Candidate[], total, page, pageSize }`

**Output**: `GET /candidates` endpoint với đầy đủ filter

---

## Step 3 — Overview Dashboard Cards (FE)

**Mô tả**: Trang `/dashboard` với các metric card.

**Các bước**:
- Tạo `src/features/candidates/pages/DashboardPage.tsx`
- Tạo `src/features/candidates/components/MetricCards.tsx`:
  - **Total CVs**: tổng resume đã upload
  - **Strong Matches**: candidates có score >= 80
  - **Average Score**: điểm trung bình tất cả candidates
  - **New Uploads Today**: upload trong 24h
- Tạo `src/features/candidates/components/SkillTrendChart.tsx`:
  - Bar chart top 10 skills xuất hiện nhiều nhất (dùng Recharts)

**Output**: `DashboardPage.tsx`, `MetricCards.tsx`, `SkillTrendChart.tsx`

---

## Step 4 — Candidate List Table (FE)

**Mô tả**: Bảng danh sách ứng viên với filter và sort.

**Các bước**:
- Tạo `src/features/candidates/pages/CandidateListPage.tsx`
- Tạo `src/features/candidates/components/CandidateTable.tsx`:
  - Columns: Tên, Score (badge màu), Kinh nghiệm, Skills (tag), Status, Hành động
  - Sort click vào header cột
  - Pagination cuối bảng
- Tạo `src/features/candidates/components/CandidateFilters.tsx`:
  - Score range slider
  - Status dropdown
  - Skills multi-select
  - Search input

**Output**: `CandidateListPage.tsx`, `CandidateTable.tsx`, `CandidateFilters.tsx`

---

## Checklist hoàn thành Plan 10

- [ ] `GET /candidates` filter đúng theo score, status, skills
- [ ] Dashboard cards hiển thị đúng số liệu thực
- [ ] Bảng sort được theo score, kinh nghiệm
- [ ] Filter hoạt động realtime (debounce 300ms)
- [ ] Pagination đúng

---
---

# Plan 11 — Candidate Detail Page

**Mô tả**: Trang chi tiết 1 ứng viên với đầy đủ thông tin: CV parsed, AI summary, score, interview questions, recruiter notes.

**Depends on**: Plan 05, 07, 08

---

## Step 1 — Candidate Detail Endpoint (BE)

**Các bước**:
- Tạo `GET /candidates/:id` trả về:
  - Candidate object
  - Resume object (parsedData + rawText)
  - Tất cả ai_reports liên quan (scoring, summary, interview_questions)
  - Notes của recruiter

**Output**: `GET /candidates/:id` endpoint

---

## Step 2 — Notes & Status Update (BE)

**Các bước**:
- `PATCH /candidates/:id/status` — cập nhật status (shortlist, reject, ...)
- `POST /candidates/:id/notes` — thêm note
- `DELETE /candidates/:id/notes/:noteId` — xóa note

**Output**: 3 endpoints trên

---

## Step 3 — Candidate Detail Page (FE)

**Các bước**:
- Tạo `src/features/candidates/pages/CandidateDetailPage.tsx` với layout 2 cột:
  - **Cột trái**: Thông tin CV (name, email, phone, skills tag, experience timeline, education)
  - **Cột phải**: tabs
    - Tab "AI Analysis": `AiScoreButton` + `AiSummaryCard` + `MissingSkillsCard`
    - Tab "Interview": `InterviewQuestionsCard`
    - Tab "Notes": danh sách note + form thêm note mới
- Status dropdown ở header trang (shortlist / reject / hire)

**Output**: `CandidateDetailPage.tsx` tổng hợp các component đã làm

---

## Step 4 — Compare Candidates (FE)

**Mô tả**: So sánh 2 ứng viên cạnh nhau.

**Các bước**:
- Checkbox chọn tối đa 2 ứng viên từ `CandidateTable`
- Tạo `src/features/candidates/components/CandidateCompareModal.tsx`:
  - Hiển thị 2 cột side by side: score, skills, kinh nghiệm, AI summary

**Output**: `CandidateCompareModal.tsx`

---

## Checklist hoàn thành Plan 11

- [ ] `GET /candidates/:id` trả đủ data
- [ ] Status update hoạt động và persist
- [ ] Note thêm/xóa hoạt động
- [ ] Detail page hiển thị đủ 3 tab
- [ ] Compare modal hiện khi chọn 2 candidates

---
---

# Plan 12 — Job Openings

**Mô tả**: Quản lý các vị trí tuyển dụng (CRUD jobs).

**Depends on**: Plan 02

---

## Step 1 — Job Schema (BE)

```typescript
@Schema({ timestamps: true })
export class Job {
  @Prop({ required: true }) title: string;           // "Frontend Developer"
  @Prop() description: string;                        // JD đầy đủ
  @Prop([String]) requiredSkills: string[];
  @Prop() experienceYears: number;
  @Prop({ enum: ['junior','mid','senior'] }) level: string;
  @Prop({ required: true }) companyId: string;
  @Prop({ required: true }) createdBy: string;
  @Prop({ enum: ['open','closed','draft'], default: 'open' }) status: string;
}
```

**Output**: `job.schema.ts`

---

## Step 2 — Job CRUD Endpoints (BE)

```
GET    /jobs              → list jobs (filter: status, companyId)
POST   /jobs              → tạo job mới
GET    /jobs/:id          → chi tiết job
PATCH  /jobs/:id          → cập nhật job
DELETE /jobs/:id          → xóa job
```

**Output**: 5 endpoints trên

---

## Step 3 — Job Openings Page (FE)

**Các bước**:
- Tạo `src/features/jobs/pages/JobListPage.tsx`:
  - Grid card: title, level badge, số lượng candidate, status badge
  - Nút "Tạo job mới"
- Tạo `src/features/jobs/components/JobFormModal.tsx`:
  - Form: title, description (textarea lớn), required skills (tag input), level, status
  - Dùng cho cả create và edit

**Output**: `JobListPage.tsx`, `JobFormModal.tsx`

---

## Checklist hoàn thành Plan 12

- [x] CRUD job endpoints hoạt động
- [x] Job list page hiển thị card đủ thông tin
- [x] Form create/edit job hoạt động
- [x] Xóa job có confirm dialog

---
---

# Plan 13 — Reports Page

**Mô tả**: Trang báo cáo tổng hợp: hiring funnel, chất lượng ứng viên theo thời gian, time saved by AI.

**Depends on**: Plan 10

---

## Step 1 — Reports Endpoints (BE)

**Các bước**:
- Tạo `src/modules/reports/reports.controller.ts`:

```
GET /reports/funnel?jobId=&from=&to=
  → { new, reviewing, shortlisted, rejected, hired }

GET /reports/score-distribution?jobId=
  → [{ range: "0-20", count }, { range: "21-40", count }, ...]

GET /reports/skills-frequency?jobId=
  → [{ skill: "React", count: 45 }, ...]

GET /reports/time-saved?from=&to=
  → { totalAiActions, estimatedMinutesSaved, equivalentHours }
```

**Output**: 4 report endpoints

---

## Step 2 — Reports Page (FE)

**Các bước**:
- Tạo `src/features/reports/pages/ReportsPage.tsx`:
  - **Hiring Funnel**: horizontal funnel chart (Recharts FunnelChart)
  - **Score Distribution**: histogram bar chart
  - **Top Skills**: horizontal bar chart
  - **Time Saved**: số giờ tiết kiệm được nhờ AI (metric card nổi bật)
- Date range picker để filter theo thời gian

**Output**: `ReportsPage.tsx` với 4 charts

---

## Checklist hoàn thành Plan 13

- [x] 4 report endpoints trả đúng dữ liệu
- [ ] Funnel chart hiển thị đúng conversion
- [ ] Score distribution đúng theo ranges
- [ ] Time saved metric tính được

---
---

# Plan 14 — Bilingual Support (VI / EN)

**Mô tả**: Toàn bộ UI hỗ trợ chuyển ngôn ngữ VI/EN, AI output theo ngôn ngữ user chọn.

**Depends on**: Plan 05, 07

---

## Step 1 — i18n Setup (FE)

**Cài thêm**: `i18next`, `react-i18next`

**Các bước**:
- Tạo `src/lib/i18n.ts` cấu hình i18next
- Tạo `src/locales/vi.json` và `src/locales/en.json` với tất cả chuỗi UI
- Language switcher component ở navbar: 🇻🇳 VI / 🇺🇸 EN
- Lưu lựa chọn vào localStorage

**Output**: i18n config, 2 file locale, `LanguageSwitcher.tsx`

---

## Step 2 — AI Language Preference (FE + BE)

**Các bước**:
- Lưu `aiLanguage: 'vi' | 'en'` vào user preferences (localStorage hoặc DB)
- Tất cả AI request gửi kèm `language` param
- BE đã nhận `language` từ Plan 05, 07 — không cần sửa thêm

**Output**: `aiLanguage` preference được lưu và dùng nhất quán

---

## Step 3 — Auto-detect CV Language (BE)

**Các bước**:
- Thêm field `detectedLanguage: 'vi' | 'en' | 'unknown'` vào Resume schema
- Sau khi extract `rawText`: detect bằng simple heuristic (tỉ lệ ký tự tiếng Việt có dấu)
- Hiển thị detected language trong CV upload result

**Output**: `detectedLanguage` field trong Resume

---

## Checklist hoàn thành Plan 14

- [ ] Chuyển ngôn ngữ UI VI ↔ EN hoạt động tức thì
- [ ] AI summary sinh đúng ngôn ngữ user chọn
- [ ] AI interview questions sinh đúng ngôn ngữ
- [ ] `detectedLanguage` hiển thị trong upload result

---
---

# Plan 15 — RBAC

**Mô tả**: Phân quyền theo role, guard backend, ẩn UI theo permission.

**Depends on**: Plan 02

---

## Step 1 — Permission Definitions (BE)

**Các bước**:
- Tạo `src/common/enums/permission.enum.ts`:

```typescript
export enum Permission {
  CANDIDATE_VIEW   = 'candidate.view',
  CANDIDATE_EDIT   = 'candidate.edit',
  REPORT_EXPORT    = 'report.export',
  JOBS_MANAGE      = 'jobs.manage',
  USERS_MANAGE     = 'users.manage',
  AUDIT_LOG_VIEW   = 'audit-log.view',
  AUDIT_LOG_EXPORT = 'audit-log.export',
}
```

- Tạo `src/common/config/role-permissions.ts`: map role → permissions

```typescript
export const ROLE_PERMISSIONS: Record<RBACRole, Permission[]> = {
  SUPER_ADMIN:    [/* tất cả */],
  HR_MANAGER:     [CANDIDATE_VIEW, CANDIDATE_EDIT, REPORT_EXPORT, JOBS_MANAGE, AUDIT_LOG_VIEW, AUDIT_LOG_EXPORT],
  RECRUITER:      [CANDIDATE_VIEW, CANDIDATE_EDIT, JOBS_MANAGE],
  HIRING_MANAGER: [CANDIDATE_VIEW],
  VIEWER:         [CANDIDATE_VIEW],
};
```

**Output**: `permission.enum.ts`, `role-permissions.ts`

---

## Step 2 — RBAC Guard (BE)

**Các bước**:
- Tạo `src/common/guards/rbac.guard.ts`:
  - Lấy required permissions từ decorator `@RequirePermissions(...)`
  - So sánh với permissions của user từ `ROLE_PERMISSIONS[user.role]`
  - Nếu thiếu → throw ForbiddenException + log audit `ACCESS_DENIED`
- Tạo `src/common/decorators/require-permissions.decorator.ts`

**Output**: `rbac.guard.ts`, `require-permissions.decorator.ts`

---

## Step 3 — Permissions/Me Endpoint (BE)

**Các bước**:
- Thêm `GET /permissions/me` trả về `{ permissions: string[] }` dựa vào role của user hiện tại

**Output**: `GET /permissions/me` endpoint

---

## Step 4 — Permission-aware UI (FE)

**Các bước**:
- Tạo `src/hooks/usePermissions.ts`:
  - Fetch `GET /permissions/me` khi login
  - Lưu vào zustand store
- Tạo `src/components/shared/PermissionGate.tsx`:

```tsx
<PermissionGate permission="report.export">
  <ExportButton />
</PermissionGate>
```

- Áp dụng vào: Export button, Delete button, User management menu, Audit log menu

**Output**: `usePermissions.ts`, `PermissionGate.tsx`

---

## Checklist hoàn thành Plan 15

- [ ] `RBAC Guard` chặn đúng theo role
- [ ] `GET /permissions/me` trả đúng permissions
- [ ] FE ẩn/hiện UI element theo permission
- [ ] Log `ACCESS_DENIED` khi bị chặn

---
---

# Plan 16 — Audit Logs

**Mô tả**: Ghi log hành vi hệ thống, hiển thị trang audit logs cho Admin.

**Depends on**: Plan 15

> Tham khảo chi tiết: `audit-log.md`

---

## Step 1 — AuditLog Schema & Service (BE)

**Các bước**:
- Tạo schema theo `audit-log.md` Section 2
- Tạo `AuditService.logEvent()` với fail-open + redaction

**Output**: `audit-log.schema.ts`, `audit.service.ts`

---

## Step 2 — AuditContext Middleware (BE)

**Các bước**:
- Gắn `requestId`, `ipAddress`, `userAgent` vào mọi request
- Wire vào `AppModule`

**Output**: `audit-context.middleware.ts`

---

## Step 3 — Log các điểm quan trọng (BE)

**Các bước**: Gọi `auditService.logEvent()` tại:
- Auth: login, logout, failed login
- Resume: upload, delete
- AI: mọi action (score, summary, questions, jd-match, bulk)
- Candidate: update status, shortlist, reject, add note
- RBAC Guard: mọi 403

**Output**: Audit logs được ghi tại tất cả điểm nêu trong `audit-log.md` Section 3.1

---

## Step 4 — Audit Log Endpoints (BE)

```
GET  /audit-logs         → filter + pagination
POST /audit-logs/export  → export CSV
```

**Output**: 2 endpoints

---

## Step 5 — Audit Log Page (FE)

**Các bước**:
- Tạo `src/features/audit-log/pages/AuditLogPage.tsx`:
  - Filter: thời gian, eventType, action, actorId, resourceType
  - Bảng: createdAt, actor, action, resource, IP
  - Click row → modal chi tiết (before/after diff)
  - Export CSV button (chỉ hiện nếu có `audit-log.export` permission)

**Output**: `AuditLogPage.tsx`

---

## Checklist hoàn thành Plan 16

- [ ] Audit log ghi đủ theo checklist trong `audit-log.md` Section 8
- [ ] `GET /audit-logs` filter + paginate đúng
- [ ] Export CSV hoạt động
- [ ] FE hiển thị bảng + before/after diff
- [ ] Menu audit log ẩn với Viewer/Recruiter

---
---

# Plan 17 — Deploy

**Mô tả**: Build và deploy production cho cả FE và BE.

**Depends on**: Tất cả plans trước

---

## Step 1 — Chuẩn bị ENV Production

**Các bước**:
- Tạo `.env.production` cho BE với đầy đủ biến (không commit lên git)
- Tạo `.env.production` cho FE: `VITE_API_URL=https://api.yourdomain.com`
- Đảm bảo `JWT_SECRET` đủ mạnh (random 64 chars)
- Switch `AI_PROVIDER=openai` cho production

**Output**: `.env.production` files

---

## Step 2 — Dockerfile BE

**Các bước**:
- Tạo `backend/Dockerfile`:

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
RUN corepack enable
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile
COPY . .
RUN yarn build

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
EXPOSE 3001
CMD ["node", "dist/main"]
```

- Tạo `backend/.dockerignore`: `node_modules`, `.env`, `uploads/`

**Output**: `Dockerfile`, `.dockerignore`

---

## Step 3 — Build FE

**Các bước**:
- Chạy `yarn build` trong `frontend/`
- Kết quả: thư mục `dist/`
- Deploy `dist/` lên Vercel / Netlify / Nginx

**Output**: FE build thành công, không có lỗi TypeScript

---

## Step 4 — MongoDB Atlas

**Các bước**:
- Tạo cluster miễn phí trên MongoDB Atlas
- Whitelist IP của server BE
- Lấy connection string, update `MONGODB_URI` trong `.env.production`
- Tạo DB indexes:
  - `candidates`: `{ jobId: 1, score: -1 }`
  - `resumes`: `{ jobId: 1, candidateId: 1 }`
  - `audit_logs`: `{ createdAt: -1 }`, `{ actorId: 1 }`

**Output**: MongoDB Atlas connected, indexes tạo xong

---

## Step 5 — Smoke Test Production

**Các bước**:
- [ ] Đăng ký tài khoản mới
- [ ] Đăng nhập thành công
- [ ] Upload 1 CV PDF
- [ ] Chạy AI Score
- [ ] Kiểm tra audit log ghi đúng
- [ ] Export CSV candidates

**Output**: Tất cả smoke test pass

---

## Checklist hoàn thành Plan 17

- [ ] BE build Docker không lỗi, container chạy được
- [ ] FE build không lỗi TypeScript
- [ ] MongoDB Atlas kết nối thành công
- [ ] Smoke test 5 bước trên đều pass
- [ ] HTTPS được cấu hình (Let's Encrypt hoặc Vercel tự xử lý)
