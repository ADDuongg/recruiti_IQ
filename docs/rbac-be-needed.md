## RBAC Admin UI — Backend APIs needed (for FE "Role permissions editor")

FE đã có màn `"/admin/rbac"` hiển thị permissions theo role dạng checkbox grid.

Để **Lưu thay đổi** permissions của 1 role template (giống UI), BE cần bổ sung API update.

### 1) Update permissions of a role template

- **Method**: `PATCH`
- **Path**: `/roles/:id/permissions`
- **Auth**: Bearer JWT
- **Permission** (BE guard): `role.assign` (hoặc permission mới: `role.edit` nếu tách riêng)

#### FE notes (để tránh gọi sai)

- `:id` là **roleId UUID** (lấy từ `GET /roles`).
- Request body `permissions` là **permission code** dạng `module.action` (ví dụ `candidate.view`) — không phải label hiển thị.
- Nếu permission code không tồn tại trong catalog → BE trả `400 Bad Request` (nên FE chỉ cho tick những permission từ `GET /permissions`).

#### Request body

```json
{
  "permissions": ["candidate.view", "job.view", "report.view"]
}
```

#### Response

```json
{
  "_id": "role-uuid",
  "slug": "HR_MANAGER",
  "permissions": ["candidate.view", "job.view", "report.view"]
}
```

#### Notes

- Nên validate:
  - `permissions` là array string
  - Mỗi permission phải tồn tại trong catalog
  - Không trùng lặp
- Có thể lựa chọn semantics:
  - **Replace-all**: body là danh sách cuối cùng (FE đang theo hướng này)
  - Hoặc **diff**: `{ add: [], remove: [] }` (FE có thể đổi sau nếu BE cần)

---

### Related: Assign role for a company member (existing API)

FE đang dùng API này trong màn admin members:

- **Method**: `POST`
- **Path**: `/companies/:id/users/:userId/assign-role`
- **Auth**: Bearer JWT
- **Permission** (BE guard): `role.assign`

#### FE notes (để tránh gọi sai)

- `:id` là **companyId UUID**
- `:userId` là **userId UUID** (không được là `undefined`)
- Body **bắt buộc** là roleId UUID:

```json
{
  "roleId": "role-uuid"
}
```

### 2) (Optional) Include permissions in `GET /roles`

Nếu BE trả `GET /roles` kèm `permissions`, FE có thể giảm 1 call khi chọn role.
Hiện FE đang dùng `GET /roles/:id` để lấy `permissions`.

