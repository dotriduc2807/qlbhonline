// ===== Bản web (trang chính index.html): đăng nhập Google, dữ liệu lưu trên Google Sheets của người dùng =====
// Lấy 2 giá trị này trong Google Cloud Console (xem README, mục "Bản web"):
//   clientId: API và dịch vụ -> Thông tin xác thực -> ID ứng dụng khách OAuth (loại Ứng dụng web)
//   apiKey:   API và dịch vụ -> Thông tin xác thực -> Khóa API (dùng để đọc file danh sách đăng ký)
window.QLBH_CONFIG = {
  clientId: '',
  apiKey: '',
};

// ===== Bản Apps Script (trang apps-script.html, không bắt buộc) =====
// URL ứng dụng web Apps Script (Triển khai -> Quản lý các bản triển khai -> URL ứng dụng web), dạng:
//   https://script.google.com/macros/s/XXXXXXXX/exec
// Để trống thì trang sẽ hỏi URL và nhớ trên trình duyệt của từng người.
window.APP_URL = 'https://script.google.com/macros/s/AKfycbyk09loRbKcv5wbZh4Q05XRGs0N6XY0BknjhPx9zXTcnIOOJI-HWs09-wGm6urdq2He/exec';
