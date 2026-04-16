import type { ErrorKey } from './error-keys';

/** Thông điệp mặc định theo `key` (khi không có `publicMessage` tùy chỉnh). */
export function defaultMessageForKey(key: ErrorKey): string {
  const map: Record<ErrorKey, string> = {
    required: 'Thiếu tham số bắt buộc hoặc cấu hình server chưa đủ.',
    invalid: 'Dữ liệu không hợp lệ.',
    not_found: 'Không tìm thấy tài nguyên.',
    unauthorized: 'Chưa đăng nhập hoặc phiên hết hạn.',
    forbidden: 'Không có quyền thực hiện thao tác này.',
    conflict: 'Dữ liệu xung đột (ví dụ đã tồn tại).',
    expired: 'Đã hết hạn.',
    internal_error: 'Lỗi hệ thống hoặc dịch vụ ngoài.',
  };
  return map[key];
}
