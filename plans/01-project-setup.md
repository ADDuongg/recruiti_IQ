# Plan 01 — Project Setup

**Mô tả**: Khởi tạo toàn bộ cấu trúc project (monorepo hoặc 2 repo riêng), cài dependencies, cấu hình env, kết nối DB.

**Depends on**: —

---

## Step 1 — Khởi tạo BE (NestJS)

**Mô tả**: Tạo project NestJS với cấu trúc module chuẩn.

**Input**: Node.js >= 18, Yarn

**Các bước**:
- Chạy `nest new backend --package-manager yarn`
- Hoặc `nest new backend` rồi chọn **yarn** khi CLI hỏi
- Xóa `app.controller.spec.ts`, `app.service.ts` mặc định nếu không dùng
- Cài thêm: `@nestjs/config`, `@nestjs/mongoose`, `mongoose`, `@nestjs/jwt`, `bcryptjs`, `class-validator`, `class-transformer`, `multer`, `@types/multer`

**Output**:
```
backend/
├── src/
│   ├── app.module.ts
│   └── main.ts
├── .env.example
└── package.json
```

---

## Step 2 — Cấu trúc thư mục BE

**Mô tả**: Tổ chức thư mục theo module, tránh để code lẫn lộn.

**Input**: Project NestJS đã tạo ở Step 1

**Các bước**:
- Tạo các thư mục sau trong `src/`:

```
src/
├── modules/
│   ├── auth/
│   ├── users/
│   ├── jobs/
│   ├── candidates/
│   ├── resumes/
│   ├── ai/
│   ├── audit-log/
│   └── reports/
├── common/
│   ├── decorators/
│   ├── guards/
│   ├── middleware/
│   ├── interceptors/
│   ├── filters/
│   ├── enums/
│   └── types/
├── config/
│   └── configuration.ts
└── database/
    └── database.module.ts
```

**Output**: Cấu trúc thư mục trống đã tạo đủ

---

## Step 3 — Cấu hình ENV (BE)

**Mô tả**: Tạo file `.env` và load config toàn cục qua `@nestjs/config`.

**Input**: Step 1 xong

**Các bước**:
- Tạo `.env.example`:

```env
# App
PORT=3001
NODE_ENV=development

# MongoDB
MONGODB_URI=mongodb://localhost:27017/ai-cv-screening

# JWT
JWT_SECRET=your_jwt_secret_here
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your_refresh_secret_here
JWT_REFRESH_EXPIRES_IN=30d

# OpenAI
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini

# Ollama (dev)
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=llama3

# AI Provider (openai | ollama)
AI_PROVIDER=ollama

# File Upload
MAX_FILE_SIZE_MB=10
UPLOAD_DIR=uploads/
```

- Tạo `src/config/configuration.ts`:

```typescript
export default () => ({
  port: parseInt(process.env.PORT, 10) || 3001,
  mongodb: { uri: process.env.MONGODB_URI },
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN,
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN,
  },
  ai: {
    provider: process.env.AI_PROVIDER || 'ollama',
    openai: { apiKey: process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL },
    ollama: { baseUrl: process.env.OLLAMA_BASE_URL, model: process.env.OLLAMA_MODEL },
  },
  upload: {
    maxSizeMb: parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 10,
    dir: process.env.UPLOAD_DIR || 'uploads/',
  },
});
```

- Import `ConfigModule.forRoot({ isGlobal: true, load: [configuration] })` vào `AppModule`

**Output**: `.env.example`, `configuration.ts`, ConfigModule đã load

---

## Step 4 — Kết nối MongoDB

**Mô tả**: Kết nối Mongoose vào NestJS.

**Input**: `.env` có `MONGODB_URI`, Step 3 xong

**Các bước**:
- Tạo `src/database/database.module.ts`:

```typescript
@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: (config: ConfigService) => ({
        uri: config.get('mongodb.uri'),
      }),
      inject: [ConfigService],
    }),
  ],
})
export class DatabaseModule {}
```

- Import `DatabaseModule` vào `AppModule`
- Kiểm tra kết nối: chạy `yarn start:dev`, không có lỗi kết nối DB là thành công

**Output**: `database.module.ts`, MongoDB kết nối thành công

---

## Step 5 — Khởi tạo FE (React + Vite)

**Mô tả**: Tạo project React với Vite, cài dependencies cần thiết.

**Input**: Node.js >= 18

**Các bước**:
- Chạy `yarn create vite frontend --template react-ts`
- Vào `frontend/`, chạy `yarn install`
- Cài thêm:
  - `axios` — gọi API
  - `react-router-dom` — routing
  - `@tanstack/react-query` — data fetching & cache
  - `zustand` — state management nhẹ
  - `react-hook-form` + `zod` — form validation
  - `tailwindcss` + `@shadcn/ui` — UI components

**Output**:
```
frontend/
├── src/
│   ├── main.tsx
│   └── App.tsx
└── package.json
```

---

## Step 6 — Cấu trúc thư mục FE

**Mô tả**: Tổ chức thư mục FE theo feature-based structure.

**Input**: Step 5 xong

**Các bước**:
- Tạo cấu trúc sau trong `src/`:

```
src/
├── features/
│   ├── auth/
│   ├── candidates/
│   ├── jobs/
│   ├── ai/
│   ├── reports/
│   └── audit-log/
├── components/
│   ├── ui/           ← shadcn components
│   └── shared/       ← dùng chung toàn app
├── hooks/
├── lib/
│   ├── api.ts        ← axios instance
│   └── utils.ts
├── store/            ← zustand stores
├── types/            ← shared TypeScript types
└── routes/           ← route definitions
```

**Output**: Cấu trúc thư mục FE đã tạo

---

## Step 7 — Cấu hình Axios & API base

**Mô tả**: Tạo axios instance với interceptor tự động gắn JWT và xử lý lỗi 401/403.

**Input**: Step 5, 6 xong

**Các bước**:
- Tạo `src/lib/api.ts`:

```typescript
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3001',
  timeout: 30000,
});

// Gắn access token tự động
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Xử lý 401 → redirect login
api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('accessToken');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;
```

- Tạo `.env.example` cho FE:

```env
VITE_API_URL=http://localhost:3001
```

**Output**: `src/lib/api.ts`, `.env.example` cho FE

---

## Checklist hoàn thành Plan 01

- [ ] NestJS project khởi tạo thành công, chạy được `yarn start:dev`
- [ ] Cấu trúc thư mục BE đúng như mô tả
- [ ] `.env.example` đầy đủ các biến
- [ ] MongoDB kết nối không lỗi
- [ ] React + Vite project chạy được `yarn dev`
- [ ] Axios instance đã có interceptor JWT
