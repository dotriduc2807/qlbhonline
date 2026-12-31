/**
 * QUẢN LÝ BÁN HÀNG ONLINE - Backend Google Apps Script
 * Dữ liệu lưu trên Google Sheets (mỗi bảng là một sheet).
 */

/*
 * Cột mới luôn được thêm vào CUỐI sheet: file dữ liệu cũ sẽ tự được bổ sung tiêu đề khi mở app.
 */
const SHEETS = {
  SanPham:    ['MaSP', 'TenSP', 'DanhMuc', 'DonVi', 'GiaNhap', 'GiaBan', 'TonKho', 'GhiChu', 'NgayTao',
               'TonToiThieu', 'HanSuDung'],
  KhachHang:  ['MaKH', 'TenKH', 'SDT', 'DiaChi', 'Email', 'GhiChu', 'NgayTao'],
  DonHang:    ['MaDH', 'NgayDat', 'MaKH', 'TenKH', 'SDT', 'DiaChi', 'KenhBan', 'TamTinh', 'GiamGia',
               'PhiShip', 'TongTien', 'ThanhToan', 'TrangThai', 'GhiChu', 'DaThu'],
  ChiTietDH:  ['MaDH', 'MaSP', 'TenSP', 'SoLuong', 'DonGia', 'ThanhTien'],
  NhapKho:    ['MaPN', 'NgayNhap', 'MaSP', 'TenSP', 'SoLuong', 'GiaNhap', 'ThanhTien', 'NhaCungCap', 'GhiChu',
               'MaNCC', 'DaTra', 'HanSuDung'],
  NhaCungCap: ['MaNCC', 'TenNCC', 'SDT', 'DiaChi', 'GhiChu', 'NgayTao'],
  PhieuThu:   ['MaPT', 'NgayThu', 'MaKH', 'TenKH', 'MaDH', 'SoTien', 'HinhThuc', 'GhiChu'],
  PhieuChi:   ['MaPC', 'NgayChi', 'MaNCC', 'TenNCC', 'MaPN', 'SoTien', 'HinhThuc', 'GhiChu'],
  CaiDat:     ['Khoa', 'GiaTri', 'MoTa'],
};

const STATUSES = ['Mới', 'Đang xử lý', 'Đang giao', 'Hoàn thành', 'Đã hủy'];
const CANCELLED = 'Đã hủy';
const PAY_STATUS = ['Chưa thanh toán', 'Thanh toán một phần', 'Đã thanh toán'];
const PAY_METHODS = ['Tiền mặt', 'Chuyển khoản', 'COD', 'Khác'];
const CHANNELS = ['Facebook', 'Zalo', 'Shopee', 'TikTok Shop', 'Lazada', 'Website', 'Tại cửa hàng', 'Khác'];
const SETTINGS_DEFAULT = { lowStockDefault: 5, expiryWarnDays: 30 };
const SETTINGS_DESC = {
  lowStockDefault: 'Mức tồn kho tối thiểu mặc định: tồn kho bằng hoặc thấp hơn mức này sẽ được cảnh báo nhập hàng',
  expiryWarnDays: 'Số ngày cảnh báo hết hạn: lô hàng còn hạn ít hơn hoặc bằng số ngày này sẽ được cảnh báo',
  bankBin: 'Mã ngân hàng (BIN, 6 số) của tài khoản nhận tiền, dùng cho mã QR thanh toán VietQR',
  bankAccount: 'Số tài khoản nhận tiền (mã QR thanh toán)',
  bankAccountName: 'Tên chủ tài khoản nhận tiền (in hoa, không dấu)',
};
/** Cài đặt dạng chữ: tài khoản nhận tiền cho mã QR thanh toán. Để trống = không dùng QR. */
const SETTINGS_TEXT_DEFAULT = { bankBin: '', bankAccount: '', bankAccountName: '' };

/* ======================= Web app & menu ======================= */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Quản lý bán hàng online')
    // Chỉ dùng thẻ viewport: Apps Script từ chối nhiều thẻ meta khác
    // ("Thẻ meta bạn chỉ định không được cho phép trong ngữ cảnh này").
    // Thêm vào màn hình chính điện thoại vẫn được, không cần thẻ riêng.
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    // Cho phép trang trên GitHub Pages (docs/index.html) nhúng app vào khung
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * API cho trang web trên GitHub Pages (docs/index.html, web/remote.js). Trình duyệt gửi
 *   POST <URL ứng dụng web>  body (text): {"fn": "<tên hàm>", "args": [...], "email": "<gmail của người dùng>", "token": "<phiên đăng nhập PIN>"}
 * và nhận {"ok": true, "result": ...} hoặc {"ok": false, "error": "..."}.
 * Bản triển khai phải để "Người có quyền truy cập: Bất kỳ ai" thì trang web mới gọi được.
 */
const PUBLIC_API = ['getLicenseStatus', 'setLicenseEmail', 'getBootstrap', 'saveBankSettings', 'saveSettings',
  'getDataFileInfo', 'saveProduct', 'deleteProduct', 'saveCustomer', 'deleteCustomer', 'recordCustomerPayment',
  'saveSupplier', 'deleteSupplier', 'recordSupplierPayment', 'createOrder', 'getOrderItems', 'updateOrder',
  'importStock', 'updateImportExpiry', 'getMonthlyReport', 'exportMonthlyReport', 'getReport'];
function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const name = String(req.fn || '');
    if (PUBLIC_API.indexOf(name) < 0) throw new Error('Không có hàm ' + name + '.');
    const fn = globalThis[name];
    requestEmail_ = normEmail_(req.email);
    if (requestEmail_ && name !== 'setLicenseEmail') requestEmail_ = gmail_(requestEmail_);
    requestId_ = str_(req.rid).slice(0, 60);
    requestToken_ = str_(req.token);
    licenseMemo_ = null; ssMemo_ = null;
    const result = fn.apply(null, Array.isArray(req.args) ? req.args : []);
    out = { ok: true, result: result === undefined ? null : result };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  } finally {
    requestEmail_ = null; requestId_ = ''; requestToken_ = '';
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/** Giao diện mở trực tiếp trên Apps Script (doGet) gọi qua đây để gửi kèm phiên đăng nhập bằng mã PIN. */
function appCall(name, args, token) {
  if (PUBLIC_API.indexOf(name) < 0) throw new Error('Không có hàm ' + name + '.');
  requestToken_ = str_(token);
  return globalThis[name].apply(null, Array.isArray(args) ? args : []);
}

/** Trang web: file app tạo trên Drive của chủ app phải mở được bằng link (người dùng không có tài khoản trong app). */
function shareByLink_(id, canEdit) {
  if (requestEmail_ === null) return;
  try {
    DriveApp.getFileById(id).setSharing(DriveApp.Access.ANYONE_WITH_LINK,
      canEdit ? DriveApp.Permission.EDIT : DriveApp.Permission.VIEW);
  } catch (e) {
    console.log('Không chia sẻ được file ' + id + ': ' + e.message);
  }
}

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Bán hàng')
    .addItem('Khởi tạo các sheet', 'setup')
    .addToUi();
}

/** Chạy 1 lần để tạo các sheet cùng dòng tiêu đề. */
function setup() {
  ensureSheets_();
}

/* ======================= Bản quyền & file dữ liệu theo email ======================= */
/*
 * Người dùng nhập email @gmail.com (lưu ở Script Properties: LICENSE_EMAIL).
 * App tìm email đó trong file danh sách (LICENSE_FILE_ID) và lấy:
 *   - enddate: hôm nay (theo múi giờ của script) > enddate -> khóa app, mọi API dữ liệu đều bị từ chối
 *   - link Google Sheet: file dữ liệu của email đó (người dùng không tự chọn file)
 *   - mã PIN (cột tùy chọn): có điền thì phải nhập đúng PIN mới vào được; để trống thì chỉ cần email
 * Email không có trong danh sách, enddate trống/sai, hoặc link sai -> cũng khóa.
 * Link trống (hoặc danh sách chưa có cột link) -> app tự tạo Google Sheet dữ liệu với đủ các sheet và ghi link vào danh sách.
 * Tài khoản triển khai app phải có quyền XEM file danh sách (SỬA để ghi link) và quyền SỬA file dữ liệu.
 */
const LICENSE_FILE_ID = '1_6kSZpdJ5EeQezrnjYTbUa-8m_7AiIT9Iu7DOS_XeEQ';
const LICENSE_TAG = '[LICENSE] ';        // tiền tố lỗi để giao diện biết phải hiện màn hình khóa
const LICENSE_CACHE_SECONDS = 600;       // đọc lại file danh sách tối đa 10 phút/lần
const LICENSE_WARN_DAYS = 7;             // nhắc gia hạn khi còn <= 7 ngày
const EMAIL_DOMAIN = '@gmail.com';
/**
 * Email gửi kèm từng yêu cầu của trang web trên GitHub Pages (doPost). Mỗi trình duyệt nhớ email của mình,
 * nên nhiều người dùng chung một bản triển khai được. null = mở app trực tiếp trên Apps Script (doGet):
 * email lấy từ Script Properties như trước.
 */
let requestEmail_ = null;
/** Mã của lệnh ghi do trang web gửi kèm. Mạng rớt, trang web gửi lại cùng mã thì trả kết quả cũ, không ghi lần hai (withLock_). */
let requestId_ = '';

/** Phiên đăng nhập gửi kèm yêu cầu: nhận được khi nhập đúng mã PIN (setLicenseEmail). */
let requestToken_ = '';

let licenseMemo_ = null; // kết quả kiểm tra trong một lần gọi server
let ssMemo_ = null;      // file dữ liệu đã mở trong một lần gọi server

/** Chuẩn hóa tiêu đề cột: thường, bỏ dấu, bỏ khoảng trắng/gạch. */
function headerKey_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/[\s_\-.:]/g, '');
}
const LICENSE_EMAIL_HEADERS = ['email', 'mail', 'gmail', 'emaildangky', 'taikhoan'];
const LICENSE_END_HEADERS = ['enddate', 'ngayhethan', 'hethan', 'hansudung', 'ngayketthuc', 'expire', 'expiry',
  'expiredate', 'expirydate', 'expirationdate', 'end'];
const LICENSE_LINK_HEADERS = ['link', 'linksheet', 'linkgooglesheet', 'googlesheet', 'googlesheetlink', 'sheet',
  'sheetlink', 'sheeturl', 'url', 'linkfile', 'filedulieu', 'linkdulieu', 'linkfiledulieu', 'dulieu', 'file',
  'spreadsheet', 'spreadsheeturl', 'datasheet', 'data', 'linkdb', 'linkbd', 'db', 'database', 'filedb', 'sheetdb',
  'linkdata', 'linkdatabase'];

const LICENSE_PIN_HEADERS = ['pin', 'mapin', 'pincode', 'sopin', 'matkhau', 'password'];

function findCol_(keys, names) { return keys.findIndex(function (k) { return names.indexOf(k) >= 0; }); }
/** Cột link file dữ liệu: tên có sẵn trong danh sách, nếu không thì cột đầu tiên có tên bắt đầu bằng "link" (linkDB, link file...). */
function findLinkCol_(keys) {
  const c = findCol_(keys, LICENSE_LINK_HEADERS);
  return c >= 0 ? c : keys.findIndex(function (k) { return /^link/.test(k); });
}

/**
 * Chuẩn hóa email: chỉ nhận Gmail. Nhập "tencuahang" thì tự thêm @gmail.com.
 * Ném lỗi nếu không phải địa chỉ @gmail.com hợp lệ.
 */
function gmail_(input) {
  let e = str_(input).toLowerCase().replace(/\s+/g, '');
  if (e && e.indexOf('@') < 0) e += EMAIL_DOMAIN;
  if (!/^[a-z0-9](?:[a-z0-9.+_-]{0,62}[a-z0-9])?@gmail\.com$/.test(e)) {
    throw new Error(e.indexOf('@') > 0 && !/@gmail\.com$/.test(e)
      ? 'Chỉ dùng email có đuôi @gmail.com.'
      : 'Email không hợp lệ. Nhập tên Gmail, ví dụ: tencuahang@gmail.com');
  }
  return e;
}
function normEmail_(e) { return str_(e).toLowerCase(); }

/** Lấy ID từ link Google Sheet (hoặc chính ID). '' nếu không hợp lệ. */
function sheetIdOf_(urlOrId) {
  const s = str_(urlOrId);
  const m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/) || s.match(/\/d\/([a-zA-Z0-9_-]+)/);
  const id = m ? m[1] : s;
  return /^[a-zA-Z0-9_-]{20,}$/.test(id) ? id : '';
}

/**
 * Tìm email trong file danh sách. Trả về { end: 'yyyy-MM-dd' | '', link: '...', pin: '...' }.
 * Email có nhiều dòng -> lấy dòng có enddate xa nhất (link lấy theo dòng đó, trống thì lấy link ở dòng khác).
 * Ném lỗi nếu không đọc được file hoặc file thiếu cột.
 */
function lookupLicense_(email) {
  const file = SpreadsheetApp.openById(LICENSE_FILE_ID);
  let best = null, anyLink = '', anyPin = '', structureOk = false;
  file.getSheets().forEach(function (sh) {
    if (structureOk) return;
    const values = sh.getDataRange().getValues();
    // Dòng tiêu đề nằm trong 5 dòng đầu
    for (let h = 0; h < Math.min(5, values.length); h++) {
      const keys = values[h].map(headerKey_);
      const ce = findCol_(keys, LICENSE_EMAIL_HEADERS), cd = findCol_(keys, LICENSE_END_HEADERS);
      if (ce < 0 || cd < 0) continue;
      const cl = findLinkCol_(keys), cp = findCol_(keys, LICENSE_PIN_HEADERS);
      structureOk = true;
      for (let r = h + 1; r < values.length; r++) {
        if (normEmail_(values[r][ce]) !== email) continue;
        let link = cl >= 0 ? str_(values[r][cl]) : '';
        if (link && !sheetIdOf_(link)) {
          // Ô chứa chip tệp / chữ gắn liên kết: lấy URL của liên kết thay cho chữ hiển thị
          try {
            const url = sh.getRange(r + 1, cl + 1).getRichTextValue().getLinkUrl();
            if (url) link = url;
          } catch (e) { /* giữ nguyên chữ, sẽ báo link không hợp lệ */ }
        }
        if (link && !anyLink) anyLink = link;
        const pin = cp >= 0 ? str_(values[r][cp]) : '';
        if (pin && !anyPin) anyPin = pin; // email có nhiều dòng: chỉ một dòng có PIN cũng phải nhập PIN
        let d;
        try { d = parseDay_(values[r][cd], 'enddate'); } catch (e) { d = ''; }
        if (!d) continue;
        const key = fmt_(d, 'yyyy-MM-dd');
        // Vị trí ô link của dòng (để ghi link file tự tạo vào danh sách); cột link chưa có thì ghi vào cột trống kế bên
        const at = { sheet: sh.getName(), row: r + 1, col: cl >= 0 ? cl + 1 : values[h].length + 1, header: cl < 0 ? h + 1 : 0 };
        if (!best || key > best.end) best = { end: key, link: link, pin: pin, at: at };
      }
      break;
    }
  });
  if (!structureOk) throw new Error('File danh sách không có cột email và enddate.');
  return { end: best ? best.end : '', link: (best && best.link) || anyLink, pin: (best && best.pin) || anyPin, at: best ? best.at : null };
}

/**
 * Trạng thái: { ok, kind, email, endDate ('yyyy-MM-dd'), daysLeft, dataFileId, reason, warn }.
 * kind: 'ok' | 'noemail' | 'unregistered' | 'pin' (chưa nhập đúng PIN) | 'expired' | 'nodata' | 'error'.
 * force = true: bỏ qua bộ nhớ tạm, đọc lại file danh sách ngay.
 */
function licenseStatus_(force) {
  if (licenseMemo_ && !force) return licenseMemo_;
  const props = PropertiesService.getScriptProperties();
  const email = normEmail_(requestEmail_ !== null ? requestEmail_ : props.getProperty('LICENSE_EMAIL'));
  const st = { ok: false, kind: 'error', email: email, endDate: '', daysLeft: null, dataFileId: '', reason: '', warn: false };
  const done = function (kind, reason) { st.kind = kind; st.reason = reason || ''; return (licenseMemo_ = st); };
  if (!email) return done('noemail', 'Nhập email @gmail.com đã đăng ký để bắt đầu sử dụng app.');

  const cache = CacheService.getScriptCache();
  const cacheKey = 'lic3:' + email;
  let info = force ? null : JSON.parse(cache.get(cacheKey) || 'null');
  if (!info) {
    try {
      info = lookupLicense_(email);
      cache.put(cacheKey, JSON.stringify(info), LICENSE_CACHE_SECONDS);
      props.setProperty('LICENSE_LAST:' + email, JSON.stringify({ email: email, info: info }));
    } catch (e) {
      // Không đọc được file (mạng, quyền...): dùng thông tin đọc được lần gần nhất của chính email này
      const last = JSON.parse(props.getProperty('LICENSE_LAST:' + email) || 'null');
      if (last && last.email === email && last.info && last.info.pin !== undefined) {
        info = last.info;
      } else {
        return done('error', 'Không đọc được danh sách đăng ký: ' + String(e.message).replace(/\.?\s*$/, '.') +
          ' Tài khoản triển khai app cần có quyền xem file danh sách.');
      }
    }
  }
  if (!info.end) return done('unregistered', 'Email ' + email + ' chưa được đăng ký sử dụng app (không có trong danh sách).');

  // Kiểm tra PIN trước khi trả về bất kỳ thông tin nào của email. st.pin chỉ dùng trong server (publicLicense_ bỏ đi)
  st.pin = info.pin; st.hasPin = !!info.pin;
  if (info.pin && requestToken_ !== pinToken_(email, info.pin)) return done('pin', 'Nhập mã PIN của email ' + email + ' để tiếp tục.');

  const today = fmt_(new Date(), 'yyyy-MM-dd');
  st.endDate = info.end;
  st.daysLeft = Math.round((Date.UTC.apply(null, ymdParts_(info.end)) - Date.UTC.apply(null, ymdParts_(today))) / 86400000);
  if (today > info.end) return done('expired', 'App đã hết hạn sử dụng từ ngày ' + viDate_(info.end) + '. Vui lòng liên hệ để gia hạn.');

  if (info.link) {
    st.dataFileId = sheetIdOf_(info.link);
    if (!st.dataFileId) return done('nodata', 'Link Google Sheet dữ liệu của email ' + email + ' trong danh sách không hợp lệ.');
  } else {
    // Chưa được cấp link: dùng file app đã tự tạo cho email này (trống = sẽ tạo ở lần mở dữ liệu đầu tiên)
    st.dataFileId = props.getProperty('DATA_AUTO:' + email) || '';
    st.autoData = true;
    st.linkAt = info.at || null;
  }
  st.ok = true;
  st.warn = st.daysLeft <= LICENSE_WARN_DAYS;
  return done('ok');
}
function ymdParts_(s) { const p = s.split('-').map(Number); return [p[0], p[1] - 1, p[2]]; }
function viDate_(s) { const p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }

function requireLicense_() {
  const st = licenseStatus_();
  if (!st.ok) throw new Error(LICENSE_TAG + st.reason);
  return st;
}

/** API: trạng thái (force = đọc lại file danh sách ngay, dùng cho nút "Kiểm tra lại"). */
function getLicenseStatus(force) {
  return publicLicense_(licenseStatus_(!!force));
}

/* ----- Mã PIN: cột "PIN" trong file danh sách, chủ app đặt và đổi ----- */
const PIN_MAX_FAILS = 5;            // sai quá số lần này thì khóa đăng nhập email đó một lúc (phiên đang dùng không bị ảnh hưởng)
const PIN_LOCK_SECONDS = 15 * 60;

/** Ô số trên Google Sheets mất số 0 ở đầu (012345 -> 12345): bỏ số 0 đầu ở cả hai bên khi so. */
function pinKey_(pin) { return str_(pin).replace(/\s+/g, '').replace(/^0+(?=\d)/, ''); }

/** Phiên đăng nhập: chữ ký của email + PIN. Đổi PIN trong danh sách là mọi phiên cũ hết hiệu lực. */
function pinToken_(email, pin) {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('PIN_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('PIN_SECRET', secret);
  }
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(email + '|' + pinKey_(pin), secret));
}

/** So PIN người dùng nhập; đúng thì trả về phiên đăng nhập, sai thì ném lỗi. Đếm số lần sai theo email để chống dò mã. */
function loginPin_(email, realPin, input) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000); // nhiều lần thử cùng lúc vẫn đếm đủ
  try {
    const cache = CacheService.getScriptCache(), key = 'pinfail:' + email;
    const fails = Number(cache.get(key)) || 0;
    if (fails >= PIN_MAX_FAILS) throw new Error('Nhập sai mã PIN quá nhiều lần. Thử lại sau 15 phút.');
    if (pinKey_(input) !== pinKey_(realPin)) {
      cache.put(key, String(fails + 1), PIN_LOCK_SECONDS);
      const left = PIN_MAX_FAILS - fails - 1;
      throw new Error('Mã PIN không đúng. ' + (left ? 'Còn ' + left + ' lần thử.' : 'Thử lại sau 15 phút.'));
    }
    cache.remove(key);
    return pinToken_(email, realPin);
  } finally {
    lock.releaseLock();
  }
}

/**
 * API: chọn email @gmail.com (kèm mã PIN nếu email có đặt PIN) rồi kiểm tra ngay. Không bị chặn khi app đang khóa.
 * Đúng PIN: kết quả có thêm token để trình duyệt gửi kèm các lần sau, không phải nhập lại PIN.
 */
function setLicenseEmail(email, pin) {
  email = gmail_(email);
  // Trang web: email nhớ trên trình duyệt của người dùng, server chỉ kiểm tra
  if (requestEmail_ !== null) requestEmail_ = email;
  else PropertiesService.getScriptProperties().setProperty('LICENSE_EMAIL', email);
  licenseMemo_ = null; ssMemo_ = null;
  let st = licenseStatus_(true), token = '';
  if (st.pin && str_(pin)) { // đã nhập PIN thì luôn kiểm tra, kể cả khi trình duyệt còn phiên cũ
    token = requestToken_ = loginPin_(email, st.pin, pin);
    licenseMemo_ = null;
    st = licenseStatus_();
  }
  const out = publicLicense_(st);
  if (token) out.token = token;
  return out;
}

/** Thông tin gửi về trình duyệt (không cần ID file dữ liệu). */
function publicLicense_(st) {
  const o = Object.assign({}, st);
  delete o.dataFileId; delete o.linkAt; delete o.pin;
  return o;
}

/**
 * Email còn hạn nhưng chưa được cấp link: tự tạo Google Sheet dữ liệu (trên Drive của tài khoản triển khai app)
 * với đủ các sheet cần thiết, nhớ lại cho email này, và ghi link vào dòng của email trong file danh sách
 * (nếu tài khoản triển khai có quyền sửa file danh sách; không có quyền thì vẫn dùng bình thường).
 */
function createDataFile_(lic) {
  const props = PropertiesService.getScriptProperties();
  const key = 'DATA_AUTO:' + lic.email;
  const lock = LockService.getScriptLock();
  const locked = lock.tryLock(20000); // tránh hai lần gọi cùng lúc tạo 2 file
  let ss;
  try {
    const existing = props.getProperty(key); // lần gọi khác vừa tạo xong
    if (existing) {
      ss = SpreadsheetApp.openById(existing);
    } else {
      ss = SpreadsheetApp.create('Dữ liệu bán hàng - ' + lic.email);
      ensureSheets_(ss);
      const blank = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1');
      if (blank && ss.getSheets().length > 1 && blank.getLastRow() === 0) ss.deleteSheet(blank);
      props.setProperty(key, ss.getId());
      shareByLink_(ss.getId(), true);
    }
    props.setProperty('DATA_CHECKED:' + ss.getId(), '1');
  } finally {
    if (locked) lock.releaseLock();
  }
  writeLinkBack_(lic, ss.getUrl());
  return ss;
}

/** Ghi link file dữ liệu tự tạo vào file danh sách. Lỗi (không có quyền sửa...) thì bỏ qua. */
function writeLinkBack_(lic, url) {
  const at = lic.linkAt;
  if (!at) return;
  try {
    const sh = SpreadsheetApp.openById(LICENSE_FILE_ID).getSheetByName(at.sheet);
    if (!sh) return;
    if (at.header) sh.getRange(at.header, at.col).setValue('Link Google Sheet'); // danh sách chưa có cột link
    const cell = sh.getRange(at.row, at.col);
    if (str_(cell.getValue())) return; // quản trị đã điền link khác: giữ nguyên
    cell.setValue(url);
    CacheService.getScriptCache().remove('lic3:' + lic.email);
  } catch (e) {
    console.log('Không ghi được link vào file danh sách: ' + e.message);
  }
}

/* ======================= Helpers ======================= */

/** File dữ liệu: lấy theo link của email đăng ký trong file danh sách. */
function ss_() {
  return trySS_();
}

function trySS_() {
  const lic = requireLicense_(); // mọi API đọc/ghi dữ liệu đều đi qua đây -> hết hạn là bị chặn hết
  if (ssMemo_) return ssMemo_;
  if (!lic.dataFileId) return (ssMemo_ = createDataFile_(lic));
  let ss;
  try {
    ss = SpreadsheetApp.openById(lic.dataFileId);
  } catch (e) {
    throw new Error(LICENSE_TAG + 'Không mở được Google Sheet dữ liệu của email ' + lic.email +
      '. Tài khoản triển khai app cần có quyền sửa file này.');
  }
  // File mới (lần đầu dùng, hoặc link trong danh sách vừa đổi): kiểm tra cấu trúc rồi tạo các sheet còn thiếu
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('DATA_CHECKED:' + lic.dataFileId) && props.getProperty('DATA_CHECKED') !== lic.dataFileId) {
    try {
      checkLayout_(ss);
    } catch (e) {
      throw new Error(LICENSE_TAG + 'Google Sheet dữ liệu của email ' + lic.email + ' ' +
        e.message.replace(/^File /, ''));
    }
    ensureSheets_(ss);
    // Nhớ theo từng file: nhiều email dùng chung bản triển khai thì không phải kiểm tra lại mỗi lần đổi người
    props.setProperty('DATA_CHECKED:' + lic.dataFileId, '1');
  }
  return (ssMemo_ = ss);
}

function ensureSheets_(target) {
  const ss = target || ss_();
  Object.keys(SHEETS).forEach(function (name) {
    const headers = SHEETS[name];
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
    } else {
      // File của phiên bản cũ thiếu các cột mới ở cuối -> bổ sung tiêu đề (dữ liệu cũ giữ nguyên)
      const have = headerRow_(sh);
      if (have.length < headers.length && have.every(function (h, i) { return h === headers[i]; })) {
        sh.getRange(1, have.length + 1, 1, headers.length - have.length)
          .setValues([headers.slice(have.length)]).setFontWeight('bold');
      }
    }
    // Cột SĐT để dạng văn bản, tránh mất số 0 ở đầu (0901... -> 901...)
    const sdt = headers.indexOf('SDT');
    if (sdt >= 0) sh.getRange(1, sdt + 1, sh.getMaxRows(), 1).setNumberFormat('@');
  });
}

/** Dòng tiêu đề của sheet (bỏ các ô trống ở cuối). */
function headerRow_(sh) {
  const w = sh.getLastColumn();
  if (!w) return [];
  const row = sh.getRange(1, 1, 1, w).getValues()[0].map(function (v) { return String(v).trim(); });
  while (row.length && row[row.length - 1] === '') row.pop();
  return row;
}

function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Không tìm thấy sheet "' + name + '". Hãy chạy hàm setup().');
  return sh;
}

function toClient_(v) {
  return v instanceof Date ? v.toISOString() : v;
}

/** Đọc toàn bộ sheet thành mảng object; _row là số dòng thực trên sheet. */
function readTable_(name) {
  const values = sheet_(name).getDataRange().getValues();
  if (lastRows_) lastRows_[name] = values.length;
  return tableOf_(values);
}
/**
 * Số dòng của từng sheet đã đọc trong lần ghi hiện tại (chỉ dùng khi đang giữ khóa, xem withLock_).
 * Hỏi lại Google Sheets sau khi đã ghi sẽ buộc nó lưu ngay lập tức, mỗi lần mất vài trăm ms:
 * các hàm ghi vì vậy đọc hết trước, rồi mới ghi một lượt.
 */
let lastRows_ = null;
function lastRow_(name) {
  if (!lastRows_) return sheet_(name).getLastRow();
  if (lastRows_[name] === undefined) lastRows_[name] = sheet_(name).getLastRow();
  return lastRows_[name];
}
function tableOf_(values) {
  if (values.length < 2) return [];
  const headers = values[0];
  const out = [];
  for (let r = 1; r < values.length; r++) {
    const row = values[r];
    if (row.every(function (c) { return c === '' || c === null; })) continue;
    const obj = { _row: r + 1 };
    headers.forEach(function (h, i) { obj[h] = toClient_(row[i]); });
    out.push(obj);
  }
  return out;
}

const DATE_FIELDS = { NgayTao: 1, NgayDat: 1, NgayNhap: 1, NgayThu: 1, NgayChi: 1, HanSuDung: 1 };

function rowOf_(name, obj) {
  return SHEETS[name].map(function (h) {
    const v = obj[h];
    if (v === undefined || v === null) return '';
    // Ngày được gửi về client dạng chuỗi ISO -> ghi lại dạng Date để sheet giữ kiểu ngày
    if (DATE_FIELDS[h] && typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) return new Date(v);
    return v;
  });
}

/**
 * Ngày (không có giờ) từ client: '' -> '', 'YYYY-MM-DD' -> Date 00:00 giờ địa phương,
 * chuỗi ISO hoặc Date giữ nguyên. Sai định dạng thì báo lỗi.
 */
function parseDay_(v, label) {
  if (v === undefined || v === null || v === '') return '';
  if (v instanceof Date) return v;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (/^\d{4}-\d\d-\d\dT/.test(s) && !isNaN(new Date(s))) return new Date(s);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/); // dd/mm/yyyy, dd-mm-yyyy, dd.mm.yyyy
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  throw new Error((label || 'Ngày') + ' không hợp lệ: ' + s);
}

function writeRow_(name, rowNum, obj) {
  sheet_(name).getRange(rowNum, 1, 1, SHEETS[name].length).setValues([rowOf_(name, obj)]);
}

function appendRows_(name, objs) {
  if (!objs.length) return;
  const last = lastRow_(name);
  sheet_(name).getRange(last + 1, 1, objs.length, SHEETS[name].length)
    .setValues(objs.map(function (o) { return rowOf_(name, o); }));
  if (lastRows_) lastRows_[name] = last + objs.length;
}

function findBy_(rows, field, value) {
  value = String(value);
  for (let i = 0; i < rows.length; i++) if (String(rows[i][field]) === value) return rows[i];
  return null;
}

function nextId_(rows, field, prefix, width) {
  let max = 0;
  rows.forEach(function (r) {
    const m = String(r[field]).match(/(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  return prefix + String(max + 1).padStart(width, '0');
}

/** Sinh liên tiếp nhiều mã (vd. nhiều phiếu thu trong một lần ghi). */
function idMaker_(rows, field, prefix, width) {
  let next = parseInt(nextId_(rows, field, '', width), 10);
  return function () { return prefix + String(next++).padStart(width, '0'); };
}

function money_(n) {
  return String(Math.round(num_(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' ₫';
}

function sameText_(a, b) {
  return str_(a).toLowerCase() === str_(b).toLowerCase();
}

function num_(v) {
  const n = Number(String(v === undefined || v === null ? '' : v).replace(/[,\s]/g, ''));
  return isFinite(n) ? n : 0;
}

function str_(v) {
  return v === undefined || v === null ? '' : String(v).trim();
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  lastRows_ = {};
  try {
    const cache = requestId_ ? CacheService.getScriptCache() : null, key = 'rid:' + requestId_;
    const done = cache && cache.get(key);
    if (done) return JSON.parse(done);
    const result = fn();
    SpreadsheetApp.flush(); // lưu xong mới nhả khóa: lần ghi kế tiếp luôn đọc được dữ liệu mới
    if (cache) {
      try { cache.put(key, JSON.stringify(result === undefined ? null : result), 600); } catch (e) { console.log('Không nhớ được kết quả: ' + e.message); }
    }
    return result;
  } finally {
    lastRows_ = null;
    lock.releaseLock();
  }
}

function clean_(obj) {
  const o = {};
  // Date -> chuỗi ISO: google.script.run không trả được object Date về trình duyệt
  Object.keys(obj).forEach(function (k) { if (k !== '_row') o[k] = toClient_(obj[k]); });
  return o;
}

/* ======================= API: dữ liệu chung ======================= */

/**
 * Đọc mỗi sheet đúng một lần (mỗi lần gọi Google Sheets mất vài trăm ms). Trả về { tên sheet: mảng object },
 * hoặc null nếu có sheet còn thiếu / thiếu cột tiêu đề.
 */
function readAll_(ss) {
  const out = {};
  const ok = Object.keys(SHEETS).every(function (name) {
    const sh = ss.getSheetByName(name);
    if (!sh) return false;
    const values = sh.getDataRange().getValues();
    const head = values[0] || [];
    if (!SHEETS[name].every(function (h, i) { return str_(head[i]) === h; })) return false;
    out[name] = tableOf_(values);
    return true;
  });
  return ok ? out : null;
}

/**
 * Toàn bộ dữ liệu cho giao diện, kèm báo cáo tổng quan (một lần gọi thay vì hai).
 * force = true (nút "Tải lại"): đọc lại file danh sách đăng ký, không dùng kết quả nhớ tạm.
 */
function getBootstrap(force) {
  // Kiểm tra hạn sử dụng trước khi đọc bất kỳ dữ liệu nào. Kết quả nhớ tạm báo khóa thì đọc lại: có thể vừa gia hạn
  let license = licenseStatus_(!!force);
  if (!license.ok && !force) license = licenseStatus_(true);
  if (!license.ok) return { locked: true, license: publicLicense_(license) };
  let ss;
  try {
    ss = trySS_();
  } catch (e) {
    // Không mở được / sai cấu trúc file dữ liệu: người dùng không tự sửa được -> hiện màn hình khóa kèm lý do
    const msg = String(e.message);
    if (msg.indexOf(LICENSE_TAG) !== 0) throw e;
    return { locked: true, license: Object.assign(publicLicense_(license), { ok: false, kind: 'nodata', reason: msg.slice(LICENSE_TAG.length) }) };
  }
  let t = readAll_(ss);
  if (!t) {
    ensureSheets_(ss); // chỉ tạo sheet / bổ sung cột khi thật sự thiếu
    t = {};
    Object.keys(SHEETS).forEach(function (name) { t[name] = readTable_(name); });
  }
  return {
    license: publicLicense_(license),
    safeRetry: true, // server nhận ra lệnh ghi gửi lại (requestId_) -> trang web được tự gửi lại khi mạng rớt
    dataFile: fileInfo_(ss),
    products: t.SanPham.map(clean_),
    customers: t.KhachHang.map(clean_),
    orders: t.DonHang.map(orderOut_),
    items: t.ChiTietDH.map(clean_), // chi tiết đơn: xem đơn và tính báo cáo ngay trên trình duyệt
    imports: t.NhapKho.map(importOut_),
    suppliers: t.NhaCungCap.map(clean_),
    receipts: t.PhieuThu.map(clean_),
    payouts: t.PhieuChi.map(clean_),
    settings: getSettings_(t.CaiDat),
    report: buildReport_(t.DonHang, t.SanPham, t.ChiTietDH),
    statuses: STATUSES,
    payStatuses: PAY_STATUS,
    payMethods: PAY_METHODS,
    channels: CHANNELS,
  };
}

/* ======================= Công nợ: quy tắc tính ======================= */

/**
 * Số tiền khách đã trả cho đơn. Đơn tạo từ bản cũ (chưa có cột DaThu):
 * coi như đã trả đủ nếu trạng thái thanh toán khác "Chưa thanh toán".
 */
function paidOf_(o) {
  if (str_(o.DaThu) === '') {
    return str_(o.ThanhToan) && o.ThanhToan !== PAY_STATUS[0] ? num_(o.TongTien) : 0;
  }
  return num_(o.DaThu);
}
function payStatus_(total, paid) {
  return paid <= 0 ? PAY_STATUS[0] : paid >= total ? PAY_STATUS[2] : PAY_STATUS[1];
}
/** Khách còn nợ của một đơn (đơn hủy không tính nợ). */
function orderDebt_(o) {
  return o.TrangThai === CANCELLED ? 0 : Math.max(0, num_(o.TongTien) - paidOf_(o));
}
/** Phiếu nhập từ bản cũ (chưa có cột DaTra) coi như đã trả đủ nhà cung cấp. */
function importPaid_(e) {
  return str_(e.DaTra) === '' ? num_(e.ThanhTien) : num_(e.DaTra);
}
function importDebt_(e) {
  return Math.max(0, num_(e.ThanhTien) - importPaid_(e));
}
function orderOut_(o) {
  return Object.assign(clean_(o), { DaThu: paidOf_(o), ConNo: orderDebt_(o) });
}
function importOut_(e) {
  return Object.assign(clean_(e), { DaTra: importPaid_(e), ConNo: importDebt_(e) });
}

/* ======================= Cài đặt & cảnh báo tồn kho ======================= */

function getSettings_(rows) {
  const s = Object.assign({}, SETTINGS_DEFAULT, SETTINGS_TEXT_DEFAULT);
  (rows || readTable_('CaiDat')).forEach(function (r) {
    if (Object.prototype.hasOwnProperty.call(SETTINGS_DEFAULT, r.Khoa) && str_(r.GiaTri) !== '') s[r.Khoa] = num_(r.GiaTri);
    if (Object.prototype.hasOwnProperty.call(SETTINGS_TEXT_DEFAULT, r.Khoa)) s[r.Khoa] = str_(r.GiaTri).replace(/^'/, '');
  });
  return s;
}

/** Bỏ dấu tiếng Việt, in hoa (tên chủ tài khoản trên mã QR). */
function plainUpper_(s) {
  return str_(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * API: lưu tài khoản nhận tiền cho mã QR thanh toán. Để trống cả 3 ô = tắt QR.
 * Lưu dạng chữ (tiền tố ') để Google Sheets không bỏ số 0 ở đầu số tài khoản.
 */
function saveBankSettings(input) {
  const v = {
    bankBin: str_(input.bankBin).replace(/\D/g, ''),
    bankAccount: str_(input.bankAccount).replace(/\s+/g, ''),
    bankAccountName: plainUpper_(input.bankAccountName),
  };
  const any = v.bankBin || v.bankAccount || v.bankAccountName;
  if (any) {
    if (!/^\d{6}$/.test(v.bankBin)) throw new Error('Chọn ngân hàng nhận tiền.');
    if (!/^[0-9A-Za-z]{4,19}$/.test(v.bankAccount)) throw new Error('Số tài khoản chỉ gồm chữ số/chữ cái, dài 4–19 ký tự.');
    if (!v.bankAccountName) throw new Error('Nhập tên chủ tài khoản.');
    if (v.bankAccountName.length > 50) throw new Error('Tên chủ tài khoản quá dài (tối đa 50 ký tự).');
  }
  return withLock_(function () {
    const rows = readTable_('CaiDat');
    Object.keys(SETTINGS_TEXT_DEFAULT).forEach(function (k) {
      const obj = { Khoa: k, GiaTri: v[k] ? "'" + v[k] : '', MoTa: SETTINGS_DESC[k] };
      const ex = findBy_(rows, 'Khoa', k);
      if (ex) writeRow_('CaiDat', ex._row, obj); else appendRows_('CaiDat', [obj]);
    });
    return getSettings_();
  });
}

function saveSettings(input) {
  return withLock_(function () {
    const rows = readTable_('CaiDat');
    Object.keys(SETTINGS_DEFAULT).forEach(function (k) {
      if (input[k] === undefined || input[k] === '') return;
      const v = num_(input[k]);
      if (v < 0) throw new Error('Giá trị cài đặt không được âm.');
      const obj = { Khoa: k, GiaTri: v, MoTa: SETTINGS_DESC[k] };
      const ex = findBy_(rows, 'Khoa', k);
      if (ex) writeRow_('CaiDat', ex._row, obj); else appendRows_('CaiDat', [obj]);
    });
    return getSettings_();
  });
}

/** Mức tồn tối thiểu của sản phẩm: riêng từng sản phẩm, nếu để trống thì dùng mức mặc định. */
function minStock_(p, settings) {
  return str_(p.TonToiThieu) === '' ? settings.lowStockDefault : num_(p.TonToiThieu);
}

/** Các sản phẩm (trong danh sách mã, hoặc tất cả) đang ở mức cần nhập hàng. */
function lowStockOf_(products, settings, codes) {
  return products
    .filter(function (p) { return (!codes || codes.indexOf(p.MaSP) >= 0) && num_(p.TonKho) <= minStock_(p, settings); })
    .map(function (p) { return { MaSP: p.MaSP, TenSP: p.TenSP, TonKho: num_(p.TonKho), TonToiThieu: minStock_(p, settings) }; });
}

/* ======================= API: file dữ liệu ======================= */

function fileInfo_(ss) {
  const id = ss.getId();
  return {
    id: id,
    name: ss.getName(),
    url: ss.getUrl(),
    exportUrl: 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx',
  };
}

function getDataFileInfo() {
  const ss = trySS_();
  return ss ? fileInfo_(ss) : null;
}

/**
 * Kiểm tra các sheet đã có dữ liệu phải đúng thứ tự cột của app.
 * Sheet trống hoặc chưa có sẽ được tạo/ghi tiêu đề sau đó.
 */
function checkLayout_(ss) {
  const problems = [];
  Object.keys(SHEETS).forEach(function (name) {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() === 0) return;
    const expected = SHEETS[name];
    const header = headerRow_(sh);
    // Được phép thiếu các cột ở cuối (file bản cũ) - app sẽ tự bổ sung
    for (let i = 0; i < header.length; i++) {
      if (header[i] !== expected[i]) {
        problems.push('Sheet "' + name + '", cột ' + (i + 1) + ': cần "' + (expected[i] || '(trống)') +
          '" nhưng đang là "' + header[i] + '"');
        break;
      }
    }
  });
  if (problems.length) {
    throw new Error('File không đúng cấu trúc dữ liệu của app:\n- ' + problems.join('\n- '));
  }
}

/* ======================= API: sản phẩm ======================= */

function saveProduct(p) {
  return withLock_(function () {
    if (!str_(p.TenSP)) throw new Error('Tên sản phẩm không được để trống.');
    const rows = readTable_('SanPham');
    const data = {
      TenSP: str_(p.TenSP),
      DanhMuc: str_(p.DanhMuc),
      DonVi: str_(p.DonVi),
      GiaNhap: num_(p.GiaNhap),
      GiaBan: num_(p.GiaBan),
      TonKho: num_(p.TonKho),
      GhiChu: str_(p.GhiChu),
      // Để trống = dùng mức cảnh báo mặc định trong Cài đặt
      TonToiThieu: str_(p.TonToiThieu) === '' ? '' : Math.max(0, num_(p.TonToiThieu)),
      // Hạn sử dụng của hàng tồn không đến từ phiếu nhập (tồn đầu kỳ)
      HanSuDung: parseDay_(p.HanSuDung, 'Hạn sử dụng'),
    };
    if (data.TonKho < 0) throw new Error('Tồn kho không được âm.');
    const existing = p.MaSP ? findBy_(rows, 'MaSP', p.MaSP) : null;
    if (existing) {
      // Không ghi đè tồn kho bằng số cũ trên form: chỉ cộng/trừ phần người dùng sửa
      // (TonKhoGoc = tồn kho lúc mở form), để giữ các thay đổi do đơn hàng/hủy đơn/nhập kho
      // xảy ra trong lúc form đang mở.
      if (p.TonKhoGoc !== undefined && str_(p.TonKhoGoc) !== '') {
        data.TonKho = num_(existing.TonKho) + (num_(p.TonKho) - num_(p.TonKhoGoc));
        if (data.TonKho < 0) throw new Error('Tồn kho sau khi sửa bị âm (' + data.TonKho + '): tồn kho vừa thay đổi, hãy mở lại form.');
      }
      const merged = Object.assign({}, existing, data);
      writeRow_('SanPham', existing._row, merged);
      return clean_(merged);
    }
    // Mã chỉ dùng để sửa sản phẩm có sẵn; sản phẩm mới luôn được app tự sinh mã
    if (str_(p.MaSP)) throw new Error('Không tìm thấy sản phẩm ' + str_(p.MaSP) + ' (có thể đã bị xóa).');
    const created = Object.assign({ MaSP: nextId_(rows, 'MaSP', 'SP', 4), NgayTao: new Date() }, data);
    appendRows_('SanPham', [created]);
    return clean_(created);
  });
}

function deleteProduct(maSP) {
  return withLock_(function () {
    const row = findBy_(readTable_('SanPham'), 'MaSP', maSP);
    if (!row) throw new Error('Không tìm thấy sản phẩm ' + maSP);
    // Đơn chưa xong vẫn có thể bị hủy -> phải còn sản phẩm để hoàn kho
    const open = {};
    readTable_('DonHang').forEach(function (o) {
      if (['Mới', 'Đang xử lý', 'Đang giao'].indexOf(o.TrangThai) >= 0) open[o.MaDH] = true;
    });
    const busy = readTable_('ChiTietDH').filter(function (i) { return String(i.MaSP) === String(maSP) && open[i.MaDH]; })
      .map(function (i) { return i.MaDH; });
    if (busy.length) {
      throw new Error('Sản phẩm đang có trong đơn chưa hoàn thành (' + busy.slice(0, 5).join(', ') +
        (busy.length > 5 ? '…' : '') + '). Hãy hoàn thành hoặc hủy các đơn này trước khi xóa.');
    }
    sheet_('SanPham').deleteRow(row._row);
    return true;
  });
}

/* ======================= API: khách hàng ======================= */

function saveCustomer(c) {
  return withLock_(function () {
    return saveCustomer_(c, readTable_('KhachHang'));
  });
}

function saveCustomer_(c, rows) {
  if (!str_(c.TenKH)) throw new Error('Tên khách hàng không được để trống.');
  const data = {
    TenKH: str_(c.TenKH),
    SDT: str_(c.SDT),
    DiaChi: str_(c.DiaChi),
    Email: str_(c.Email),
    GhiChu: str_(c.GhiChu),
  };
  const existing = c.MaKH ? findBy_(rows, 'MaKH', c.MaKH) : null;
  if (existing) {
    const merged = Object.assign({}, existing, data);
    writeRow_('KhachHang', existing._row, merged);
    return clean_(merged);
  }
  if (data.SDT && findBy_(rows, 'SDT', data.SDT)) {
    throw new Error('Số điện thoại ' + data.SDT + ' đã có khách hàng khác.');
  }
  const created = Object.assign({ MaKH: nextId_(rows, 'MaKH', 'KH', 4), NgayTao: new Date() }, data);
  appendRows_('KhachHang', [created]);
  created.NgayTao = toClient_(created.NgayTao);
  return created;
}

function deleteCustomer(maKH) {
  return withLock_(function () {
    const row = findBy_(readTable_('KhachHang'), 'MaKH', maKH);
    if (!row) throw new Error('Không tìm thấy khách hàng ' + maKH);
    const debt = readTable_('DonHang')
      .filter(function (o) { return String(o.MaKH) === String(maKH); })
      .reduce(function (s, o) { return s + orderDebt_(o); }, 0);
    if (debt > 0) throw new Error('Khách hàng còn nợ ' + money_(debt) + ', không thể xóa.');
    sheet_('KhachHang').deleteRow(row._row);
    return true;
  });
}

/**
 * Thu tiền khách: p = { MaDH?, MaKH?, SoTien, HinhThuc, GhiChu }.
 * Có MaDH -> thu cho đơn đó; chỉ có MaKH -> trừ dần vào các đơn còn nợ cũ nhất trước.
 */
function recordCustomerPayment(p) {
  return withLock_(function () {
    let amount = num_(p.SoTien);
    if (amount <= 0) throw new Error('Số tiền thu phải lớn hơn 0.');
    const orders = readTable_('DonHang');
    let targets;
    if (p.MaDH) {
      const o = findBy_(orders, 'MaDH', p.MaDH);
      if (!o) throw new Error('Không tìm thấy đơn hàng ' + p.MaDH);
      targets = [o];
    } else if (p.MaKH) {
      targets = orders.filter(function (o) { return String(o.MaKH) === String(p.MaKH); })
        .sort(function (a, b) { return new Date(a.NgayDat) - new Date(b.NgayDat); });
    } else {
      throw new Error('Thiếu khách hàng hoặc đơn hàng cần thu tiền.');
    }
    targets = targets.filter(function (o) { return orderDebt_(o) > 0; });
    const debt = targets.reduce(function (s, o) { return s + orderDebt_(o); }, 0);
    if (!targets.length) throw new Error('Không còn công nợ để thu.');
    if (amount > debt) throw new Error('Số tiền thu (' + money_(amount) + ') lớn hơn số còn nợ (' + money_(debt) + ').');

    const nextPT = idMaker_(readTable_('PhieuThu'), 'MaPT', 'PT', 5);
    const receipts = [], updated = [];
    targets.forEach(function (o) {
      if (amount <= 0) return;
      const pay = Math.min(amount, orderDebt_(o));
      amount -= pay;
      o.DaThu = paidOf_(o) + pay;
      o.ThanhToan = payStatus_(num_(o.TongTien), o.DaThu);
      writeRow_('DonHang', o._row, o);
      updated.push(orderOut_(o));
      receipts.push({ MaPT: nextPT(), NgayThu: new Date(), MaKH: o.MaKH, TenKH: o.TenKH, MaDH: o.MaDH,
        SoTien: pay, HinhThuc: str_(p.HinhThuc) || PAY_METHODS[0], GhiChu: str_(p.GhiChu) });
    });
    appendRows_('PhieuThu', receipts);
    return { orders: updated, receipts: receipts.map(function (r) { r.NgayThu = toClient_(r.NgayThu); return r; }) };
  });
}

/* ======================= API: nhà cung cấp ======================= */

function saveSupplier(s) {
  return withLock_(function () { return saveSupplier_(s, readTable_('NhaCungCap')); });
}

function saveSupplier_(s, rows) {
  if (!str_(s.TenNCC)) throw new Error('Tên nhà cung cấp không được để trống.');
  const data = { TenNCC: str_(s.TenNCC), SDT: str_(s.SDT), DiaChi: str_(s.DiaChi), GhiChu: str_(s.GhiChu) };
  const existing = s.MaNCC ? findBy_(rows, 'MaNCC', s.MaNCC) : null;
  if (existing) {
    const merged = Object.assign({}, existing, data);
    writeRow_('NhaCungCap', existing._row, merged);
    return clean_(merged);
  }
  if (rows.some(function (r) { return sameText_(r.TenNCC, data.TenNCC); })) {
    throw new Error('Đã có nhà cung cấp tên "' + data.TenNCC + '".');
  }
  const created = Object.assign({ MaNCC: nextId_(rows, 'MaNCC', 'NCC', 3), NgayTao: new Date() }, data);
  appendRows_('NhaCungCap', [created]);
  rows.push(created);
  created.NgayTao = toClient_(created.NgayTao);
  return created;
}

function deleteSupplier(maNCC) {
  return withLock_(function () {
    const row = findBy_(readTable_('NhaCungCap'), 'MaNCC', maNCC);
    if (!row) throw new Error('Không tìm thấy nhà cung cấp ' + maNCC);
    const debt = readTable_('NhapKho')
      .filter(function (e) { return String(e.MaNCC) === String(maNCC); })
      .reduce(function (s, e) { return s + importDebt_(e); }, 0);
    if (debt > 0) throw new Error('Còn nợ nhà cung cấp ' + money_(debt) + ', không thể xóa.');
    sheet_('NhaCungCap').deleteRow(row._row);
    return true;
  });
}

/**
 * Trả nợ nhà cung cấp: p = { MaNCC, MaPN?, SoTien, HinhThuc, GhiChu }.
 * Không chỉ định phiếu nhập -> trừ dần vào các phiếu còn nợ cũ nhất trước.
 */
function recordSupplierPayment(p) {
  return withLock_(function () {
    let amount = num_(p.SoTien);
    if (amount <= 0) throw new Error('Số tiền trả phải lớn hơn 0.');
    const sup = findBy_(readTable_('NhaCungCap'), 'MaNCC', p.MaNCC);
    if (!sup) throw new Error('Không tìm thấy nhà cung cấp ' + p.MaNCC);
    let targets = readTable_('NhapKho').filter(function (e) {
      return String(e.MaNCC) === String(sup.MaNCC) && (!p.MaPN || String(e.MaPN) === String(p.MaPN));
    }).sort(function (a, b) { return new Date(a.NgayNhap) - new Date(b.NgayNhap); });
    targets = targets.filter(function (e) { return importDebt_(e) > 0; });
    const debt = targets.reduce(function (s, e) { return s + importDebt_(e); }, 0);
    if (!targets.length) throw new Error('Không còn công nợ với nhà cung cấp này.');
    if (amount > debt) throw new Error('Số tiền trả (' + money_(amount) + ') lớn hơn số còn nợ (' + money_(debt) + ').');

    const nextPC = idMaker_(readTable_('PhieuChi'), 'MaPC', 'PC', 5);
    const payouts = [], updated = [];
    targets.forEach(function (e) {
      if (amount <= 0) return;
      const pay = Math.min(amount, importDebt_(e));
      amount -= pay;
      e.DaTra = importPaid_(e) + pay;
      writeRow_('NhapKho', e._row, e);
      updated.push(importOut_(e));
      payouts.push({ MaPC: nextPC(), NgayChi: new Date(), MaNCC: sup.MaNCC, TenNCC: sup.TenNCC, MaPN: e.MaPN,
        SoTien: pay, HinhThuc: str_(p.HinhThuc) || PAY_METHODS[0], GhiChu: str_(p.GhiChu) });
    });
    appendRows_('PhieuChi', payouts);
    return { imports: updated, payouts: payouts.map(function (r) { r.NgayChi = toClient_(r.NgayChi); return r; }) };
  });
}

/* ======================= API: đơn hàng ======================= */

/**
 * order = { MaKH?, TenKH, SDT, DiaChi, KenhBan, GiamGia, PhiShip, GhiChu,
 *           TraTruoc (số tiền khách trả ngay), HinhThuc,
 *           items: [{ MaSP, SoLuong, DonGia }] }
 * Trả về mọi thứ vừa thay đổi (đơn, chi tiết, sản phẩm, khách, phiếu thu) để giao diện cập nhật tại chỗ, không phải tải lại.
 */
function createOrder(order) {
  return withLock_(function () {
    const items = (order.items || []).filter(function (i) { return i.MaSP && num_(i.SoLuong) > 0; });
    if (!items.length) throw new Error('Đơn hàng phải có ít nhất 1 sản phẩm.');
    if (!str_(order.TenKH)) throw new Error('Vui lòng nhập tên khách hàng.');

    const products = readTable_('SanPham');
    // Gộp số lượng theo sản phẩm để kiểm tra tồn kho
    const need = {};
    const lines = items.map(function (i) {
      const p = findBy_(products, 'MaSP', i.MaSP);
      if (!p) throw new Error('Không tìm thấy sản phẩm ' + i.MaSP);
      const qty = num_(i.SoLuong);
      const price = i.DonGia === '' || i.DonGia === undefined ? num_(p.GiaBan) : num_(i.DonGia);
      need[p.MaSP] = (need[p.MaSP] || 0) + qty;
      return { MaSP: p.MaSP, TenSP: p.TenSP, SoLuong: qty, DonGia: price, ThanhTien: qty * price };
    });
    Object.keys(need).forEach(function (ma) {
      const p = findBy_(products, 'MaSP', ma);
      if (num_(p.TonKho) < need[ma]) {
        throw new Error('Sản phẩm "' + p.TenSP + '" chỉ còn ' + num_(p.TonKho) + ' trong kho.');
      }
    });

    // Khách hàng: dùng MaKH nếu có, nếu không tìm theo SĐT, nếu không có thì tạo mới
    const customers = readTable_('KhachHang');
    let cust = order.MaKH ? findBy_(customers, 'MaKH', order.MaKH) : null;
    if (!cust && str_(order.SDT)) cust = findBy_(customers, 'SDT', str_(order.SDT));

    const subtotal = lines.reduce(function (s, l) { return s + l.ThanhTien; }, 0);
    const discount = num_(order.GiamGia);
    const ship = num_(order.PhiShip);
    if (discount < 0 || ship < 0) throw new Error('Giảm giá và phí ship không được âm.');
    const total = Math.max(0, subtotal - discount + ship);
    const prepaid = num_(order.TraTruoc);
    if (prepaid < 0) throw new Error('Số tiền khách trả không được âm.');
    if (prepaid > total) throw new Error('Khách trả (' + money_(prepaid) + ') nhiều hơn tổng đơn (' + money_(total) + ').');
    // Đọc hết trước khi ghi (xem lastRows_)
    const orders = readTable_('DonHang');
    const maPT = prepaid > 0 ? nextId_(readTable_('PhieuThu'), 'MaPT', 'PT', 5) : '';
    lastRow_('ChiTietDH');
    let newCustomer = null;
    if (!cust) {
      cust = newCustomer = saveCustomer_({ TenKH: order.TenKH, SDT: order.SDT, DiaChi: order.DiaChi }, customers);
    }
    const header = {
      MaDH: nextId_(orders, 'MaDH', 'DH', 5),
      NgayDat: new Date(),
      MaKH: cust.MaKH,
      TenKH: str_(order.TenKH),
      SDT: str_(order.SDT),
      DiaChi: str_(order.DiaChi),
      KenhBan: str_(order.KenhBan),
      TamTinh: subtotal,
      GiamGia: discount,
      PhiShip: ship,
      TongTien: total,
      ThanhToan: payStatus_(total, prepaid),
      TrangThai: STATUSES[0],
      GhiChu: str_(order.GhiChu),
      DaThu: prepaid,
    };

    appendRows_('DonHang', [header]);
    const orderItems = lines.map(function (l) { return Object.assign({ MaDH: header.MaDH }, l); });
    appendRows_('ChiTietDH', orderItems);
    adjustStock_(products, need, -1);
    let receipt = null;
    if (prepaid > 0) {
      receipt = {
        MaPT: maPT, NgayThu: new Date(), MaKH: cust.MaKH,
        TenKH: header.TenKH, MaDH: header.MaDH, SoTien: prepaid,
        HinhThuc: str_(order.HinhThuc) || PAY_METHODS[0], GhiChu: 'Thu khi tạo đơn',
      };
      appendRows_('PhieuThu', [receipt]);
      receipt = clean_(receipt);
    }

    header.NgayDat = toClient_(header.NgayDat);
    return {
      order: Object.assign(header, { ConNo: total - prepaid }),
      items: orderItems,
      products: Object.keys(need).map(function (ma) { return clean_(findBy_(products, 'MaSP', ma)); }),
      customer: newCustomer ? clean_(newCustomer) : null,
      receipt: receipt,
      lowStock: [], // giao diện tự tính từ products (đỡ một lần đọc sheet CaiDat)
    };
  });
}

/**
 * Cộng (sign = 1) / trừ (sign = -1) tồn kho. Ghi cả cột TonKho trong MỘT lần ghi,
 * để không bao giờ có chuyện chỉ một phần sản phẩm được cập nhật.
 * Trả về tên các mã sản phẩm không còn trong sheet (không cập nhật được).
 */
function adjustStock_(products, qtyByCode, sign) {
  const missing = [];
  let changed = false;
  Object.keys(qtyByCode).forEach(function (ma) {
    const p = findBy_(products, 'MaSP', ma);
    if (!p) { missing.push(ma); return; }
    p.TonKho = num_(p.TonKho) + sign * qtyByCode[ma];
    changed = true;
  });
  if (changed) {
    const col = SHEETS.SanPham.indexOf('TonKho') + 1;
    const last = lastRow_('SanPham');
    if (last >= 2) {
      const values = [];
      for (let r = 2; r <= last; r++) values.push(['']); // dòng không có trong products là dòng trống
      products.forEach(function (p) { values[p._row - 2][0] = p.TonKho; });
      sheet_('SanPham').getRange(2, col, last - 1, 1).setValues(values);
    }
  }
  return missing;
}

function getOrderItems(maDH) {
  return readTable_('ChiTietDH')
    .filter(function (r) { return String(r.MaDH) === String(maDH); })
    .map(clean_);
}

/**
 * changes = { TrangThai?, GhiChu? }. Hủy đơn sẽ hoàn lại tồn kho và không còn tính công nợ.
 * Thanh toán không sửa ở đây mà qua recordCustomerPayment (để có phiếu thu).
 */
function updateOrder(maDH, changes) {
  return withLock_(function () {
    const order = findBy_(readTable_('DonHang'), 'MaDH', maDH);
    if (!order) throw new Error('Không tìm thấy đơn hàng ' + maDH);

    const newStatus = changes.TrangThai || order.TrangThai;
    if (STATUSES.indexOf(newStatus) < 0) throw new Error('Trạng thái không hợp lệ: ' + newStatus);

    const wasCancelled = order.TrangThai === CANCELLED;
    const isCancelled = newStatus === CANCELLED;
    let restocked = [], missing = [];
    if (wasCancelled !== isCancelled) {
      const products = readTable_('SanPham');
      const items = getOrderItems(maDH);
      const qty = {}, names = {};
      items.forEach(function (i) {
        qty[i.MaSP] = (qty[i.MaSP] || 0) + num_(i.SoLuong);
        names[i.MaSP] = i.TenSP;
      });
      if (!isCancelled) {
        // Khôi phục đơn đã hủy -> sản phẩm phải còn và đủ hàng
        Object.keys(qty).forEach(function (ma) {
          const p = findBy_(products, 'MaSP', ma);
          if (!p) throw new Error('Sản phẩm "' + names[ma] + '" (' + ma + ') đã bị xóa, không thể khôi phục đơn.');
          if (num_(p.TonKho) < qty[ma]) {
            throw new Error('Không đủ tồn kho "' + p.TenSP + '" để khôi phục đơn (còn ' + num_(p.TonKho) + ', cần ' + qty[ma] + ').');
          }
        });
      }
      // Ghi tồn kho trước, trạng thái đơn sau: nếu ghi tồn kho lỗi thì đơn vẫn giữ trạng thái cũ
      missing = adjustStock_(products, qty, isCancelled ? 1 : -1).map(function (ma) { return names[ma] + ' (' + ma + ')'; });
      restocked = Object.keys(qty).filter(function (ma) { return findBy_(products, 'MaSP', ma); })
        .map(function (ma) { return { MaSP: ma, TenSP: names[ma], SoLuong: qty[ma] * (isCancelled ? 1 : -1) }; });
    }

    order.TrangThai = newStatus;
    if (changes.GhiChu !== undefined) order.GhiChu = str_(changes.GhiChu);
    writeRow_('DonHang', order._row, order);
    return Object.assign(orderOut_(order), {
      // Hủy đơn khách đã trả tiền -> nhắc hoàn tiền cho khách
      refund: isCancelled && !wasCancelled ? paidOf_(order) : 0,
      restocked: restocked,  // số lượng đã hoàn (+) / trừ lại (-) vào kho
      missing: missing,      // sản phẩm đã bị xóa nên không hoàn được kho
    });
  });
}

/* ======================= API: nhập kho ======================= */

/**
 * e = { MaSP, SoLuong, GiaNhap, MaNCC?, NhaCungCap (tên), DaTra, HinhThuc, GhiChu }
 * - Tên nhà cung cấp mới sẽ được tự thêm vào danh sách nhà cung cấp.
 * - DaTra: số tiền trả ngay (để trống = trả đủ); phần còn lại ghi nợ nhà cung cấp.
 */
function importStock(e) {
  return withLock_(function () {
    const qty = num_(e.SoLuong);
    if (qty <= 0) throw new Error('Số lượng nhập phải lớn hơn 0.');
    const products = readTable_('SanPham');
    const p = findBy_(products, 'MaSP', e.MaSP);
    if (!p) throw new Error('Không tìm thấy sản phẩm ' + e.MaSP);
    const cost = e.GiaNhap === '' || e.GiaNhap === undefined ? num_(p.GiaNhap) : num_(e.GiaNhap);
    if (cost < 0) throw new Error('Giá nhập không được âm.');
    const total = qty * cost;
    const paid = str_(e.DaTra) === '' ? total : num_(e.DaTra);
    if (paid < 0) throw new Error('Số tiền trả không được âm.');
    if (paid > total) throw new Error('Số tiền trả (' + money_(paid) + ') lớn hơn tiền hàng (' + money_(total) + ').');
    const hsd = parseDay_(e.HanSuDung, 'Hạn sử dụng');

    const suppliers = readTable_('NhaCungCap');
    let sup = e.MaNCC ? findBy_(suppliers, 'MaNCC', e.MaNCC) : null;
    const supName = str_(e.NhaCungCap);
    if (!sup && supName) sup = suppliers.filter(function (s) { return sameText_(s.TenNCC, supName); })[0] || null;
    if (!sup && !supName && paid < total) throw new Error('Nhập hàng ghi nợ phải chọn nhà cung cấp.');
    // Đọc hết trước khi ghi (xem lastRows_)
    const maPN = nextId_(readTable_('NhapKho'), 'MaPN', 'PN', 5);
    const maPC = (sup || supName) && paid > 0 ? nextId_(readTable_('PhieuChi'), 'MaPC', 'PC', 5) : '';
    let createdSupplier = null;
    if (!sup && supName) sup = createdSupplier = saveSupplier_({ TenNCC: supName }, suppliers);

    const entry = {
      MaPN: maPN,
      NgayNhap: new Date(),
      MaSP: p.MaSP,
      TenSP: p.TenSP,
      SoLuong: qty,
      GiaNhap: cost,
      ThanhTien: total,
      NhaCungCap: sup ? sup.TenNCC : '',
      GhiChu: str_(e.GhiChu),
      MaNCC: sup ? sup.MaNCC : '',
      DaTra: paid,
      HanSuDung: hsd,
    };
    appendRows_('NhapKho', [entry]);
    let payout = null;
    if (sup && paid > 0) {
      payout = {
        MaPC: maPC, NgayChi: new Date(), MaNCC: sup.MaNCC,
        TenNCC: sup.TenNCC, MaPN: entry.MaPN, SoTien: paid, HinhThuc: str_(e.HinhThuc) || PAY_METHODS[0],
        GhiChu: 'Trả khi nhập hàng',
      };
      appendRows_('PhieuChi', [payout]);
      payout.NgayChi = toClient_(payout.NgayChi);
    }

    p.TonKho = num_(p.TonKho) + qty;
    p.GiaNhap = cost;
    writeRow_('SanPham', p._row, p);

    entry.NgayNhap = toClient_(entry.NgayNhap);
    entry.HanSuDung = toClient_(entry.HanSuDung);
    return { entry: importOut_(entry), product: clean_(p), supplier: createdSupplier, payout: payout };
  });
}

/** Sửa hạn sử dụng của một phiếu nhập (để trống = lô không có hạn). */
function updateImportExpiry(maPN, hanSuDung) {
  return withLock_(function () {
    const e = findBy_(readTable_('NhapKho'), 'MaPN', maPN);
    if (!e) throw new Error('Không tìm thấy phiếu nhập ' + maPN);
    e.HanSuDung = parseDay_(hanSuDung, 'Hạn sử dụng');
    writeRow_('NhapKho', e._row, e);
    e.HanSuDung = toClient_(e.HanSuDung);
    return importOut_(e);
  });
}

/* ======================= API: báo cáo theo tháng ======================= */

function tz_() { return Session.getScriptTimeZone() || 'Asia/Ho_Chi_Minh'; }
function fmt_(d, pattern) { return Utilities.formatDate(d, tz_(), pattern); }
function pad2_(n) { return String(n).padStart(2, '0'); }

/**
 * Số liệu một tháng (bỏ qua đơn đã hủy):
 * - Tổng thu = TongTien (gồm phí ship); Doanh thu = tiền hàng sau giảm giá (TamTinh - GiamGia)
 * - Giá vốn tính theo giá nhập HIỆN TẠI của sản phẩm (app không lưu giá vốn từng lần bán)
 * - Lợi nhuận gộp = Doanh thu - Giá vốn (không tính phí ship)
 * Kèm bảng tổng hợp 12 tháng của cả năm.
 */
function buildMonthlyReport_(year, month) {
  year = Number(year); month = Number(month);
  if (!(year > 2000) || !(month >= 1 && month <= 12)) throw new Error('Tháng báo cáo không hợp lệ.');
  const key = year + '-' + pad2_(month);

  const cost = {};
  readTable_('SanPham').forEach(function (p) { cost[p.MaSP] = num_(p.GiaNhap); });
  const itemsByOrder = {};
  readTable_('ChiTietDH').forEach(function (i) {
    (itemsByOrder[i.MaDH] = itemsByOrder[i.MaDH] || []).push(i);
  });
  const orderCost = function (maDH) {
    return (itemsByOrder[maDH] || []).reduce(function (s, i) { return s + num_(i.SoLuong) * (cost[i.MaSP] || 0); }, 0);
  };
  const blank = function () { return { orders: 0, cancelled: 0, total: 0, revenue: 0, goods: 0, discount: 0, ship: 0, cost: 0, profit: 0, unpaid: 0 }; };

  const summary = blank();
  const months = [];
  for (let m = 1; m <= 12; m++) months.push(Object.assign({ month: m }, blank()));
  const byDay = {}, byChannel = {}, byProduct = {};

  readTable_('DonHang').forEach(function (o) {
    const d = new Date(o.NgayDat);
    if (isNaN(d)) return;
    const mk = fmt_(d, 'yyyy-MM');
    if (mk.slice(0, 4) !== String(year)) return;
    const inMonth = mk === key;
    const mRow = months[Number(mk.slice(5, 7)) - 1];
    if (o.TrangThai === CANCELLED) {
      mRow.cancelled++;
      if (inMonth) summary.cancelled++;
      return;
    }
    const goods = num_(o.TamTinh), discount = num_(o.GiamGia), ship = num_(o.PhiShip), total = num_(o.TongTien);
    const revenue = goods - discount, c = orderCost(o.MaDH);
    const add = function (t) {
      t.orders++; t.total += total; t.revenue += revenue; t.goods += goods; t.discount += discount;
      t.ship += ship; t.cost += c; t.profit += revenue - c;
      t.unpaid += orderDebt_(o);
    };
    add(mRow);
    if (!inMonth) return;
    add(summary);

    const dk = fmt_(d, 'yyyy-MM-dd');
    const day = byDay[dk] || (byDay[dk] = { date: dk, orders: 0, total: 0, revenue: 0 });
    day.orders++; day.total += total; day.revenue += revenue;

    const ch = str_(o.KenhBan) || 'Khác';
    const chRow = byChannel[ch] || (byChannel[ch] = { channel: ch, orders: 0, total: 0, revenue: 0 });
    chRow.orders++; chRow.total += total; chRow.revenue += revenue;

    (itemsByOrder[o.MaDH] || []).forEach(function (i) {
      const p = byProduct[i.MaSP] || (byProduct[i.MaSP] = { MaSP: i.MaSP, TenSP: i.TenSP, qty: 0, sales: 0, cost: 0, profit: 0 });
      const ic = num_(i.SoLuong) * (cost[i.MaSP] || 0);
      p.qty += num_(i.SoLuong); p.sales += num_(i.ThanhTien); p.cost += ic; p.profit += num_(i.ThanhTien) - ic;
    });
  });

  const values = function (obj) { return Object.keys(obj).map(function (k) { return obj[k]; }); };
  return {
    year: year,
    month: month,
    summary: summary,
    months: months,
    byDay: values(byDay).sort(function (a, b) { return a.date < b.date ? -1 : 1; }),
    byChannel: values(byChannel).sort(function (a, b) { return b.revenue - a.revenue; }),
    byProduct: values(byProduct).sort(function (a, b) { return b.sales - a.sales; }),
  };
}

function getMonthlyReport(year, month) {
  return buildMonthlyReport_(year, month);
}

/** Xuất báo cáo tháng ra một file Google Sheets mới trên Drive; trả link mở / tải Excel / tải PDF. */
function exportMonthlyReport(year, month) {
  const r = buildMonthlyReport_(year, month);
  const label = pad2_(r.month) + '/' + r.year;
  const out = SpreadsheetApp.create('Báo cáo doanh thu ' + label);
  const sh = out.getSheets()[0];
  sh.setName('Tháng ' + pad2_(r.month) + '-' + r.year);
  const MONEY = '#,##0';
  let row = 1;

  const title = function (text) {
    sh.getRange(row, 1).setValue(text).setFontWeight('bold');
    row++;
  };
  /** Ghi một bảng: headers + rows; moneyCols = vị trí cột (0-based) định dạng tiền. */
  const block = function (heading, headers, rows, moneyCols) {
    title(heading);
    sh.getRange(row, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#e5e7eb');
    row++;
    if (rows.length) {
      sh.getRange(row, 1, rows.length, headers.length).setValues(rows);
      (moneyCols || []).forEach(function (c) { sh.getRange(row, c + 1, rows.length, 1).setNumberFormat(MONEY); });
      row += rows.length;
    } else {
      sh.getRange(row, 1).setValue('(không có dữ liệu)');
      row++;
    }
    row++;
  };

  const s = r.summary;
  sh.getRange(row, 1).setValue('BÁO CÁO DOANH THU THÁNG ' + label).setFontWeight('bold').setFontSize(14);
  row++;
  sh.getRange(row, 1).setValue('Xuất lúc ' + fmt_(new Date(), 'dd/MM/yyyy HH:mm') + '. Không tính đơn đã hủy; giá vốn theo giá nhập hiện tại.');
  row += 2;

  block('Tổng quan', ['Chỉ tiêu', 'Giá trị'], [
    ['Số đơn', s.orders],
    ['Đơn đã hủy', s.cancelled],
    ['Tiền hàng', s.goods],
    ['Giảm giá', s.discount],
    ['Doanh thu (sau giảm giá)', s.revenue],
    ['Phí ship', s.ship],
    ['Tổng tiền thu (gồm ship)', s.total],
    ['Giá vốn', s.cost],
    ['Lợi nhuận gộp', s.profit],
    ['Khách còn nợ (đơn trong tháng)', s.unpaid],
  ], []);
  sh.getRange(row - 9, 2, 8, 1).setNumberFormat(MONEY); // các dòng tiền của bảng Tổng quan

  block('Theo kênh bán', ['Kênh bán', 'Số đơn', 'Doanh thu', 'Tổng thu'],
    r.byChannel.map(function (c) { return [c.channel, c.orders, c.revenue, c.total]; }), [2, 3]);
  block('Theo sản phẩm (doanh số chưa trừ giảm giá theo đơn)', ['Mã SP', 'Tên sản phẩm', 'SL bán', 'Doanh số', 'Giá vốn', 'Lợi nhuận'],
    r.byProduct.map(function (p) { return [p.MaSP, p.TenSP, p.qty, p.sales, p.cost, p.profit]; }), [3, 4, 5]);
  block('Theo ngày', ['Ngày', 'Số đơn', 'Doanh thu', 'Tổng thu'],
    r.byDay.map(function (d) { return [d.date.split('-').reverse().join('/'), d.orders, d.revenue, d.total]; }), [2, 3]);
  block('Các tháng năm ' + r.year, ['Tháng', 'Số đơn', 'Đơn hủy', 'Doanh thu', 'Tổng thu', 'Lợi nhuận gộp'],
    r.months.map(function (m) { return [pad2_(m.month) + '/' + r.year, m.orders, m.cancelled, m.revenue, m.total, m.profit]; }), [3, 4, 5]);

  sh.autoResizeColumns(1, 6);
  SpreadsheetApp.flush();
  const id = out.getId();
  shareByLink_(id, false);
  return {
    name: out.getName(),
    url: out.getUrl(),
    xlsxUrl: 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx',
    pdfUrl: 'https://docs.google.com/spreadsheets/d/' + id + '/export?format=pdf&portrait=true&fitw=true&gridlines=false',
  };
}

/* ======================= API: báo cáo ======================= */

/** Thống kê sản phẩm bán chạy & lợi nhuận gộp (bỏ qua đơn đã hủy). */
function getReport() {
  if (!trySS_()) return { topProducts: [], grossProfit: 0 };
  return buildReport_(readTable_('DonHang'), readTable_('SanPham'), readTable_('ChiTietDH'));
}
function buildReport_(orders, products, items) {
  const valid = {};
  orders.forEach(function (o) {
    if (o.TrangThai !== CANCELLED) valid[o.MaDH] = true;
  });
  const cost = {};
  products.forEach(function (p) { cost[p.MaSP] = num_(p.GiaNhap); });

  const byProduct = {};
  let profit = 0;
  items.forEach(function (i) {
    if (!valid[i.MaDH]) return;
    const k = i.MaSP;
    const b = byProduct[k] || (byProduct[k] = { MaSP: k, TenSP: i.TenSP, SoLuong: 0, DoanhThu: 0 });
    b.SoLuong += num_(i.SoLuong);
    b.DoanhThu += num_(i.ThanhTien);
    profit += num_(i.ThanhTien) - num_(i.SoLuong) * (cost[k] || 0);
  });
  const top = Object.keys(byProduct)
    .map(function (k) { return byProduct[k]; })
    .sort(function (a, b) { return b.DoanhThu - a.DoanhThu; })
    .slice(0, 10);
  return { topProducts: top, grossProfit: profit };
}
