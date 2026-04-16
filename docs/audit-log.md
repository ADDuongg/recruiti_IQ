# Audit Logs — AI CV Screening Dashboard

Tài liệu mô tả thiết kế và triển khai hệ thống **audit logs** cho dự án **AI CV Screening Dashboard** với kiến trúc **React (FE)** + **NestJS (BE)** + **OpenAI / Ollama (AI Layer)**.

---

## 1. Mục tiêu & Nguyên tắc

- **Truy vết hành vi**: Ghi lại ai làm gì, với tài nguyên nào, vào lúc nào — đặc biệt với các thao tác liên quan đến CV, ứng viên, AI reports, và quyền hạn.
- **Fail-open**: Lỗi audit log **không được** gây ảnh hưởng đến luồng nghiệp vụ chính (upload CV, AI scoring, ...). Chỉ ghi lỗi nội bộ.
- **Redact dữ liệu nhạy cảm**: Không lưu password, token, API key, refresh token dưới dạng plaintext.
- **Backend là nguồn sự thật**: NestJS chịu trách nhiệm ghi audit log; React FE chỉ hiển thị và filter.
- **Có thể truy vấn & export**: Phục vụ HR Manager, Super Admin kiểm tra hoạt động hệ thống.

---

## 2. Data Model

### 2.1 Fields tối thiểu

```typescript
// audit-log.schema.ts
export interface AuditLog {
  // Định danh
  id: string;
  eventType: AuditEventType;       // Nhóm sự kiện (AUTH, CRUD, ACCESS, AI_ACTION, ...)
  action: AuditAction;             // Hành động cụ thể (USER_LOGIN, UPLOAD_CV, RUN_AI_SCORE, ...)

  // Actor & Target
  actorId: string;                 // userId thực hiện hành động
  actorRole: RBACRole;             // Role tại thời điểm thực hiện (RECRUITER, HR_MANAGER, ...)
  targetUserId?: string;           // userId bị ảnh hưởng (nếu có)

  // Resource
  resourceType: ResourceType;      // User | Job | Candidate | Resume | AIReport | Shortlist
  resourceId?: string;             // ID của tài nguyên bị tác động

  // HTTP Context
  httpMethod?: string;             // GET | POST | PATCH | DELETE
  requestPath?: string;            // /candidates/123/score
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;              // x-request-id hoặc traceId để debug

  // Data
  changedData?: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
  };
  metadata?: Record<string, unknown>;
  reason?: string;                 // Lý do từ chối, lý do fail

  // Thời gian
  createdAt: Date;
}
```

### 2.2 Enums & Types

```typescript
// Nhóm sự kiện
export enum AuditEventType {
  AUTH        = 'AUTH',
  CRUD        = 'CRUD',
  ACCESS      = 'ACCESS',
  ACCESS_DENIED = 'ACCESS_DENIED',
  AI_ACTION   = 'AI_ACTION',
  EXPORT      = 'EXPORT',
}

// Hành động cụ thể — theo từng module của dự án
export enum AuditAction {
  // Auth
  USER_LOGIN                 = 'USER_LOGIN',
  USER_LOGOUT                = 'USER_LOGOUT',
  USER_FAILED_LOGIN          = 'USER_FAILED_LOGIN',
  PASSWORD_CHANGED           = 'PASSWORD_CHANGED',
  ACCOUNT_LOCKED             = 'ACCOUNT_LOCKED',

  // Candidate & Resume
  UPLOAD_CV                  = 'UPLOAD_CV',
  DELETE_CV                  = 'DELETE_CV',
  VIEW_CANDIDATE             = 'VIEW_CANDIDATE',
  UPDATE_CANDIDATE_STATUS    = 'UPDATE_CANDIDATE_STATUS',
  ADD_CANDIDATE_NOTE         = 'ADD_CANDIDATE_NOTE',
  SHORTLIST_CANDIDATE        = 'SHORTLIST_CANDIDATE',
  REJECT_CANDIDATE           = 'REJECT_CANDIDATE',

  // AI Actions
  RUN_AI_SCORE               = 'RUN_AI_SCORE',
  RUN_AI_SUMMARY             = 'RUN_AI_SUMMARY',
  GENERATE_INTERVIEW_QUESTIONS = 'GENERATE_INTERVIEW_QUESTIONS',
  RUN_JD_MATCHING            = 'RUN_JD_MATCHING',
  RUN_BULK_SCREENING         = 'RUN_BULK_SCREENING',

  // Job
  CREATE_JOB                 = 'CREATE_JOB',
  UPDATE_JOB                 = 'UPDATE_JOB',
  DELETE_JOB                 = 'DELETE_JOB',

  // User Management
  CREATE_USER                = 'CREATE_USER',
  UPDATE_USER_ROLE           = 'UPDATE_USER_ROLE',
  DELETE_USER                = 'DELETE_USER',

  // Access & Export
  VIEW_AUDIT_LOG             = 'VIEW_AUDIT_LOG',
  EXPORT_AUDIT_LOG           = 'EXPORT_AUDIT_LOG',
  EXPORT_CANDIDATES          = 'EXPORT_CANDIDATES',

  // RBAC
  RBAC_DENIED                = 'RBAC_DENIED',
}

// Resource Types — theo DB collections của dự án
export enum ResourceType {
  USER        = 'User',
  JOB         = 'Job',
  CANDIDATE   = 'Candidate',
  RESUME      = 'Resume',
  AI_REPORT   = 'AIReport',
  SHORTLIST   = 'Shortlist',
  AUDIT_LOG   = 'AuditLog',
  COMPANY     = 'Company',
}

// RBAC Roles
export enum RBACRole {
  SUPER_ADMIN    = 'SUPER_ADMIN',
  HR_MANAGER     = 'HR_MANAGER',
  RECRUITER      = 'RECRUITER',
  HIRING_MANAGER = 'HIRING_MANAGER',
  VIEWER         = 'VIEWER',
}
```

---

## 3. NestJS Backend — Triển khai

### 3.1 Những điểm bắt buộc phải log

| Module | Hành động cần log |
|---|---|
| **Auth** | Login, Logout, Failed Login, Đổi mật khẩu |
| **CV Upload** | Upload CV (1 file hoặc bulk), Xóa CV |
| **AI Actions** | Chấm điểm, Tóm tắt, Sinh câu hỏi, JD Matching, Bulk Screening |
| **Candidate** | Cập nhật status, Shortlist, Reject, Thêm note |
| **Job** | Tạo, sửa, xóa job opening |
| **User/RBAC** | Tạo user, đổi role, xóa user |
| **Access nhạy cảm** | Xem audit logs, Export dữ liệu |
| **RBAC Denial** | Mọi 403 do thiếu permission |

### 3.2 Kiến trúc triển khai

```
NestJS Request Flow
─────────────────────────────────────────────────────────
 Request → [Middleware: set requestId + ip + ua]
         → [AuthGuard: gắn actorId + actorRole]
         → [RBACGuard: check permission → nếu fail → log ACCESS_DENIED]
         → [Controller]
         → [Service: xử lý business logic]
         → [AuditService.logEvent(...)]  ← gọi sau khi thao tác thành công
         → Response
```

```typescript
// audit.service.ts
@Injectable()
export class AuditService {
  constructor(
    @InjectModel(AuditLog.name) private auditModel: Model<AuditLog>,
    private readonly logger: Logger,
  ) {}

  async logEvent(dto: CreateAuditLogInput): Promise<void> {
    try {
      const redacted = this.redact(dto);
      await this.auditModel.create(redacted);
    } catch (err) {
      // Fail-open: không throw lỗi ra ngoài
      this.logger.error('AuditService.logEvent failed', err);
    }
  }

  private redact(dto: CreateAuditLogInput): CreateAuditLogInput {
    const SENSITIVE_KEYS = ['password', 'token', 'accessToken', 'refreshToken',
                            'apiKey', 'secret', 'otp', 'authorization'];
    const clean = JSON.parse(JSON.stringify(dto));
    const sanitize = (obj: Record<string, unknown>) => {
      for (const key of Object.keys(obj)) {
        if (SENSITIVE_KEYS.some(k => key.toLowerCase().includes(k))) {
          obj[key] = 'REDACTED';
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
          sanitize(obj[key] as Record<string, unknown>);
        }
      }
    };
    if (clean.changedData) sanitize(clean.changedData);
    if (clean.metadata) sanitize(clean.metadata);
    return clean;
  }
}
```

### 3.3 Request Context

```typescript
// audit-context.middleware.ts
@Injectable()
export class AuditContextMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    req['requestId'] = req.headers['x-request-id'] ?? randomUUID();
    req['ipAddress'] = req.ip;
    req['userAgent'] = req.headers['user-agent'];
    next();
  }
}
```

### 3.4 Log RBAC Denial (403)

```typescript
// rbac.guard.ts — khi từ chối truy cập
await this.auditService.logEvent({
  eventType: AuditEventType.ACCESS_DENIED,
  action: AuditAction.RBAC_DENIED,
  actorId: user.id,
  actorRole: user.role,
  resourceType: ResourceType.CANDIDATE,   // xác định nếu có
  httpMethod: req.method,
  requestPath: req.path,
  requestId: req['requestId'],
  ipAddress: req['ipAddress'],
  metadata: {
    requiredPermissions: ['candidate.edit'],
    route: req.path,
    method: req.method,
  },
  reason: 'missing_permission: candidate.edit',
});
```

### 3.5 Log CRUD — Pattern Before/After

```typescript
// candidate.service.ts — ví dụ update status
async updateStatus(candidateId: string, newStatus: string, actor: User) {
  const before = await this.candidateModel.findById(candidateId);

  const updated = await this.candidateModel.findByIdAndUpdate(
    candidateId,
    { status: newStatus },
    { new: true }
  );

  await this.auditService.logEvent({
    eventType: AuditEventType.CRUD,
    action: AuditAction.UPDATE_CANDIDATE_STATUS,
    actorId: actor.id,
    actorRole: actor.role,
    resourceType: ResourceType.CANDIDATE,
    resourceId: candidateId,
    changedData: {
      before: { status: before.status },
      after:  { status: updated.status },
    },
  });

  return updated;
}
```

### 3.6 Log AI Actions

```typescript
// ai-scoring.service.ts
async scoreCandidate(resumeId: string, jobId: string, actor: User) {
  const result = await this.aiProvider.score(resumeId, jobId);

  await this.auditService.logEvent({
    eventType: AuditEventType.AI_ACTION,
    action: AuditAction.RUN_AI_SCORE,
    actorId: actor.id,
    actorRole: actor.role,
    resourceType: ResourceType.RESUME,
    resourceId: resumeId,
    metadata: {
      jobId,
      score: result.score,
      provider: 'openai',          // hoặc 'ollama'
      model: 'gpt-4o-mini',
    },
  });

  return result;
}
```

### 3.7 Log Bulk Screening

```typescript
// bulk-screening.service.ts
async runBulkScreening(jobId: string, resumeIds: string[], actor: User) {
  const results = await this.aiProvider.bulkScore(resumeIds, jobId);

  await this.auditService.logEvent({
    eventType: AuditEventType.AI_ACTION,
    action: AuditAction.RUN_BULK_SCREENING,
    actorId: actor.id,
    actorRole: actor.role,
    resourceType: ResourceType.JOB,
    resourceId: jobId,
    metadata: {
      totalCVs: resumeIds.length,
      provider: 'openai',
    },
  });

  return results;
}
```

---

## 4. Redaction — Dữ liệu nhạy cảm

### 4.1 Nguyên tắc

- **Không bao giờ** lưu plaintext: password, token, apiKey, refreshToken, OTP, cookie, authorization header.
- Nếu cần debug: lưu hash, last4 ký tự, hoặc `"REDACTED"`.
- Áp dụng redact **trước khi** `AuditService` ghi DB.
- Áp dụng cho cả `changedData` và `metadata`.

### 4.2 Các field cần redact

```
password, confirmPassword, currentPassword, newPassword
accessToken, refreshToken, token, resetToken, verifyToken
apiKey, apiSecret, secret, privateKey
otp, otpCode, verificationCode
authorization, cookie, x-api-key
```

---

## 5. API Contracts (NestJS)

### 5.1 Query audit logs

```
GET /audit-logs
  ?from=2024-01-01
  &to=2024-12-31
  &eventType=AI_ACTION
  &action=RUN_AI_SCORE
  &actorId=user_abc
  &resourceType=Resume
  &resourceId=resume_xyz
  &q=nguyen
  &page=1
  &pageSize=20
```

Response:
```json
{
  "items": [...],
  "page": 1,
  "pageSize": 20,
  "total": 350
}
```

### 5.2 Export audit logs

```
POST /audit-logs/export
Body: { from, to, eventType, actorId, resourceType }
Response: CSV file hoặc { jobId } nếu dữ liệu lớn
```

> Ghi thêm 1 event `EXPORT_AUDIT_LOG` khi gọi endpoint này.

### 5.3 Permissions (phục vụ FE gating)

```
GET /permissions/me
Response: { permissions: ['audit-log.view', 'audit-log.export', ...] }
```

---

## 6. RBAC Permissions cho Audit Log

| Role | Xem logs | Export logs | Xem RBAC Denials | Xem AI Actions |
|---|---|---|---|---|
| Super Admin | ✅ | ✅ | ✅ | ✅ |
| HR Manager | ✅ | ✅ | ✅ | ✅ |
| Recruiter | ✅ | ❌ | ❌ | ✅ |
| Hiring Manager | ✅ | ❌ | ❌ | ✅ |
| Viewer | ❌ | ❌ | ❌ | ❌ |

Permissions code:
```
audit-log.view
audit-log.export
audit-log.view-denials
```

---

## 7. React Frontend — Hiển thị Audit Logs

### 7.1 Trang Audit Logs (`/audit-logs`)

Components cần có:
- **Filter bar**: thời gian, eventType, action, actorId, resourceType
- **Search**: theo resourceId, requestPath, actorId
- **Sortable table**: createdAt, actor, action, resource, IP
- **Pagination**: page + pageSize
- **Export button**: chỉ hiển thị nếu có `audit-log.export` permission

### 7.2 Candidate Detail Page — AI Actions History

Trong trang chi tiết ứng viên, hiển thị tab **"AI Activity"** gồm:
- Lần chạy AI Score gần nhất (score + provider + model)
- Lịch sử generate interview questions
- Lịch sử JD matching

### 7.3 Render Before/After Diff

```tsx
// AuditChangedData.tsx
function AuditChangedData({ changedData }: { changedData?: AuditLog['changedData'] }) {
  if (!changedData?.before && !changedData?.after) return null;
  return (
    <div className="diff-view">
      {changedData.before && (
        <div className="before">
          <span className="label">Before</span>
          <pre>{JSON.stringify(changedData.before, null, 2)}</pre>
        </div>
      )}
      {changedData.after && (
        <div className="after">
          <span className="label">After</span>
          <pre>{JSON.stringify(changedData.after, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
```

### 7.4 Permission-aware UI

```tsx
// Ẩn menu và nút export nếu thiếu quyền
const { permissions } = usePermissions();

{permissions.includes('audit-log.view') && (
  <NavItem href="/audit-logs">Audit Logs</NavItem>
)}

{permissions.includes('audit-log.export') && (
  <Button onClick={handleExport}>Export CSV</Button>
)}
```

### 7.5 Xử lý lỗi

- `401` → Redirect đến trang Login
- `403` → Hiển thị "Bạn không có quyền xem trang này" + permission code gợi ý

---

## 8. Checklist Triển khai

### Backend (NestJS)

- [ ] `AuditContextMiddleware` gắn `requestId`, `ipAddress`, `userAgent` vào request
- [ ] `AuditService.logEvent()` có fail-open + redaction
- [ ] Auth endpoints: login, logout, failed login, đổi mật khẩu
- [ ] CV Upload: single và bulk upload
- [ ] AI Actions: score, summary, interview questions, JD matching, bulk screening
- [ ] Candidate CRUD: update status, shortlist, reject, add note
- [ ] Job CRUD: create, update, delete
- [ ] User/Role management: create user, update role, delete user
- [ ] RBAC Guard log `ACCESS_DENIED` khi 403
- [ ] Export endpoints log `EXPORT_CANDIDATES` / `EXPORT_AUDIT_LOG`
- [ ] View audit log endpoint log `VIEW_AUDIT_LOG`
- [ ] `GET /audit-logs` hỗ trợ filter + pagination
- [ ] `POST /audit-logs/export` trả file CSV
- [ ] Redact toàn bộ sensitive fields trước khi lưu

### Frontend (React)

- [ ] Trang `/audit-logs` với filter, search, pagination
- [ ] Hiển thị diff `before/after` trong detail view
- [ ] Tab "AI Activity" trong Candidate Detail Page
- [ ] Ẩn/disable menu + export theo permission
- [ ] Xử lý lỗi 401 (redirect login) và 403 (hiển thị thiếu quyền)

---

## 9. Tham chiếu trong dự án

```
src/
├── modules/
│   └── audit-log/
│       ├── audit-log.module.ts
│       ├── audit-log.service.ts       ← AuditService (logEvent + redact)
│       ├── audit-log.controller.ts    ← GET /audit-logs, POST /audit-logs/export
│       ├── audit-log.schema.ts        ← Mongoose schema / TypeORM entity
│       └── dto/
│           └── create-audit-log.dto.ts
├── common/
│   ├── middleware/
│   │   └── audit-context.middleware.ts
│   └── enums/
│       ├── audit-event-type.enum.ts
│       ├── audit-action.enum.ts
│       └── resource-type.enum.ts
```

```
Database Collections (MongoDB):
├── audit_logs          ← Collection chính lưu toàn bộ log
├── users               ← Join khi cần hiển thị actor name/email
├── candidates          ← resourceId tham chiếu
├── resumes             ← resourceId tham chiếu
└── jobs                ← resourceId tham chiếu
```
