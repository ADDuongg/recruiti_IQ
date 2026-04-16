# Multi-tenant & session — hướng dẫn FE (B2B SaaS)

Tài liệu này mô tả **luồng mới** sau khi BE áp dụng **tenant theo organization** (theo `docs/project_target.md`). Dùng cùng base URL và header auth như `api-contract-fe.md`; đây là **bổ sung / thay đổi hành vi**, không thay thế toàn bộ contract cũ.

---

## 1. Khái niệm

- Mỗi user sau đăng ký/đăng nhập gắn với **ít nhất một organization** (workspace).
- Mọi tài nguyên nghiệp vụ (job, resume/candidate theo job, bulk screening, báo cáo theo job, AI trên resume thuộc job…) được **scope theo `organizationId` trên server**, không tin ranh giới tenant từ client.
- `jobId` / `resumeId` chỉ là định danh kỹ thuật: **gọi sai org (resource của org khác) → `404`** (`not_found`), tránh lộ tồn tại resource.

---

## 2. JWT access token & refresh token

Payload (cả access và refresh) **bắt buộc** có:

| Claim            | Ý nghĩa |
|------------------|--------|
| `sub`            | User id |
| `role`           | RBAC global (SUPER_ADMIN, HR_MANAGER, …) |
| `organizationId` | Organization (tenant) hiện tại |

**Breaking change**: Token cũ **không có `organizationId`** sẽ bị **401** khi gọi API protected. FE cần **đăng nhập lại** (hoặc gọi `POST /auth/refresh` với refresh token hợp lệ — BE sẽ gắn org nếu thiếu).

---

## 3. Đăng ký / đăng nhập

### POST `/auth/register`

Body (thêm field tùy chọn):

```json
{
  "name": "Jane Doe",
  "email": "jane@acme.com",
  "password": "12345678",
  "workspaceName": "Acme Recruiting"
}
```

- `workspaceName`: optional — tên organization; nếu bỏ qua BE đặt mặc định dạng `{name}'s workspace`.

**Response 200** (mở rộng):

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
  },
  "organization": {
    "id": "<organizationId>",
    "name": "Acme Recruiting"
  }
}
```

### POST `/auth/login`

**Response 200** cùng cấu trúc: `accessToken`, `refreshToken`, `user`, **`organization`**.

### POST `/auth/refresh`

Như trước; access token mới luôn chứa đủ `organizationId` (resolve từ DB nếu refresh token cũ thiếu field này).

---

## 4. GET `/auth/me` (Auth required)

Trả về context đủ để hiển thị header / settings.

**Response 200** (ví dụ):

```json
{
  "user": {
    "_id": "<userId>",
    "name": "Jane Doe",
    "email": "jane@acme.com",
    "role": "RECRUITER",
    "isActive": true
  },
  "organization": {
    "id": "<organizationId>",
    "name": "Acme Recruiting"
  },
  "currentOrganizationId": "<organizationId>",
  "memberships": [
    {
      "organizationId": "<organizationId>",
      "role": "RECRUITER"
    }
  ]
}
```

- Hiện tại mỗi user thường có **một** membership; phase sau (đổi org trên UI) có thể dùng `memberships` + `currentOrganizationId`.
- Nếu JWT org không khớp membership → **403** `forbidden`.

---

## 5. Jobs — thay đổi contract

- **Không gửi `companyId`** khi tạo/sửa job; tenant lấy từ JWT.
- **GET `/jobs`**: chỉ trả job thuộc **`organizationId`** trong token (query `companyId` đã bỏ).
- Response job có thêm **`organizationId`** (và có thể còn `companyId` legacy `null`).

---

## 6. Candidates, resumes, bulk-screening, reports, AI

- Mọi endpoint có `jobId` / thao tác theo resume: server kiểm tra job thuộc org của token. Sai org → **404**.
- **GET `/reports/time-saved`**: chỉ đếm `ai_reports` **completed** gắn job thuộc org hiện tại (join qua `jobs.organizationId`).
- **Socket.IO bulk screening**: token trong `auth.token` hoặc `Authorization` phải là JWT **có `organizationId`**; join room bulk job chỉ OK nếu `bulk.jobId` thuộc org đó.

---

## 7. Gợi ý tích hợp FE

1. Sau login/register: lưu token; parse (hoặc tin response) **`organization`** để hiển thị tên workspace.
2. Gọi **`GET /auth/me`** sau khi app load để đồng bộ user + org.
3. Không truyền tenant id từ form để “lọc” — mọi list đã scope server-side.
4. Xử lý **401**: clear session, chuyển login; có thể thử refresh một lần nếu còn refresh token.

---

## 8. Acceptance (kiểm thử nhanh)

- Hai user hai org: dùng `jobId` của org B trong request (khi đã login user A) → **404** cho các API đã scope.
- User chỉ thấy job/candidate/resume/report của org mình.
