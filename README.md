# Quản lý bán hàng online (Google Sheets)

Web app quản lý bán hàng chạy trên **Google Apps Script**. Mọi dữ liệu được lưu trực tiếp trong một file **Google Sheets** của bạn: miễn phí, không cần server, mở được trên điện thoại và máy tính.

## Tính năng

- **Tổng quan**: doanh thu hôm nay/tháng này, lợi nhuận gộp, tiền chưa thu, biểu đồ doanh thu 14 ngày, sản phẩm bán chạy, đơn cần xử lý, hàng sắp hết.
- **Đơn hàng**: tạo đơn nhiều sản phẩm, giảm giá, phí ship, kênh bán (Facebook, Shopee, TikTok…), tự kiểm tra và trừ tồn kho. Đổi trạng thái (Mới → Đang xử lý → Đang giao → Hoàn thành / Đã hủy), cập nhật thanh toán, in phiếu giao hàng. Hủy đơn thì hàng được cộng lại vào kho.
- **Sản phẩm**: thêm, sửa, xóa, tìm kiếm (gõ không dấu cũng được); hàng sắp hết được tô đỏ.
- **Khách hàng**: tự thêm khách khi tạo đơn (nhận diện theo SĐT), thống kê số đơn và tổng mua của từng khách.
- **Nhập kho**: phiếu nhập cộng vào tồn kho và cập nhật giá nhập.
- **File dữ liệu**: dán link một Google Sheet bất kỳ (kể cả file trống) để dùng làm nơi lưu dữ liệu; app tự tạo các sheet cần thiết. Có nút mở file trên Google Sheets và tải về Excel.

## Cấu trúc dữ liệu (các sheet)

| Sheet | Cột |
|---|---|
| `SanPham` | MaSP, TenSP, DanhMuc, DonVi, GiaNhap, GiaBan, TonKho, GhiChu, NgayTao |
| `KhachHang` | MaKH, TenKH, SDT, DiaChi, Email, GhiChu, NgayTao |
| `DonHang` | MaDH, NgayDat, MaKH, TenKH, SDT, DiaChi, KenhBan, TamTinh, GiamGia, PhiShip, TongTien, ThanhToan, TrangThai, GhiChu |
| `ChiTietDH` | MaDH, MaSP, TenSP, SoLuong, DonGia, ThanhTien |
| `NhapKho` | MaPN, NgayNhap, MaSP, TenSP, SoLuong, GiaNhap, ThanhTien, NhaCungCap, GhiChu |

Khi bạn chọn một Google Sheet, app **tự tạo** sheet nào còn thiếu (kèm dòng tiêu đề, cột SĐT để dạng văn bản). Không đổi tên sheet hay thứ tự cột. Có thể thêm cột mới ở **cuối** sheet.

**Google Sheet được chấp nhận khi**: mỗi sheet trong 5 sheet trên hoặc chưa có, hoặc trống, hoặc có dòng 1 đúng thứ tự cột như bảng trên. Các sheet khác trong file được giữ nguyên. File sai cấu trúc sẽ bị từ chối (app báo rõ sheet/cột nào sai) và app giữ nguyên file đang dùng. File [`data/DB_QLBHONLINE.xlsx`](data/DB_QLBHONLINE.xlsx) là mẫu cấu trúc để tham khảo.

## Cài đặt (khoảng 5 phút, không cần lập trình)

1. Mở <https://script.google.com> → **Dự án mới**, đặt tên, ví dụ *Quản lý bán hàng*.
2. Dán code:
   - Xóa nội dung file `Code.gs` có sẵn, rồi dán nội dung file [`src/Code.gs`](src/Code.gs) vào.
   - Bấm **+ → HTML**, đặt tên là `Index` (đúng chữ hoa I), rồi dán nội dung [`src/Index.html`](src/Index.html) vào.
3. Bấm 💾 **Lưu**. Chọn hàm `getDataFileInfo` trên thanh công cụ rồi bấm **Chạy** để cấp quyền: *Xem xét quyền → chọn tài khoản → Nâng cao → Đi tới… → Cho phép*.
4. **Triển khai → Tùy chọn triển khai mới → loại: Ứng dụng web**:
   - *Thực thi với tư cách*: **Tôi**
   - *Người có quyền truy cập*: **Chỉ mình tôi** (hoặc *Bất kỳ ai có tài khoản Google* nếu muốn nhân viên dùng chung)
   - Bấm **Triển khai** và mở **URL ứng dụng web** (lưu lại hoặc ghim lên màn hình điện thoại).
5. Tạo một Google Sheet để chứa dữ liệu (ví dụ mở <https://sheets.new>), rồi copy link của nó.
6. Lần đầu mở app, mục **File dữ liệu** hiện ra: dán link vào và bấm **Dùng file này**. App tự tạo 5 sheet cần thiết trong file đó.

   File đang dùng hiện ở góc trên bên phải; bấm vào để mở trên Google Sheets. Có thể đổi sang Google Sheet khác bất kỳ lúc nào trong mục **File dữ liệu**. Muốn lấy dữ liệu ra Excel, bấm **⬇ Tải về Excel**.

## Dùng trên điện thoại như một app

Giao diện tự chuyển sang dạng điện thoại: menu ở đáy màn hình, danh sách hiện dạng thẻ, form mở toàn màn hình.

1. Gửi **URL ứng dụng web** (bước 4 ở trên) sang điện thoại, ví dụ qua Zalo, email hoặc mã QR.
2. Mở link bằng trình duyệt và đăng nhập **đúng tài khoản Google** đã triển khai app.
3. Thêm vào màn hình chính:
   - **iPhone (Safari)**: bấm nút **Chia sẻ** ⬆️ → **Thêm vào MH chính** → **Thêm**.
   - **Android (Chrome)**: bấm **⋮** → **Thêm vào màn hình chính** → **Thêm**.

Biểu tượng **Bán hàng** sẽ nằm trên màn hình chính; bấm vào là mở app.

**Lưu ý:**
- App cần có mạng, vì dữ liệu đọc/ghi trực tiếp trên Google Sheets.
- Nếu điện thoại đăng nhập **nhiều tài khoản Google**, Apps Script hay báo lỗi *"Không thể mở tệp"*. Khi đó hãy mở link trong tab ẩn danh, hoặc chỉ giữ một tài khoản Google trong trình duyệt.
- Muốn nhân viên dùng chung: lúc triển khai chọn *Người có quyền truy cập* là **Bất kỳ ai có tài khoản Google**. App vẫn chạy bằng quyền của bạn, nên chỉ cần bạn có quyền với file Sheet. Ai có link đều vào được app, nên chỉ gửi link cho người tin cậy.

> Khi sửa code, vào **Triển khai → Quản lý triển khai → ✏️ → Phiên bản: Phiên bản mới → Triển khai** để cập nhật, URL giữ nguyên.

> Nếu tạo dự án Apps Script từ bên trong một Google Sheet (**Tiện ích mở rộng → Apps Script**), app sẽ dùng chính Sheet đó cho tới khi bạn chọn file khác trong mục File dữ liệu.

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
