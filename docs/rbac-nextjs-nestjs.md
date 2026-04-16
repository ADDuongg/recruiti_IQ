# RBAC (Role-Based Access Control) — Next.js FE + NestJS BE

Tài liệu này mô tả RBAC theo kiến trúc **Next.js (Frontend)** và **NestJS (Backend)**, theo hướng **ngắn gọn nhưng đầy đủ**: data model, cách tính quyền, cách bảo vệ API bằng Guard, cách FE đồng bộ quyền để ẩn/hiện UI, và checklist triển khai.

---

## 1. Mục tiêu & nguyên tắc

- **Backend là nguồn sự thật**: mọi API/operation nhạy cảm phải kiểm quyền ở **BE**.
- **Frontend chỉ phục vụ UX**: ẩn/hiện menu/nút theo quyền để giảm “click rồi bị 403”, nhưng **không** coi FE là lớp bảo mật.
- **Deny ưu tiên cao nhất**: khi có xung đột cùng permission code thì **DENY thắng GRANT**.
- **Đơn vị quyền**: dùng **permission codes** dạng `{module}.{action}` (ví dụ `leads.view`, `leads.edit`, `settings.manage_roles`).

---

## 2. Data model RBAC (gợi ý)

### 2.1 Entities

- `User`: `id`, `roleId`, (tuỳ chọn: `teamId`, `status`, ...)
- `Role`: `id`, `name`, `isSystem`, `active`
- `Permission`: `id`, `code` (unique), `name`, `category`, `active`
- `RolePermission`: mapping many-to-many `roleId` ↔ `permissionId`
- `UserPermissionOverride` (tuỳ chọn nhưng rất hữu ích):
  - `userId`, `permissionId`, `effect = GRANT | DENY`, `expiresAt?`, `reason?`

### 2.2 Effective permissions

\[
\text{effective} = (\text{rolePermissions} \cup \text{grants}) \setminus \text{denials}
\]

Trong đó:

- `rolePermissions`: tập permission codes từ role
- `grants/denials`: tập override theo user (lọc `expiresAt` nếu có)

---

## 3. Kiến trúc kiểm quyền ở NestJS (BE)

### 3.1 Layers chuẩn

- **Auth**: xác thực (JWT/session/API key) → gắn `request.user` (vd: `{ userId, roleId, ... }`)
- **RBAC**: authorization (permissions) → quyết định allow/deny cho từng request
- **Business**: service/use-case chỉ chạy khi đã pass authorization

### 3.2 Decorator + Guard (khuyến nghị)

- `@Permissions(...codes)` gắn metadata lên controller/method
- `PermissionsGuard` đọc metadata + quyền hiệu dụng của user → cho phép hoặc throw `ForbiddenException`

Ví dụ (rút gọn):

```ts
// permissions.decorator.ts
import { SetMetadata } from '@nestjs/common';
export const PERMISSIONS_KEY = 'permissions';
export const Permissions = (...codes: string[]) =>
  SetMetadata(PERMISSIONS_KEY, codes);
```

```ts
// permissions.guard.ts
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from './permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    // inject PermissionService (compute effective permissions)
  ) {}

  async canActivate(ctx: ExecutionContext) {
    const required =
      this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
        ctx.getHandler(),
        ctx.getClass(),
      ]) ?? [];

    if (required.length === 0) return true;

    const req = ctx.switchToHttp().getRequest();
    const user = req.user as { userId: string } | undefined;
    if (!user?.userId) return false; // hoặc throw UnauthorizedException tuỳ AuthGuard

    // effective = PermissionService.getEffectivePermissions(user.userId)
    // allow = required.every(code => effective.has(code)) (hoặc any tuỳ policy)
    const allow = true; // placeholder

    if (!allow) {
      throw new ForbiddenException('Forbidden');
    }
    return true;
  }
}
```

```ts
// leads.controller.ts
import { Controller, Get, UseGuards } from '@nestjs/common';
import { Permissions } from '../rbac/permissions.decorator';
import { PermissionsGuard } from '../rbac/permissions.guard';

@Controller('leads')
@UseGuards(PermissionsGuard)
export class LeadsController {
  @Get()
  @Permissions('leads.view')
  listLeads() {
    return { items: [] };
  }
}
```

Gợi ý: thường sẽ dùng `@UseGuards(AuthGuard, PermissionsGuard)` hoặc global guard, để đảm bảo đã auth trước khi authorize.

### 3.3 Resource-level (row-level) access (tuỳ domain)

Khi permission có scope theo bản ghi (ví dụ lead chỉ xem được nếu assigned), có 2 cách phổ biến:

- **Cách A (khuyến nghị cho HTTP)**: Guard/Interceptor chỉ check permission code “thô”, còn row-level check nằm trong service/repository theo truy vấn (lọc WHERE).
- **Cách B**: mở rộng `@Permissions('leads.view')` thành `@Permissions({ code: 'leads.view', resource: 'Lead' })` và Guard gọi `policy.canAccess(user, leadId)`.

Mấu chốt: **không bao giờ trả dữ liệu “lố quyền”** rồi mới lọc ở FE.

### 3.4 Audit & logging (khuyến nghị)

- Log các event quan trọng:
  - **Permission denial** (403): `who`, `requiredPermissions`, `route`, `ip`, `userAgent`
  - **CUD operations**: ghi audit trail (before/after) cho entity nhạy cảm
- Triển khai bằng interceptor/middleware hoặc gọi audit service ngay sau thao tác.

---

## 4. FE Next.js: đồng bộ quyền & ẩn/hiện UI

### 4.1 Endpoint “me permissions”

BE cung cấp endpoint dạng:

- `GET /auth/me` hoặc `GET /permissions/me`
- Response gợi ý:

```json
{
  "userId": "usr_123",
  "roleId": "role_sales",
  "roleName": "Sales",
  "permissions": ["leads.view", "leads.edit"],
  "overrides": { "grants": [], "denials": ["leads.delete"] }
}
```

### 4.2 FE patterns (App Router)

- **Server Components**:
  - Có thể gọi BE ngay trên server (bằng access token trong cookie) để gate page.
  - Nếu không đủ quyền → render trang AccessDenied hoặc redirect.
- **Client Components**:
  - Dùng hook (TanStack Query/SWR) fetch `permissions/me` để:
    - Ẩn menu/nút
    - Disable actions
    - Hiển thị tooltip “bạn thiếu quyền X”

Gợi ý tạo util:

- `hasPermission(effective, code)` (deny > grant > permissions list)
- `PermissionGate` component (render children nếu đủ quyền)

### 4.3 FE “full động” theo quyền (UI tự cấu hình)

FE có thể render UI **hoàn toàn động** dựa trên `permissions/me` (không chỉ ẩn/hiện 1 nút), ví dụ:

- **Điều hướng**: dựng danh sách sidebar/menu theo permission (module nào có `*.view` mới hiện).
- **Route-level UX**: nếu thiếu quyền, thay vì link tới page rồi 403, có thể ẩn link hoặc chuyển sang trang AccessDenied.
- **Table/Actions**:
  - Thêm/bớt cột “Hành động” tuỳ `*.edit`, `*.delete`
  - Disable nút theo quyền và hiển thị lý do
- **Form**:
  - Disable toàn bộ form nếu chỉ có `*.view` mà không có `*.edit`
  - Ẩn/khóa một số field theo permission (field-level UX)

Pattern khuyến nghị: build **UI config** (menu schema / page actions / columns) từ permissions:

- Tạo hàm `buildUiCapabilities(effectivePermissions)` trả về object như:
  - `canViewLeads`, `canEditLeads`, `canDeleteLeads`, `canManageRoles`, ...
- UI chỉ dùng “capabilities” này để render/disable, giúp code dễ đọc và tránh check permission rải rác.

**Lưu ý quan trọng**:

- UI full động chỉ là **trải nghiệm**; BE vẫn phải enforce đủ bằng Guard/service.
- Khi đổi role/override, cần refetch `permissions/me` để UI cập nhật (tránh “menu cũ” do cache).

### 4.3 Lưu ý bảo mật khi FE gọi BE

- FE có thể bị “bypass” bằng cách gọi API trực tiếp → BE phải luôn trả 401/403 đúng chuẩn.
- Tránh hardcode role name ở FE; luôn dựa vào permission codes để nhất quán.

---

## 5. End-to-end flow (tóm tắt)

```
[Next.js UI]
   │ (fetch permissions/me for UX)
   ▼
[User clicks action]
   │
   ▼
[NestJS API]
   ├─ AuthGuard (JWT/session/api-key) → request.user
   └─ PermissionsGuard (RBAC) → 403 nếu thiếu quyền
          │
          ▼
     Business service (row-level checks / DB query scope)
```

---

## 6. Checklist khi thêm feature mới

- **Định nghĩa permission codes** theo module/action (vd: `deals.view`, `deals.create`, `deals.delete`).
- **Seed DB** (Permission/RolePermission) + cập nhật role mặc định.
- **BE**:
  - Gắn `@Permissions(...)` lên routes tương ứng
  - Đảm bảo `PermissionsGuard` dùng effective permissions (role + override)
  - Nếu có row-level: scope query hoặc policy check rõ ràng
  - Log denial + audit CUD
- **FE**:
  - Fetch `permissions/me` (server hoặc client)
  - Ẩn/disable UI theo permission codes
  - Khi nhận 403: hiển thị message thân thiện + gợi ý quyền cần có

---

## 7. Gợi ý mở rộng

- **Multi-tenant**: thêm `tenantId` vào user & permission scope; enforce ở mọi query.
- **Permission groups**: nhóm quyền theo “capability” để quản trị UI dễ hơn.
- **Caching**:
  - BE cache effective permissions theo user (Redis) và invalidation khi đổi role/override.
  - FE cache query theo user và refetch sau khi đổi quyền.

