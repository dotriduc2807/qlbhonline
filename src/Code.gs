/**
 * QUẢN LÝ BÁN HÀNG ONLINE - Backend Google Apps Script
 * Dữ liệu lưu trên Google Sheets (mỗi bảng là một sheet).
 */

const SHEETS = {
  SanPham:   ['MaSP', 'TenSP', 'DanhMuc', 'DonVi', 'GiaNhap', 'GiaBan', 'TonKho', 'GhiChu', 'NgayTao'],
  KhachHang: ['MaKH', 'TenKH', 'SDT', 'DiaChi', 'Email', 'GhiChu', 'NgayTao'],
  DonHang:   ['MaDH', 'NgayDat', 'MaKH', 'TenKH', 'SDT', 'DiaChi', 'KenhBan', 'TamTinh', 'GiamGia',
              'PhiShip', 'TongTien', 'ThanhToan', 'TrangThai', 'GhiChu'],
  ChiTietDH: ['MaDH', 'MaSP', 'TenSP', 'SoLuong', 'DonGia', 'ThanhTien'],
  NhapKho:   ['MaPN', 'NgayNhap', 'MaSP', 'TenSP', 'SoLuong', 'GiaNhap', 'ThanhTien', 'NhaCungCap', 'GhiChu'],
};

const STATUSES = ['Mới', 'Đang xử lý', 'Đang giao', 'Hoàn thành', 'Đã hủy'];
const CANCELLED = 'Đã hủy';
const PAYMENTS = ['Chưa thanh toán', 'Đã thanh toán (COD)', 'Đã chuyển khoản'];
const CHANNELS = ['Facebook', 'Zalo', 'Shopee', 'TikTok Shop', 'Lazada', 'Website', 'Tại cửa hàng', 'Khác'];
const LOW_STOCK = 5;

/* ======================= Web app & menu ======================= */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Quản lý bán hàng online')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    // Cho phép thêm vào màn hình chính điện thoại như một app
    .addMetaTag('mobile-web-app-capable', 'yes')
    .addMetaTag('apple-mobile-web-app-capable', 'yes')
    .addMetaTag('apple-mobile-web-app-title', 'Bán hàng')
    .addMetaTag('apple-mobile-web-app-status-bar-style', 'black');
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

/* ======================= Helpers ======================= */

/**
 * File dữ liệu đang dùng: file đã chọn trong app (lưu ở Script Properties),
 * nếu chưa chọn thì dùng file Sheet chứa script (khi script gắn với một Sheet).
 */
function ss_() {
  const ss = trySS_();
  if (!ss) throw new Error('Chưa chọn file dữ liệu. Vào mục "File dữ liệu" và dán link Google Sheet.');
  return ss;
}

function trySS_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  return SpreadsheetApp.getActiveSpreadsheet() || null;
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
    }
    // Cột SĐT để dạng văn bản, tránh mất số 0 ở đầu (0901... -> 901...)
    const sdt = headers.indexOf('SDT');
    if (sdt >= 0) sh.getRange(1, sdt + 1, sh.getMaxRows(), 1).setNumberFormat('@');
  });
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

const DATE_FIELDS = { NgayTao: 1, NgayDat: 1, NgayNhap: 1 };

function rowOf_(name, obj) {
  return SHEETS[name].map(function (h) {
    const v = obj[h];
    if (v === undefined || v === null) return '';
    // Ngày được gửi về client dạng chuỗi ISO -> ghi lại dạng Date để sheet giữ kiểu ngày
    if (DATE_FIELDS[h] && typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) return new Date(v);
    return v;
  });
}

function writeRow_(name, rowNum, obj) {
  sheet_(name).getRange(rowNum, 1, 1, SHEETS[name].length).setValues([rowOf_(name, obj)]);
}

function appendRows_(name, objs) {
  if (!objs.length) return;
  const sh = sheet_(name);
  sh.getRange(sh.getLastRow() + 1, 1, objs.length, SHEETS[name].length)
    .setValues(objs.map(function (o) { return rowOf_(name, o); }));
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
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function clean_(obj) {
  const o = {};
  Object.keys(obj).forEach(function (k) { if (k !== '_row') o[k] = obj[k]; });
  return o;
}

/* ======================= API: dữ liệu chung ======================= */

function getBootstrap() {
  const ss = trySS_();
  if (!ss) return { needsSetup: true };
  ensureSheets_(ss);
  return {
    dataFile: fileInfo_(ss),
    products: readTable_('SanPham').map(clean_),
    customers: readTable_('KhachHang').map(clean_),
    orders: readTable_('DonHang').map(clean_),
    imports: readTable_('NhapKho').map(clean_),
    statuses: STATUSES,
    payments: PAYMENTS,
    channels: CHANNELS,
    lowStock: LOW_STOCK,
  };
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
    const width = Math.max(sh.getLastColumn(), expected.length);
    const header = sh.getRange(1, 1, 1, width).getValues()[0];
    for (let i = 0; i < expected.length; i++) {
      if (String(header[i]).trim() !== expected[i]) {
        problems.push('Sheet "' + name + '", cột ' + (i + 1) + ': cần "' + expected[i] +
          '" nhưng đang là "' + String(header[i]).trim() + '"');
        break;
      }
    }
  });
  if (problems.length) {
    throw new Error('File không đúng cấu trúc dữ liệu của app:\n- ' + problems.join('\n- '));
  }
}

/**
 * Dùng một Google Sheet có sẵn (dán URL hoặc ID) làm file dữ liệu.
 * Kiểm tra cấu trúc, tự tạo các sheet còn thiếu (kèm dòng tiêu đề), rồi lưu lựa chọn.
 */
function useExistingSheet(urlOrId) {
  const m = String(urlOrId || '').match(/\/d\/([a-zA-Z0-9_-]+)/);
  const id = m ? m[1] : str_(urlOrId);
  if (!/^[a-zA-Z0-9_-]{20,}$/.test(id)) throw new Error('URL hoặc ID Google Sheet không hợp lệ.');
  let ss;
  try {
    ss = SpreadsheetApp.openById(id);
  } catch (e) {
    throw new Error('Không mở được file. Kiểm tra lại link và quyền truy cập của tài khoản triển khai app.');
  }
  return withLock_(function () {
    checkLayout_(ss);
    ensureSheets_(ss);
    PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
    return fileInfo_(ss);
  });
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
    };
    const existing = p.MaSP ? findBy_(rows, 'MaSP', p.MaSP) : null;
    if (existing) {
      const merged = Object.assign({}, existing, data);
      writeRow_('SanPham', existing._row, merged);
      return clean_(merged);
    }
    const code = str_(p.MaSP) || nextId_(rows, 'MaSP', 'SP', 4);
    if (findBy_(rows, 'MaSP', code)) throw new Error('Mã sản phẩm ' + code + ' đã tồn tại.');
    const created = Object.assign({ MaSP: code, NgayTao: new Date() }, data);
    appendRows_('SanPham', [created]);
    created.NgayTao = toClient_(created.NgayTao);
    return created;
  });
}

function deleteProduct(maSP) {
  return withLock_(function () {
    const row = findBy_(readTable_('SanPham'), 'MaSP', maSP);
    if (!row) throw new Error('Không tìm thấy sản phẩm ' + maSP);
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
    sheet_('KhachHang').deleteRow(row._row);
    return true;
  });
}

/* ======================= API: đơn hàng ======================= */

/**
 * order = { MaKH?, TenKH, SDT, DiaChi, KenhBan, GiamGia, PhiShip, ThanhToan, GhiChu,
 *           items: [{ MaSP, SoLuong, DonGia }] }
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
    if (!cust) {
      cust = saveCustomer_({ TenKH: order.TenKH, SDT: order.SDT, DiaChi: order.DiaChi }, customers);
    }

    const subtotal = lines.reduce(function (s, l) { return s + l.ThanhTien; }, 0);
    const discount = num_(order.GiamGia);
    const ship = num_(order.PhiShip);
    const orders = readTable_('DonHang');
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
      TongTien: Math.max(0, subtotal - discount + ship),
      ThanhToan: str_(order.ThanhToan) || PAYMENTS[0],
      TrangThai: STATUSES[0],
      GhiChu: str_(order.GhiChu),
    };

    appendRows_('DonHang', [header]);
    appendRows_('ChiTietDH', lines.map(function (l) { return Object.assign({ MaDH: header.MaDH }, l); }));
    adjustStock_(products, need, -1);

    header.NgayDat = toClient_(header.NgayDat);
    return header;
  });
}

function adjustStock_(products, qtyByCode, sign) {
  Object.keys(qtyByCode).forEach(function (ma) {
    const p = findBy_(products, 'MaSP', ma);
    if (!p) return; // sản phẩm đã bị xóa
    p.TonKho = num_(p.TonKho) + sign * qtyByCode[ma];
    sheet_('SanPham').getRange(p._row, SHEETS.SanPham.indexOf('TonKho') + 1).setValue(p.TonKho);
  });
}

function getOrderItems(maDH) {
  return readTable_('ChiTietDH')
    .filter(function (r) { return String(r.MaDH) === String(maDH); })
    .map(clean_);
}

/** changes = { TrangThai?, ThanhToan?, GhiChu? }. Hủy đơn sẽ hoàn lại tồn kho. */
function updateOrder(maDH, changes) {
  return withLock_(function () {
    const order = findBy_(readTable_('DonHang'), 'MaDH', maDH);
    if (!order) throw new Error('Không tìm thấy đơn hàng ' + maDH);

    const newStatus = changes.TrangThai || order.TrangThai;
    if (STATUSES.indexOf(newStatus) < 0) throw new Error('Trạng thái không hợp lệ: ' + newStatus);

    const wasCancelled = order.TrangThai === CANCELLED;
    const isCancelled = newStatus === CANCELLED;
    if (wasCancelled !== isCancelled) {
      const products = readTable_('SanPham');
      const qty = {};
      getOrderItems(maDH).forEach(function (i) { qty[i.MaSP] = (qty[i.MaSP] || 0) + num_(i.SoLuong); });
      if (!isCancelled) {
        // Khôi phục đơn đã hủy -> phải đủ hàng
        Object.keys(qty).forEach(function (ma) {
          const p = findBy_(products, 'MaSP', ma);
          if (p && num_(p.TonKho) < qty[ma]) {
            throw new Error('Không đủ tồn kho "' + p.TenSP + '" để khôi phục đơn.');
          }
        });
      }
      adjustStock_(products, qty, isCancelled ? 1 : -1);
    }

    order.TrangThai = newStatus;
    if (changes.ThanhToan !== undefined) order.ThanhToan = str_(changes.ThanhToan);
    if (changes.GhiChu !== undefined) order.GhiChu = str_(changes.GhiChu);
    writeRow_('DonHang', order._row, order);
    return clean_(order);
  });
}

/* ======================= API: nhập kho ======================= */

/** e = { MaSP, SoLuong, GiaNhap, NhaCungCap, GhiChu } */
function importStock(e) {
  return withLock_(function () {
    const qty = num_(e.SoLuong);
    if (qty <= 0) throw new Error('Số lượng nhập phải lớn hơn 0.');
    const products = readTable_('SanPham');
    const p = findBy_(products, 'MaSP', e.MaSP);
    if (!p) throw new Error('Không tìm thấy sản phẩm ' + e.MaSP);
    const cost = e.GiaNhap === '' || e.GiaNhap === undefined ? num_(p.GiaNhap) : num_(e.GiaNhap);

    const entry = {
      MaPN: nextId_(readTable_('NhapKho'), 'MaPN', 'PN', 5),
      NgayNhap: new Date(),
      MaSP: p.MaSP,
      TenSP: p.TenSP,
      SoLuong: qty,
      GiaNhap: cost,
      ThanhTien: qty * cost,
      NhaCungCap: str_(e.NhaCungCap),
      GhiChu: str_(e.GhiChu),
    };
    appendRows_('NhapKho', [entry]);

    p.TonKho = num_(p.TonKho) + qty;
    p.GiaNhap = cost;
    writeRow_('SanPham', p._row, p);

    entry.NgayNhap = toClient_(entry.NgayNhap);
    return { entry: entry, product: clean_(p) };
  });
}

/* ======================= API: báo cáo ======================= */

/** Thống kê sản phẩm bán chạy & lợi nhuận gộp (bỏ qua đơn đã hủy). */
function getReport() {
  if (!trySS_()) return { topProducts: [], grossProfit: 0 };
  const valid = {};
  readTable_('DonHang').forEach(function (o) {
    if (o.TrangThai !== CANCELLED) valid[o.MaDH] = true;
  });
  const cost = {};
  readTable_('SanPham').forEach(function (p) { cost[p.MaSP] = num_(p.GiaNhap); });

  const byProduct = {};
  let profit = 0;
  readTable_('ChiTietDH').forEach(function (i) {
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
