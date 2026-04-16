# Plan 03 — CV Upload & Parse

**Mô tả**: Upload CV (PDF / DOCX / TXT), lưu file, trích xuất text, lưu vào collection `resumes`.

**Depends on**: Plan 02

---

## Step 1 — Resume Schema (BE)

**Mô tả**: Tạo Mongoose schema cho collection `resumes`.

**Input**: MongoDB kết nối, User schema

**Các bước**:
- Tạo `src/modules/resumes/schemas/resume.schema.ts`:

```typescript
@Schema({ timestamps: true })
export class Resume {
  @Prop({ required: true })
  candidateId: string;

  @Prop({ required: true })
  jobId: string;

  @Prop({ required: true })
  uploadedBy: string;        // userId

  // File info
  @Prop({ required: true })
  originalFileName: string;

  @Prop({ required: true })
  filePath: string;

  @Prop({ enum: ['pdf', 'docx', 'txt'], required: true })
  fileType: string;

  @Prop({ default: 0 })
  fileSizeBytes: number;

  // Parsed data
  @Prop()
  rawText: string;           // toàn bộ text trích xuất

  @Prop({ type: Object })
  parsedData: {
    name?: string;
    email?: string;
    phone?: string;
    skills?: string[];
    experience?: { company: string; role: string; duration: string }[];
    education?: { school: string; degree: string; year: string }[];
    languages?: string[];
    projects?: string[];
  };

  @Prop({ enum: ['pending', 'parsed', 'failed'], default: 'pending' })
  parseStatus: string;

  @Prop()
  parseError?: string;
}
```

**Output**: `resume.schema.ts`

---

## Step 2 — Cấu hình Multer Upload (BE)

**Mô tả**: Cấu hình Multer để nhận file upload, giới hạn loại file và dung lượng.

**Input**: `multer`, `@types/multer`, thư mục `uploads/` đã tạo

**Các bước**:
- Tạo `src/common/config/multer.config.ts`:

```typescript
export const multerConfig = {
  storage: diskStorage({
    destination: './uploads',
    filename: (req, file, cb) => {
      const uniqueName = `${Date.now()}-${randomUUID()}${extname(file.originalname)}`;
      cb(null, uniqueName);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['.pdf', '.docx', '.txt'];
    const ext = extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new BadRequestException('Chỉ chấp nhận PDF, DOCX, TXT'), false);
  },
};
```

- Thêm `uploads/` vào `.gitignore`
- Serve static: `app.useStaticAssets('uploads', { prefix: '/uploads' })`

**Output**: `multer.config.ts`, thư mục `uploads/` sẵn sàng

---

## Step 3 — CV Parser Service (BE)

**Mô tả**: Trích xuất text thô từ file PDF / DOCX / TXT.

**Input**: File đã lưu vào disk

**Cài thêm**:
```bash
yarn add pdf-parse mammoth
yarn add -D @types/pdf-parse
```

**Các bước**:
- Tạo `src/modules/resumes/cv-parser.service.ts`:

```typescript
@Injectable()
export class CvParserService {
  async extractText(filePath: string, fileType: string): Promise<string> {
    if (fileType === 'txt') {
      return fs.readFileSync(filePath, 'utf-8');
    }
    if (fileType === 'pdf') {
      const buffer = fs.readFileSync(filePath);
      const data = await pdfParse(buffer);
      return data.text;
    }
    if (fileType === 'docx') {
      const buffer = fs.readFileSync(filePath);
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    }
    throw new Error(`Unsupported file type: ${fileType}`);
  }
}
```

**Output**: `cv-parser.service.ts` với method `extractText()`

---

## Step 4 — AI Parse Structured Data (BE)

**Mô tả**: Dùng AI để trích xuất thông tin có cấu trúc từ text thô (tên, email, skills, ...).

**Input**: `rawText` từ Step 3, AI Provider đã cấu hình

**Các bước**:
- Tạo method `parseStructuredData(rawText: string)` trong `CvParserService`:
  - Gửi `rawText` lên AI với prompt:

```
Extract structured information from this CV text and return ONLY valid JSON:
{
  "name": "",
  "email": "",
  "phone": "",
  "skills": [],
  "experience": [{ "company": "", "role": "", "duration": "" }],
  "education": [{ "school": "", "degree": "", "year": "" }],
  "languages": [],
  "projects": []
}
CV Text: {rawText}
```

  - Parse JSON response, fallback về empty object nếu AI trả về lỗi

**Output**: Method `parseStructuredData()` trả về object cấu trúc

---

## Step 5 — Resume Service & Controller (BE)

**Mô tả**: Endpoint upload 1 CV, xử lý parse, lưu vào DB.

**Input**: Multer config, CvParserService, Resume schema

**Các bước**:
- Tạo `src/modules/resumes/resumes.service.ts` với method:
  - `uploadAndParse(file, jobId, candidateId, uploadedBy)`:
    1. Lưu metadata file vào DB (`parseStatus: 'pending'`)
    2. Extract text bằng `CvParserService.extractText()`
    3. Parse structured data bằng `CvParserService.parseStructuredData()`
    4. Update DB với `rawText`, `parsedData`, `parseStatus: 'parsed'`
    5. Nếu lỗi → update `parseStatus: 'failed'`, lưu `parseError`

- Tạo `src/modules/resumes/resumes.controller.ts`:

```
POST /resumes/upload
  - Auth required
  - Body: multipart/form-data (file + jobId + candidateId)
  - Response: Resume object đã parse
```

**Output**: `resumes.service.ts`, `resumes.controller.ts`

---

## Step 6 — Upload CV UI (FE)

**Mô tả**: Component upload file với drag & drop, hiển thị progress và kết quả parse.

**Input**: axios instance, react-hook-form

**Các bước**:
- Tạo `src/features/candidates/components/CvUploader.tsx`:
  - Drag & drop zone (hoặc click để chọn file)
  - Chỉ nhận `.pdf`, `.docx`, `.txt`
  - Hiển thị tên file + dung lượng sau khi chọn
  - Submit → `POST /resumes/upload` với `FormData`
  - Hiển thị loading spinner khi upload
  - Sau khi xong: hiển thị các field đã parse (name, email, skills...)

**Output**: `CvUploader.tsx`

---

## Step 7 — Xem danh sách CV đã upload (FE)

**Mô tả**: Hiển thị danh sách resume đã upload theo job.

**Input**: API `GET /resumes?jobId=xxx`

**Các bước**:
- Thêm endpoint `GET /resumes?jobId=` vào `resumes.controller.ts`
- Tạo `src/features/candidates/components/ResumeList.tsx`:
  - Danh sách card: tên file, tên ứng viên (nếu đã parse), trạng thái parse
  - Badge màu: `parsed` = xanh, `pending` = vàng, `failed` = đỏ

**Output**: Endpoint `GET /resumes`, `ResumeList.tsx`

---

## Checklist hoàn thành Plan 03

- [ ] Upload file PDF thành công, text được extract
- [ ] Upload file DOCX thành công, text được extract
- [ ] Upload file TXT thành công
- [ ] File sai định dạng bị từ chối với thông báo lỗi rõ ràng
- [ ] File > 10MB bị từ chối
- [ ] `parsedData` có đủ: name, email, skills, experience
- [ ] `parseStatus` cập nhật đúng (`parsed` / `failed`)
- [ ] FE upload component drag & drop hoạt động
- [ ] FE hiển thị kết quả parse sau khi upload
