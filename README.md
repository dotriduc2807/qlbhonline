# Quản lý bán hàng online (Google Sheets)

Web app quản lý bán hàng chạy trên **Google Apps Script**. Mọi dữ liệu được lưu trực tiếp trong một file **Google Sheets** của bạn: miễn phí, không cần server, mở được trên điện thoại và máy tính.

## Tính năng

- **Tổng quan**: doanh thu hôm nay/tháng này, lợi nhuận gộp, tiền chưa thu, biểu đồ doanh thu 14 ngày, sản phẩm bán chạy, đơn cần xử lý, hàng sắp hết.
- **Đơn hàng**: tạo đơn nhiều sản phẩm, giảm giá, phí ship, kênh bán (Facebook, Shopee, TikTok…), tự kiểm tra và trừ tồn kho. Đổi trạng thái (Mới → Đang xử lý → Đang giao → Hoàn thành / Đã hủy), cập nhật thanh toán, in phiếu giao hàng. Hủy đơn thì hàng được cộng lại vào kho.
- **Sản phẩm**: thêm, sửa, xóa, tìm kiếm (gõ không dấu cũng được); hàng sắp hết được tô đỏ.
- **Khách hàng**: tự thêm khách khi tạo đơn (nhận diện theo SĐT), thống kê số đơn và tổng mua của từng khách.
- **Nhập kho**: phiếu nhập cộng vào tồn kho và cập nhật giá nhập.

## Cấu trúc dữ liệu (các sheet)

| Sheet | Cột |
|---|---|
| `SanPham` | MaSP, TenSP, DanhMuc, DonVi, GiaNhap, GiaBan, TonKho, GhiChu, NgayTao |
| `KhachHang` | MaKH, TenKH, SDT, DiaChi, Email, GhiChu, NgayTao |
| `DonHang` | MaDH, NgayDat, MaKH, TenKH, SDT, DiaChi, KenhBan, TamTinh, GiamGia, PhiShip, TongTien, ThanhToan, TrangThai, GhiChu |
| `ChiTietDH` | MaDH, MaSP, TenSP, SoLuong, DonGia, ThanhTien |
| `NhapKho` | MaPN, NgayNhap, MaSP, TenSP, SoLuong, GiaNhap, ThanhTien, NhaCungCap, GhiChu |

Các sheet được tạo tự động lần đầu chạy. Không đổi tên sheet hay thứ tự cột. Có thể thêm cột mới ở **cuối** sheet.

## Cài đặt (khoảng 5 phút, không cần lập trình)

1. Tạo một Google Sheet mới tại <https://sheets.new> và đặt tên, ví dụ *Quản lý bán hàng*.
   (Muốn dùng file `data/DB_QLBHONLINE.xlsx`: tải lên Google Drive, mở bằng Google Sheets rồi chọn **Tệp → Lưu dưới dạng Google Trang tính**. Apps Script chỉ làm việc với Google Sheets, không làm việc trực tiếp với file .xlsx.)
2. Vào menu **Tiện ích mở rộng → Apps Script**.
3. Trong trình soạn thảo Apps Script:
   - Xóa nội dung file `Code.gs` có sẵn, rồi dán nội dung file [`src/Code.gs`](src/Code.gs) vào.
   - Bấm **+ → HTML**, đặt tên là `Index` (đúng chữ hoa I), rồi dán nội dung [`src/Index.html`](src/Index.html) vào.
   - Bấm 💾 **Lưu**.
4. Chọn hàm `setup` trên thanh công cụ rồi bấm **Chạy**. Google sẽ hỏi quyền truy cập Sheet: bấm *Xem xét quyền → chọn tài khoản → Nâng cao → Đi tới… → Cho phép*.
5. **Triển khai → Tùy chọn triển khai mới → loại: Ứng dụng web**:
   - *Thực thi với tư cách*: **Tôi**
   - *Người có quyền truy cập*: **Chỉ mình tôi** (hoặc *Bất kỳ ai có tài khoản Google* nếu muốn nhân viên dùng chung)
   - Bấm **Triển khai** và mở **URL ứng dụng web** (lưu lại hoặc ghim lên màn hình điện thoại).

> Khi sửa code, vào **Triển khai → Quản lý triển khai → ✏️ → Phiên bản: Phiên bản mới → Triển khai** để cập nhật, URL giữ nguyên.

### Dùng một file Sheet có sẵn (dự án Apps Script độc lập)

Nếu tạo dự án Apps Script riêng thay vì từ trong Sheet: vào **Cài đặt dự án → Thuộc tính tập lệnh**, thêm `SPREADSHEET_ID` = ID của file Sheet (đoạn giữa `/d/` và `/edit` trên URL).

### Đẩy code bằng clasp (tùy chọn, cho lập trình viên)

```powershell
npm install -g @google/clasp
clasp login
copy .clasp.json.example .clasp.json   # rồi điền scriptId của dự án
clasp push
```

## Xem thử trên máy (không cần Google)

```powershell
powershell -ExecutionPolicy Bypass -File dev\build-preview.ps1
```

Lệnh này tạo `dev/preview.html`: giao diện thật chạy cùng `Code.gs` trên dữ liệu mẫu giả lập trong trình duyệt. Mở file bằng Chrome/Edge để thử. Dữ liệu mất khi tải lại trang.

## Lưu ý

- Hàng nghìn đơn vẫn chạy tốt. Khi dữ liệu rất lớn (hàng chục nghìn dòng), app sẽ chậm dần do mỗi lần tải đọc toàn bộ sheet; khi đó nên lưu trữ đơn cũ sang file khác.
- Có thể sửa dữ liệu trực tiếp trên Sheet, nhưng nên sửa tồn kho qua app (nhập kho / hủy đơn) để số liệu khớp.
- Ghi dữ liệu dùng khóa (`LockService`) nên nhiều người tạo đơn cùng lúc không bị trùng mã.
