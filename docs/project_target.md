[BE] Multi-tenant scope + /auth/me — chốt hướng SaaS mở (Hướng 1)

Mục tiêu sản phẩm
Chúng ta định vị là B2B SaaS mở đăng ký: nhiều doanh nghiệp/đội dùng chung một deployment. User không được phụ thuộc vào việc “nhớ UUID” để bảo vệ dữ liệu; jobId/candidateId chỉ là định danh kỹ thuật, không phải lớp phân quyền.

Yêu cầu bắt buộc

Mô hình tenant (organization / company)

Mỗi user thuộc ít nhất một organization (hoặc có bảng membership user ↔ org ↔ role).
Mọi tài nguyên nghiệp vụ (job, resume, candidate, bulk job, báo cáo, …) phải gắn organizationId (hoặc tương đương) và mọi query read/write đều scope theo org của user (theo JWT/session hiện tại).
Không tin client cho ranh giới tenant

Không chấp nhận kịch bản: user A gọi API với jobId của org B mà vẫn đọc/ghi được.
Nếu resource không thuộc org của user → 404 (hoặc 403 — team chốt một chuẩn và giữ nhất quán).
Auth / session

Token (access/refresh) phải mang được identity + org context (vd. userId, organizationId, role trong org), hoặc server resolve org từ session một cách rõ ràng.
Endpoint GET /auth/me (hoặc tương đương) trả về đủ để FE hiển thị: user + org hiện tại + role (và nếu multi-org: danh sách org + org đang chọn).
Đăng ký & onboarding

Định nghĩa rõ: user mới tạo org mới hay bắt buộc invite — nhưng sau bước đầu user không được ở trạng thái “đã login mà không gắn org” (trừ flow tạm thời có giải thích trong API).
API list

GET /jobs, candidates, resumes, reports… mặc định chỉ trả dữ liệu trong org; không cần client gửi companyId để “lọc” nếu đó là vector leak — nếu vẫn hỗ trợ query companyId, chỉ được phép khi khớp org của user hoặc bỏ hẳn cho user thường.
Tài liệu

Cập nhật API contract cho FE: model user/me, model org, rule scope từng nhóm endpoint, mã lỗi khi cross-tenant.
Out of scope / làm sau

SSO enterprise, nhiều org per user chuyển org trên UI — có thể phase 2, nhưng schema và scope nên thiết kế từ đầu để không phá migration.
Acceptance (gợi ý kiểm thử)

Hai user thuộc hai org khác nhau: cùng jobId (nếu trùng ngẫu nhiên không áp dụng) hoặc dùng jobId thật của org B → user A không đọc được.
User chỉ list được job/candidate/resume của org mình.
