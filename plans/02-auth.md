# Plan 02 — Auth

**Mô tả**: Đăng ký, đăng nhập, JWT access + refresh token, bảo vệ route.

**Depends on**: Plan 01

---

## Step 1 — User Schema (BE)

**Mô tả**: Tạo Mongoose schema cho collection `users`.

**Input**: MongoDB đã kết nối

**Các bước**:
- Tạo `src/modules/users/schemas/user.schema.ts`:

```typescript
@Schema({ timestamps: true })
export class User {
  @Prop({ required: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true })
  email: string;

  @Prop({ required: true, select: false })
  password: string;

  @Prop({ enum: RBACRole, default: RBACRole.RECRUITER })
  role: RBACRole;

  @Prop({ default: true })
  isActive: boolean;

  @Prop()
  companyId?: string;
}
```

**Output**: `user.schema.ts`

---

## Step 2 — Auth DTOs (BE)

**Mô tả**: Tạo DTO validate input cho register và login.

**Input**: `class-validator` đã cài

**Các bước**:
- Tạo `src/modules/auth/dto/register.dto.ts`:

```typescript
export class RegisterDto {
  @IsString() @IsNotEmpty() name: string;
  @IsEmail() email: string;
  @IsString() @MinLength(6) password: string;
}
```

- Tạo `src/modules/auth/dto/login.dto.ts`:

```typescript
export class LoginDto {
  @IsEmail() email: string;
  @IsString() @IsNotEmpty() password: string;
}
```

**Output**: `register.dto.ts`, `login.dto.ts`

---

## Step 3 — Auth Service (BE)

**Mô tả**: Logic đăng ký, đăng nhập, hash password, ký JWT.

**Input**: User schema, DTOs, `bcryptjs`, `@nestjs/jwt`

**Các bước**:
- Tạo `src/modules/auth/auth.service.ts` với các method:
  - `register(dto)`: hash password → lưu user → trả `{ accessToken, refreshToken }`
  - `login(dto)`: tìm user theo email → so sánh password → trả tokens
  - `generateTokens(userId, role)`: ký access token (7d) + refresh token (30d)
  - `refreshToken(token)`: verify refresh token → trả access token mới

**Output**: `auth.service.ts`

---

## Step 4 — Auth Controller (BE)

**Mô tả**: Expose các endpoint auth.

**Input**: `AuthService` đã tạo

**Các bước**:
- Tạo `src/modules/auth/auth.controller.ts`:

```
POST /auth/register   → RegisterDto → { accessToken, refreshToken, user }
POST /auth/login      → LoginDto   → { accessToken, refreshToken, user }
POST /auth/refresh    → { refreshToken } → { accessToken }
POST /auth/logout     → (auth required) → { success: true }
GET  /auth/me         → (auth required) → User object
```

**Output**: `auth.controller.ts`, endpoints hoạt động

---

## Step 5 — JWT Guard (BE)

**Mô tả**: Guard bảo vệ route yêu cầu đăng nhập.

**Input**: `@nestjs/jwt`, `@nestjs/passport`

**Các bước**:
- Tạo `src/common/guards/jwt-auth.guard.ts`
- Tạo `src/common/decorators/current-user.decorator.ts` để lấy user từ request
- Thêm decorator `@Public()` cho các route không cần auth (register, login)

**Output**: `jwt-auth.guard.ts`, `current-user.decorator.ts`, `public.decorator.ts`

---

## Step 6 — Auth Pages (FE)

**Mô tả**: Trang Login và Register.

**Input**: axios instance, react-hook-form, zod, react-router-dom

**Các bước**:
- Tạo `src/features/auth/pages/LoginPage.tsx`:
  - Form: email + password
  - Submit → `POST /auth/login` → lưu token vào localStorage → redirect `/dashboard`
  - Hiển thị lỗi nếu sai credentials

- Tạo `src/features/auth/pages/RegisterPage.tsx`:
  - Form: name + email + password
  - Submit → `POST /auth/register` → redirect `/login`

**Output**: `LoginPage.tsx`, `RegisterPage.tsx`

---

## Step 7 — Auth State & Protected Routes (FE)

**Mô tả**: Quản lý trạng thái auth và bảo vệ route cần đăng nhập.

**Input**: zustand, react-router-dom

**Các bước**:
- Tạo `src/store/auth.store.ts` (zustand):

```typescript
interface AuthStore {
  user: User | null;
  accessToken: string | null;
  setAuth: (user: User, token: string) => void;
  logout: () => void;
}
```

- Tạo `src/components/shared/ProtectedRoute.tsx`:
  - Kiểm tra token trong store
  - Nếu không có → redirect `/login`

- Tạo `src/routes/index.tsx`:
  - `/login` → LoginPage (public)
  - `/register` → RegisterPage (public)
  - `/dashboard/*` → ProtectedRoute bọc ngoài

**Output**: `auth.store.ts`, `ProtectedRoute.tsx`, `routes/index.tsx`

---

## Checklist hoàn thành Plan 02

- [ ] `POST /auth/register` tạo user mới, hash password
- [ ] `POST /auth/login` trả access + refresh token
- [ ] `GET /auth/me` trả thông tin user (yêu cầu JWT)
- [ ] Route không có token bị chặn bởi `JwtAuthGuard`
- [ ] FE Login form hoạt động, lưu token, redirect dashboard
- [ ] FE Register form hoạt động
- [ ] Route `/dashboard` redirect về `/login` nếu chưa đăng nhập
