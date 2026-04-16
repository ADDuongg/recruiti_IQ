# RBAC (Permissions) — FE Integration Guide (v2)

Tài liệu này mô tả cách FE tích hợp RBAC/permissions với backend theo mô hình **Global role templates + per-company assignment**.

## 1) Khái niệm

- **Company**: Phase 1 dùng `organizations` ở DB (company == organization). API FE dùng route `/companies/*`.
- **Role**: template global (ví dụ `OWNER`, `HR_MANAGER`, …) và được **assign theo từng company** thông qua membership.
- **Permission**: chuỗi dạng `module.action` (ví dụ `candidate.view`) dùng để ẩn/hiện UI và được backend enforce bởi `PermissionsGuard`.

Backend source of truth (mới):

- Entities: `src/modules/roles/entities/role.entity.ts`, `src/modules/permissions/entities/permission.entity.ts`, `src/modules/rbac/entities/role-permission.entity.ts`
- Guard/decorator: `src/modules/rbac/guards/permissions.guard.ts`, `src/modules/rbac/decorators/permissions.decorator.ts`
- RBAC service: `src/modules/rbac/rbac.service.ts`

---

## 2) JWT payload (access token)

Khi login/refresh, BE cấp access token có payload (ví dụ):

```json
{
  "sub": "user-uuid",
  "email": "user@email.com",
  "companyId": "org-uuid",
  "organizationId": "org-uuid",
  "membershipId": "membership-uuid",
  "roleSlug": "HR_MANAGER"
}
```

> `organizationId` tồn tại để backward-compat; FE nên dùng `companyId`.

---

## 3) Permission list

Các permission codes được seed mặc định (string):

- `candidate.view`
- `candidate.edit`
- `candidate.delete`
- `candidate.note.create`

- `job.view`
- `job.create`
- `job.edit`
- `job.delete`

- `report.view`
- `report.export`

- `user.view`
- `user.invite`
- `user.manage`

- `role.view`
- `role.assign`

- `ai.screen.run`

- `company.settings.manage`

---

## 4) API: Get effective permissions of current user

### Endpoint

- **Method**: `GET`
- **Path**: `/permissions/me`
- **Auth**: Bearer JWT (giống các API protected khác)

### Response

```json
{
  "companyId": "org-uuid",
  "roleSlug": "HR_MANAGER",
  "permissions": [
    "candidate.view",
    "candidate.edit",
    "job.view"
  ]
}
```

### Notes

- API trả permission dựa trên **membership + role templates** trong DB.
- FE nên gọi endpoint này **ngay sau login** (hoặc khi app bootstrap nếu đã có access token).

---

## 5) Admin UI APIs (roles/permissions/members)

### Roles (global templates)

- `GET /roles` → trả danh sách roles (dropdown)
- `GET /roles/:id` → role detail + permissions

### Permissions (grouped)

- `GET /permissions` → trả permissions group theo `module`

### Company members (membership)

- `GET /companies/:id/users` → list members + current roles
- `POST /companies/:id/users/:userId/assign-role` body `{ "roleId": "uuid" }`
- `PATCH /companies/:id/users/:userId/status` body `{ "status": "active" | "inactive" }`
- `GET /companies/:id/users/:userId/permissions` → preview effective permissions

---

## 6) Backend enforcement (FE cần biết)

Một số endpoint đã được gắn permission (PermissionsGuard):

### Candidates

- `GET /candidates` → cần `candidate.view`
- `GET /candidates/metrics` → cần `candidate.view`
- `GET /candidates/:id` → cần `candidate.view`
- `PATCH /candidates/:id/status` → cần `candidate.edit`
- `POST /candidates/:id/notes` → cần `candidate.note.create`
- `DELETE /candidates/:id/notes/:noteId` → cần `candidate.note.create`

### Jobs

- `GET /jobs` → cần `job.view`
- `GET /jobs/:id` → cần `job.view`
- `POST /jobs` → cần `job.create`
- `PATCH /jobs/:id` → cần `job.edit`
- `DELETE /jobs/:id` → cần `job.delete`

### Reports

- `GET /reports/*` → cần `report.view`

### AI

- `POST /ai/*` → cần `ai.screen.run`

---

## 7) FE usage pattern (recommended)

### Fetch + store permissions

- Gọi `GET /permissions/me` sau khi login thành công.
- Lưu `permissions: string[]` vào store (ví dụ zustand) để dùng xuyên app.
- Nếu logout → clear permissions.

### PermissionGate (UI)

UI nên ẩn/disable các phần theo permission, ví dụ:

- Export report → `report.export`
- Create/Edit/Delete job → `job.create` / `job.edit` / `job.delete`
- Candidate status change → `candidate.edit`
- Candidate note create/delete → `candidate.note.create`
- Roles UI (dropdown, assign) → `role.view` / `role.assign`
- Members UI → `user.view` / `user.manage`
- AI actions → `ai.screen.run`

---

## 8) Error handling

Nếu user không có quyền:

- Backend trả **HTTP 403 Forbidden**
- Đồng thời backend ghi audit log:
  - `eventType = ACCESS_DENIED`
  - `action = RBAC_DENIED`

FE nên:

- Ẩn UI theo permission để hạn chế 403.
- Nếu vẫn nhận 403 (token cũ, role đổi, v.v.) → show message “Bạn không có quyền thực hiện thao tác này” và giữ UI state an toàn.

