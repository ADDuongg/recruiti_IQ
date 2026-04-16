# AI CV Screening Dashboard — Plan Index

Đây là danh sách toàn bộ feature plans theo thứ tự thực hiện.
Mỗi file là 1 feature độc lập. AI Agent đọc từng file và tự làm từng bước trong đó.

---

## Quy ước chung

- **Input**: những gì cần có trước khi bắt đầu task
- **Output**: file / endpoint / component tạo ra sau khi hoàn thành
- **Depends on**: feature nào phải xong trước

---

## Thứ tự thực hiện

| # | File | Feature | Depends On |
|---|------|---------|------------|
| 01 | `01-project-setup.md` | Khởi tạo project, cấu trúc thư mục, env | — |
| 02 | `02-auth.md` | Đăng ký, đăng nhập, JWT, refresh token | 01 |
| 03 | `03-cv-upload-parse.md` | Upload CV (PDF/DOCX/TXT), parse text | 02 |
| 04 | `04-ai-scoring.md` | AI chấm điểm CV theo JD | 03 |
| 05 | `05-ai-summary.md` | AI tóm tắt ứng viên (VI/EN) | 03 |
| 06 | `06-jd-matching.md` | So khớp CV với Job Description | 04, 05 |
| 07 | `07-interview-questions.md` | Sinh câu hỏi phỏng vấn bằng AI | 03 |
| 08 | `08-missing-skills.md` | Phát hiện kỹ năng còn thiếu | 04 |
| 09 | `09-bulk-screening.md` | Upload & chấm điểm 50–500 CV | 04 |
| 10 | `10-candidate-dashboard.md` | Bảng danh sách + filter + rank ứng viên | 04 |
| 11 | `11-candidate-detail.md` | Trang chi tiết ứng viên | 05, 07, 08 |
| 12 | `12-job-openings.md` | Quản lý các vị trí tuyển dụng | 02 |
| 13 | `13-reports.md` | Trang báo cáo & thống kê | 10 |
| 14 | `14-bilingual-support.md` | Hỗ trợ song ngữ VI/EN toàn hệ thống | 05 |
| 15 | `15-rbac.md` | Phân quyền theo role | 02 |
| 16 | `16-audit-logs.md` | Ghi & hiển thị audit logs | 15 |
| 17 | `17-deploy.md` | Build & deploy production | Tất cả |

---

## Ghi chú cho AI Agent

- Đọc file theo thứ tự số.
- Hoàn thành toàn bộ steps trong 1 file trước khi sang file tiếp theo.
- Nếu một step có `[SKIP nếu đã có]` thì kiểm tra trước, không làm lại.
- File nào có `Depends on` thì đảm bảo dependency đã xong.
