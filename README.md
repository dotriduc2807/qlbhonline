# Quản lý bán hàng online (Google Sheets)

Web app quản lý bán hàng chạy trên **Google Apps Script**. Mọi dữ liệu được lưu trực tiếp trong một file **Google Sheets** của bạn: miễn phí, không cần server, mở được trên điện thoại và máy tính.

## Tính năng

- **Tổng quan**: doanh thu hôm nay/tháng này, lợi nhuận gộp, tổng khách còn nợ, tổng nợ nhà cung cấp, biểu đồ doanh thu 14 ngày, sản phẩm bán chạy, đơn cần xử lý, banner **cảnh báo cần nhập hàng**.
- **Đơn hàng**: tạo đơn nhiều sản phẩm, giảm giá, phí ship, kênh bán (Facebook, Shopee, TikTok…). Đổi trạng thái (Mới → Đang xử lý → Đang giao → Hoàn thành / Đã hủy) bằng một chạm: nút **→ trạng thái kế tiếp** ngay trên danh sách đơn và mục *Đơn hàng cần xử lý*, hoặc thanh nút trạng thái trong chi tiết đơn; in phiếu giao hàng (ghi rõ số tiền cần thu). Hủy đơn thì hàng được cộng lại vào kho, khách đã trả tiền thì app nhắc số tiền cần hoàn.
- **Kiểm tra tồn kho khi tạo đơn**: mỗi dòng sản phẩm hiện số tồn; đặt quá tồn kho thì báo đỏ và không cho tạo đơn (cùng một sản phẩm trên nhiều dòng được cộng dồn). Server kiểm tra lại lần nữa khi lưu, nên 2 người bán cùng lúc cũng không bị âm kho. Đơn làm tồn kho chạm mức tối thiểu thì app cảnh báo nhập hàng ngay sau khi tạo.
- **Công nợ khách hàng**: khi tạo đơn nhập số **khách trả trước** (bấm *Trả đủ*, hoặc để 0 nếu ghi nợ hết). Thu thêm trong chi tiết đơn, hoặc bấm **Thu nợ** ở danh sách khách: thu một lần cho nhiều đơn, tiền được trừ vào đơn cũ nhất trước. Mỗi lần thu tạo một phiếu thu (sheet `PhieuThu`). Lọc đơn/khách còn nợ; không xóa được khách còn nợ.
- **Công nợ nhà cung cấp**: phiếu nhập ghi **trả ngay** bao nhiêu, phần còn lại ghi nợ nhà cung cấp. Tab *Nhập kho → Nhà cung cấp* hiện tổng nhập, đã trả, còn nợ; bấm **Trả nợ** để trả cho một phiếu hoặc trừ dần các phiếu cũ nhất. Mỗi lần trả tạo phiếu chi (sheet `PhieuChi`). Nhà cung cấp mới được tự thêm khi nhập hàng.
- **Mã QR thanh toán**: cấu hình tài khoản nhận tiền ở tab **Dữ liệu → Tài khoản nhận tiền** (ngân hàng, số tài khoản, tên chủ tài khoản). Mỗi đơn còn nợ có **mã QR VietQR riêng**: số tiền = số còn nợ của đơn, nội dung chuyển khoản `TT <mã đơn>` (để biết khoản tiền về là của đơn nào). Mở QR bằng nút **📱 QR** cạnh số nợ trong danh sách đơn (kèm nút *Sao chép thông tin CK* để gửi khách qua Zalo/Messenger và *Ảnh QR*), trong chi tiết đơn, hoặc QR tự hiện ngay sau khi tạo đơn còn nợ; phiếu giao hàng in kèm QR. Thu một phần thì QR tự cập nhật theo số còn nợ mới. Khách quét bằng app ngân hàng bất kỳ. Ảnh QR được tạo bởi dịch vụ miễn phí [img.vietqr.io](https://www.vietqr.io) (cần mạng; dịch vụ nhận số tài khoản, số tiền, nội dung). Khách chuyển xong, bấm **Thu tiền** để ghi phiếu thu (app không tự đối soát ngân hàng).
- **Cảnh báo nhập hàng**: đặt **mức tồn tối thiểu mặc định** trong tab *Dữ liệu* (mặc định 5), hoặc mức riêng cho từng sản phẩm (ô *Tồn tối thiểu*). Tồn kho ≤ mức này thì sản phẩm hiện ở danh sách *Cần nhập hàng* trên Tổng quan và bộ lọc *Cần nhập hàng* ở tab Sản phẩm, bấm **Nhập** để mở sẵn phiếu nhập.
- **Hủy đơn luôn hoàn kho**: hủy đơn cộng lại đúng số lượng từng sản phẩm (thông báo ghi rõ đã hoàn bao nhiêu), khôi phục đơn thì trừ lại và báo lỗi nếu không đủ hàng. Hủy lại đơn đã hủy không cộng thêm lần nữa. Tồn kho được ghi trong một lần ghi, trước khi đổi trạng thái đơn. Không xóa được sản phẩm đang nằm trong đơn chưa hoàn thành; nếu sản phẩm đã bị xóa thẳng trên Sheet, app báo rõ sản phẩm nào không hoàn được. Sửa sản phẩm chỉ cộng/trừ phần tồn kho bạn sửa, nên form mở lâu cũng không ghi đè số tồn mới.
- **Cảnh báo hết hạn sử dụng**: mỗi phiếu nhập ghi **hạn sử dụng của lô** (sửa lại được bằng nút *Sửa HSD*); hàng tồn có sẵn không qua phiếu nhập thì ghi hạn ở sản phẩm (*Hạn sử dụng hàng tồn đầu kỳ*). Đặt **số ngày cảnh báo** trong tab *Dữ liệu* (mặc định 30). Lô còn hàng có hạn ≤ số ngày này hiện trong banner và danh sách *Sắp hết hạn sử dụng* trên Tổng quan (lô quá hạn tô đỏ), bộ lọc *Sắp hết hạn* và cột *Hạn dùng gần nhất* ở tab Sản phẩm, và được nhắc ngay trên dòng sản phẩm khi tạo đơn.
  *Cách tính lô còn trong kho: giả định bán theo kiểu nhập trước xuất trước, nên tồn kho hiện tại thuộc về các phiếu nhập mới nhất; phần còn dư là tồn đầu kỳ. Lô không ghi hạn được bỏ qua.*
- **Sản phẩm**: thêm, sửa, xóa, tìm kiếm (gõ không dấu cũng được).
- **Mã tự sinh**: mọi mã (sản phẩm `SP0001`, khách hàng `KH0001`, nhà cung cấp `NCC001`, đơn hàng `DH00001`, phiếu nhập `PN00001`, phiếu thu `PT00001`, phiếu chi `PC00001`) do app tự sinh khi lưu, người dùng không nhập hay sửa được.
- **Khách hàng**: tự thêm khách khi tạo đơn (nhận diện theo SĐT), thống kê số đơn, tổng mua và số còn nợ của từng khách.
- **Nhập kho**: phiếu nhập cộng vào tồn kho, cập nhật giá nhập và ghi công nợ nhà cung cấp.
- **Báo cáo doanh thu theo tháng**: chọn tháng để xem tổng tiền thu, doanh thu sau giảm giá, giá vốn, lợi nhuận gộp, tiền chưa thu; chia theo kênh bán, sản phẩm, ngày; bảng 12 tháng trong năm. Bấm **Xuất Excel / PDF** để tạo file báo cáo trên Google Drive và tải về, hoặc **In** trực tiếp.
  *Không tính đơn đã hủy. Giá vốn lấy theo giá nhập hiện tại của sản phẩm, nên nếu giá nhập thay đổi thì lợi nhuận các tháng cũ cũng được tính lại theo giá mới.*
- **Đăng ký theo email Gmail**: hạn sử dụng và Google Sheet lưu dữ liệu được lấy từ file danh sách theo email; quá ngày hết hạn thì app bị khóa (xem mục bên dưới).
- **File dữ liệu**: Google Sheet được cấp theo email (kể cả file trống); app tự tạo các sheet cần thiết. Có nút mở file trên Google Sheets và tải về Excel.

## Cấu trúc dữ liệu (các sheet)

| Sheet | Cột |
|---|---|
| `SanPham` | MaSP, TenSP, DanhMuc, DonVi, GiaNhap, GiaBan, TonKho, GhiChu, NgayTao, TonToiThieu, HanSuDung |
| `KhachHang` | MaKH, TenKH, SDT, DiaChi, Email, GhiChu, NgayTao |
| `DonHang` | MaDH, NgayDat, MaKH, TenKH, SDT, DiaChi, KenhBan, TamTinh, GiamGia, PhiShip, TongTien, ThanhToan, TrangThai, GhiChu, DaThu |
| `ChiTietDH` | MaDH, MaSP, TenSP, SoLuong, DonGia, ThanhTien |
| `NhapKho` | MaPN, NgayNhap, MaSP, TenSP, SoLuong, GiaNhap, ThanhTien, NhaCungCap, GhiChu, MaNCC, DaTra, HanSuDung |
| `NhaCungCap` | MaNCC, TenNCC, SDT, DiaChi, GhiChu, NgayTao |
| `PhieuThu` | MaPT, NgayThu, MaKH, TenKH, MaDH, SoTien, HinhThuc, GhiChu |
| `PhieuChi` | MaPC, NgayChi, MaNCC, TenNCC, MaPN, SoTien, HinhThuc, GhiChu |
| `CaiDat` | Khoa, GiaTri, MoTa (`lowStockDefault` = mức tồn tối thiểu mặc định, `expiryWarnDays` = số ngày cảnh báo hết hạn, `bankBin` / `bankAccount` / `bankAccountName` = tài khoản nhận tiền cho mã QR) |

- `ThanhToan` (Chưa thanh toán / Thanh toán một phần / Đã thanh toán) do app tự tính từ `DaThu` so với `TongTien`. Còn nợ = `TongTien − DaThu` (đơn đã hủy không tính nợ). Phiếu nhập: còn nợ = `ThanhTien − DaTra`.
- `TonToiThieu` để trống = dùng mức mặc định trong `CaiDat`.

Khi mở Google Sheet dữ liệu, app **tự tạo** sheet nào còn thiếu (kèm dòng tiêu đề, cột SĐT để dạng văn bản). Không đổi tên sheet hay thứ tự cột, và **không thêm cột riêng vào các sheet của app** (app sẽ dùng cuối sheet để thêm cột mới khi nâng cấp).

**Nâng cấp từ bản cũ**: file đang dùng được tự thêm các cột mới (`TonToiThieu`, `DaThu`, `MaNCC`, `DaTra`, `HanSuDung`) và các sheet mới khi mở app; dữ liệu cũ giữ nguyên. Đơn cũ có `ThanhToan` khác *Chưa thanh toán* được coi là đã thu đủ; phiếu nhập cũ được coi là đã trả đủ.

**Google Sheet được chấp nhận khi**: mỗi sheet trong các sheet trên hoặc chưa có, hoặc trống, hoặc có dòng 1 đúng thứ tự cột như bảng trên (được phép thiếu các cột cuối, app sẽ tự thêm). Các sheet khác trong file được giữ nguyên. File sai cấu trúc sẽ bị từ chối (app báo rõ sheet/cột nào sai). File [`data/DB_QLBHONLINE.xlsx`](data/DB_QLBHONLINE.xlsx) là mẫu cấu trúc để tham khảo.

## Cài đặt (khoảng 5 phút, không cần lập trình)

Tên nút theo giao diện Apps Script **tiếng Việt** (tiếng Anh trong ngoặc).

1. Mở <https://script.google.com> → **Dự án mới** (*New project*). Bấm vào tên *Dự án không có tiêu đề* để đặt tên, ví dụ *Quản lý bán hàng*.
2. Dán code:
   - Xóa nội dung file `Code.gs` có sẵn, rồi dán nội dung file [`src/Code.gs`](src/Code.gs) vào.
   - Bấm **+** cạnh chữ **Tệp** (*Files*) → **HTML**, đặt tên là `Index` (đúng chữ hoa I, không gõ `.html`), rồi dán nội dung [`src/Index.html`](src/Index.html) vào.
   - Bấm biểu tượng ⚙️ **Cài đặt dự án** (*Project Settings*) ở cột trái → tích **Hiển thị tệp kê khai "appsscript.json" trong trình chỉnh sửa**. Quay lại **Trình biên tập** (*Editor*, biểu tượng `< >`), mở `appsscript.json`, dán nội dung [`src/appsscript.json`](src/appsscript.json) (đặt múi giờ Việt Nam để tính đúng ngày hết hạn).
3. Bấm 💾 **Lưu dự án** (*Save project*, Ctrl+S). Ở ô chọn hàm trên thanh công cụ chọn `getLicenseStatus` rồi bấm **▷ Chạy** (*Run*) để cấp quyền: **Xem lại quyền** (*Review permissions*) → chọn tài khoản → **Nâng cao** (*Advanced*) → **Đi tới Quản lý bán hàng (không an toàn)** → **Cho phép** (*Allow*; nếu có ô *Chọn tất cả* thì tích rồi bấm **Tiếp tục**). Xem **Nhật ký thực thi** (*Execution log*) không báo lỗi là được.
4. Bấm nút xanh **Triển khai** (*Deploy*) góc trên bên phải → **Triển khai mới** (*New deployment*) → bấm ⚙️ cạnh **Chọn loại** (*Select type*) → **Ứng dụng web** (*Web app*):
   - *Thực thi dưới dạng* (*Execute as*): **Tôi** (email của bạn)
   - *Người có quyền truy cập* (*Who has access*): **Chỉ mình tôi** (hoặc **Bất kỳ ai có Tài khoản Google** nếu muốn nhân viên dùng chung)
   - Bấm **Triển khai** và **Sao chép** **URL ứng dụng web** (*Web app URL*) (lưu lại hoặc ghim lên màn hình điện thoại).
5. Quản trị thêm một dòng cho người dùng trong **file danh sách** (xem mục bên dưới): email Gmail và enddate. Cột link Google Sheet có thể **để trống**: app sẽ tự tạo file dữ liệu.
6. Lần đầu mở app, màn hình **Nhập email đăng ký** hiện ra: nhập tên Gmail (phần trước `@gmail.com`) rồi bấm **Lưu & kiểm tra**. App mở Google Sheet được cấp cho email đó (hoặc tự tạo nếu chưa có link) và tạo các sheet cần thiết.

   File đang dùng hiện ở góc trên bên phải; bấm vào để mở trên Google Sheets. Muốn lấy dữ liệu ra Excel, vào tab **Dữ liệu** bấm **⬇ Tải về Excel**. Người dùng **không tự chọn file dữ liệu**: muốn đổi file thì quản trị sửa link trong file danh sách.

## Đăng ký sử dụng: email Gmail → hạn dùng + file dữ liệu

- Người dùng nhập **email @gmail.com** khi mở app lần đầu (đổi lại được trong tab **Dữ liệu → Tài khoản sử dụng**); chỉ cần gõ tên, app tự thêm `@gmail.com`. Email khác đuôi `@gmail.com` bị từ chối. Email được lưu trong *Script Properties* (`LICENSE_EMAIL`) của dự án Apps Script.
- Mỗi lần mở app, app tìm email đó trong **file danh sách** (hằng số `LICENSE_FILE_ID` đầu file `Code.gs`) và lấy:
  - **enddate**: **ngày hiện tại lớn hơn enddate** → app bị khóa, chỉ hiện màn hình *App đã hết hạn sử dụng*, mọi thao tác đọc/ghi dữ liệu đều bị server từ chối (không chỉ ẩn giao diện). Đúng ngày enddate vẫn dùng được đến hết ngày (theo múi giờ của dự án, mặc định `Asia/Ho_Chi_Minh`). Còn ≤ 7 ngày: hiện thanh nhắc gia hạn ở đầu trang.
  - **link Google Sheet**: file lưu dữ liệu bán hàng của email đó. Lần đầu dùng (hoặc khi link đổi), app kiểm tra cấu trúc rồi tự tạo các sheet còn thiếu.
  - **Link để trống (hoặc danh sách chưa có cột link)**: app **tự tạo** Google Sheet `Dữ liệu bán hàng - <email>` trên Drive của tài khoản triển khai, có sẵn đủ các sheet và dòng tiêu đề, rồi ghi link file đó vào dòng của email trong danh sách (danh sách chưa có cột link thì app thêm cột `Link Google Sheet`). Tài khoản triển khai cần quyền **sửa** file danh sách để ghi được link; không có quyền thì app vẫn dùng file đã tạo, chỉ là danh sách không có link.
  - Email không có trong danh sách, enddate trống/sai, link sai, file sai cấu trúc hoặc không mở được → app bị khóa và báo rõ lý do.
- **Cấu trúc file danh sách**: một dòng tiêu đề (trong 5 dòng đầu) có 3 cột, tên cột không phân biệt hoa thường, có dấu hay không:
  - email: `Email` / `Mail` / `Gmail`
  - ngày hết hạn: `EndDate` / `End date` / `Ngày hết hạn` / `Hết hạn`…
  - link dữ liệu: `Link` / `Link Google Sheet` / `Google Sheet` / `Sheet` / `URL` / `File dữ liệu`…

  Email so khớp không phân biệt hoa thường; một email có nhiều dòng thì lấy dòng có enddate xa nhất. enddate là ô kiểu ngày, hoặc chữ dạng `dd/mm/yyyy`, `dd-mm-yyyy`, `yyyy-mm-dd`. Link là đường dẫn Google Sheet đầy đủ (hoặc chỉ ID file).
- **Quyền**: tài khoản Google triển khai app phải **xem được file danh sách** (nên cho quyền **sửa** để app ghi được link file tự tạo) và **sửa được từng Google Sheet dữ liệu** trong danh sách.
- Gia hạn / đổi file: sửa dòng trong file danh sách, người dùng bấm **↻ Kiểm tra lại** (hoặc mở lại app). Trong lúc đang dùng, kết quả được nhớ tối đa 10 phút. Nếu tạm thời không đọc được file danh sách, app dùng thông tin đọc được lần gần nhất của cùng email.

> ⚠️ Giới hạn của cách này: email do người dùng tự nhập, nên ai biết một email còn hạn trong danh sách đều có thể nhập email đó (và dùng file dữ liệu của email đó). Người có quyền sửa code Apps Script cũng có thể bỏ đoạn kiểm tra. Người được quyền xem file danh sách sẽ thấy email, hạn và link của mọi khách trong file.

## Dùng trên điện thoại như một app

Giao diện tự chuyển sang dạng điện thoại: menu ở đáy màn hình, danh sách hiện dạng thẻ, form mở toàn màn hình.

1. Gửi **URL ứng dụng web** (bước 4 ở trên) sang điện thoại, ví dụ qua Zalo, email hoặc mã QR.
2. Mở link bằng trình duyệt và đăng nhập **đúng tài khoản Google** đã triển khai app.
3. Thêm vào màn hình chính:
   - **iPhone (Safari)**: bấm nút **Chia sẻ** ⬆️ → **Thêm vào MH chính** → **Thêm**.
   - **Android (Chrome)**: bấm **⋮** → **Thêm vào màn hình chính** → **Thêm**.

Biểu tượng app sẽ nằm trên màn hình chính (lúc bấm **Thêm** có thể sửa tên, ví dụ *Bán hàng*); bấm vào là mở app.

**Lưu ý:**
- App cần có mạng, vì dữ liệu đọc/ghi trực tiếp trên Google Sheets.
- Nếu điện thoại đăng nhập **nhiều tài khoản Google**, Apps Script hay báo lỗi *"Không thể mở tệp"*. Khi đó hãy mở link trong tab ẩn danh, hoặc chỉ giữ một tài khoản Google trong trình duyệt.
- Muốn nhân viên dùng chung: lúc triển khai chọn *Người có quyền truy cập* là **Bất kỳ ai có tài khoản Google**. App vẫn chạy bằng quyền của bạn, nên chỉ cần bạn có quyền với file Sheet. Ai có link đều vào được app, nên chỉ gửi link cho người tin cậy.

> Khi sửa code: dán code mới → **Lưu dự án** → **Triển khai → Quản lý các bản triển khai** (*Manage deployments*) → chọn bản đang dùng → ✏️ **Chỉnh sửa** → ô **Phiên bản** chọn **Phiên bản mới** (*New version*) → **Triển khai**. URL giữ nguyên. (Đừng dùng *Triển khai mới*: cách đó tạo URL khác.)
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

## Trang web trên GitHub Pages

Thư mục [`docs/`](docs/) là trang web tĩnh để đưa lên GitHub Pages (địa chỉ dạng `https://<tên-tài-khoản>.github.io/qlbhonline/`):

- `index.html`: **trang mở app**. Lần đầu hỏi *URL ứng dụng web* Apps Script (dạng `https://script.google.com/macros/s/…/exec`) rồi nhớ trên trình duyệt; sau đó mở app thật trong trang. Muốn mọi người dùng chung một link, điền URL vào `docs/config.js` (`window.APP_URL = '…'`). Trên iPhone/iPad và Safari, trình duyệt chặn đăng nhập Google trong khung nhúng nên trang hiện nút mở app trực tiếp.
- `demo.html`: **bản dùng thử** với dữ liệu mẫu, chạy hoàn toàn trong trình duyệt, không đụng tới Google Sheet nào.

App thật vẫn chạy trên Google Apps Script (GitHub Pages chỉ phục vụ trang tĩnh, không chạy được `Code.gs`); dữ liệu vẫn ở Google Sheets.

**Bật GitHub Pages** (chủ repo, quyền quản trị): **Settings → Pages → Build and deployment → Source: Deploy from a branch**, chọn nhánh `main`, thư mục `/docs`, **Save**. Vài phút sau trang có ở địa chỉ GitHub hiện ra. Repo riêng tư cần gói GitHub trả phí mới bật được Pages, và trang Pages luôn công khai.

**Sau khi sửa app**: chép `Code.gs`/`Index.html` lên Apps Script và triển khai phiên bản mới như thường lệ; chạy lại lệnh dưới để cập nhật bản dùng thử, rồi commit `docs/demo.html`:

```powershell
powershell -ExecutionPolicy Bypass -File dev\build-demo.ps1
```

## Lưu ý

- Hàng nghìn đơn vẫn chạy tốt. Khi dữ liệu rất lớn (hàng chục nghìn dòng), app sẽ chậm dần do mỗi lần tải đọc toàn bộ sheet; khi đó nên lưu trữ đơn cũ sang file khác.
- Có thể sửa dữ liệu trực tiếp trên Sheet, nhưng nên sửa tồn kho và công nợ qua app (nhập kho, hủy đơn, thu nợ, trả nợ) để số liệu khớp và có phiếu thu/chi đối chiếu.
- Ghi dữ liệu dùng khóa (`LockService`) nên nhiều người tạo đơn cùng lúc không bị trùng mã.
