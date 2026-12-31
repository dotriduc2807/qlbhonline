/*
 * Giả lập Google Apps Script trong trình duyệt để xem thử giao diện offline.
 * Chạy đúng mã src/Code.gs trên một "spreadsheet" lưu trong bộ nhớ.
 * Chỉ dùng cho phát triển — không đưa file này lên Apps Script.
 */
(function () {
  function Range(sheet, row, col, nRows, nCols) {
    this.s = sheet; this.r = row; this.c = col; this.nr = nRows || 1; this.nc = nCols || 1;
  }
  Range.prototype.getValues = function () {
    var out = [];
    for (var i = 0; i < this.nr; i++) {
      var row = this.s.data[this.r - 1 + i] || [];
      var vals = [];
      for (var j = 0; j < this.nc; j++) { var v = row[this.c - 1 + j]; vals.push(v === undefined ? '' : v); }
      out.push(vals);
    }
    return out;
  };
  Range.prototype.setValues = function (vals) {
    for (var i = 0; i < vals.length; i++) {
      var idx = this.r - 1 + i;
      while (this.s.data.length <= idx) this.s.data.push([]);
      for (var j = 0; j < vals[i].length; j++) this.s.data[idx][this.c - 1 + j] = vals[i][j];
    }
    return this;
  };
  Range.prototype.getValue = function () { return this.getValues()[0][0]; };
  // Ô "chip"/liên kết giả lập: window.__links['<giá trị ô>'] = URL thật
  Range.prototype.getRichTextValue = function () {
    var v = this.getValue();
    return { getLinkUrl: function () { return (window.__links || {})[v] || null; } };
  };
  Range.prototype.setValue = function (v) { return this.setValues([[v]]); };
  Range.prototype.setFontWeight = function () { return this; };
  Range.prototype.setNumberFormat = function () { return this; };
  Range.prototype.setFontSize = function () { return this; };
  Range.prototype.setBackground = function () { return this; };

  function Sheet(name) { this.name = name; this.data = []; }
  Sheet.prototype.getName = function () { return this.name; };
  Sheet.prototype.getLastRow = function () { return this.data.length; };
  Sheet.prototype.getLastColumn = function () {
    return this.data.reduce(function (m, row) { return Math.max(m, row.length); }, 0);
  };
  Sheet.prototype.getMaxRows = function () { return Math.max(1000, this.data.length); };
  Sheet.prototype.getRange = function (r, c, nr, nc) { return new Range(this, r, c, nr, nc); };
  Sheet.prototype.getDataRange = function () {
    var w = this.data.reduce(function (m, row) { return Math.max(m, row.length); }, 0);
    return new Range(this, 1, 1, this.data.length, w);
  };
  Sheet.prototype.deleteRow = function (r) { this.data.splice(r - 1, 1); };
  Sheet.prototype.setFrozenRows = function () {};
  Sheet.prototype.setName = function (n) { this.name = n; return this; };
  Sheet.prototype.autoResizeColumns = function () { return this; };

  // Nhiều "file" Google Sheets trong bộ nhớ, tra theo ID
  var files = {};
  var counter = 0;
  function Spreadsheet(name) {
    this.id = 'demo' + (++counter) + 'xxxxxxxxxxxxxxxxxxxxxxxx';
    this.name = name;
    this.sheets = {};
    this.trashed = false;
    files[this.id] = this;
  }
  Spreadsheet.prototype.getId = function () { return this.id; };
  Spreadsheet.prototype.getName = function () { return this.name; };
  Spreadsheet.prototype.getUrl = function () { return 'https://docs.google.com/spreadsheets/d/' + this.id + '/edit'; };
  Spreadsheet.prototype.getSheetByName = function (n) { return this.sheets[n] || null; };
  Spreadsheet.prototype.insertSheet = function (n) { return (this.sheets[n] = new Sheet(n)); };
  Spreadsheet.prototype.deleteSheet = function (sh) { delete this.sheets[sh.getName()]; };
  Spreadsheet.prototype.getSheets = function () {
    var self = this;
    if (!Object.keys(this.sheets).length) this.insertSheet('Trang tính1');
    return Object.keys(this.sheets).map(function (k) { return self.sheets[k]; });
  };

  // File Sheet chứa script (giống script gắn với một Google Sheet)
  var bound = new Spreadsheet('Dữ liệu mẫu (xem thử)');
  window.__files = files;
  window.__sheets = bound.sheets;
  window.__bound = bound;
  window.SpreadsheetApp = {
    getActiveSpreadsheet: function () { return window.__bound; },
    openById: function (id) {
      var f = files[id];
      if (!f || f.trashed) throw new Error('Không tìm thấy file ' + id);
      return f;
    },
    create: function (name) { var f = new Spreadsheet(name); f.insertSheet('Trang tính1'); window.__created = f; return f; },
    flush: function () {},
  };
  window.Session = { getScriptTimeZone: function () { return 'Asia/Ho_Chi_Minh'; } };
  // Chỉ hỗ trợ các mẫu ngày app dùng; lấy theo giờ máy (đủ cho xem thử)
  window.Utilities = {
    getUuid: function () { return Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2); },
    // Chỉ để xem thử: không phải HMAC thật
    computeHmacSha256Signature: function (text, key) {
      var out = [], s = key + '|' + text;
      for (var i = 0; i < 32; i++) { var h = i * 131 + 7; for (var j = 0; j < s.length; j++) h = (h * 31 + s.charCodeAt(j)) | 0; out.push(h & 255); }
      return out;
    },
    base64EncodeWebSafe: function (bytes) { return btoa(String.fromCharCode.apply(null, bytes)).replace(/\+/g, '-').replace(/\//g, '_'); },
    formatDate: function (d, tz, pattern) {
      var p = function (n) { return String(n).padStart(2, '0'); };
      return pattern.replace('yyyy', d.getFullYear()).replace('MM', p(d.getMonth() + 1)).replace('dd', p(d.getDate()))
        .replace('HH', p(d.getHours())).replace('mm', p(d.getMinutes()));
    },
  };
  var props = {};
  window.PropertiesService = {
    getScriptProperties: function () {
      return {
        getProperty: function (k) { return props.hasOwnProperty(k) ? props[k] : null; },
        setProperty: function (k, v) { props[k] = String(v); },
        deleteProperty: function (k) { delete props[k]; },
      };
    },
  };
  // Bộ nhớ tạm có thời hạn (giây), giống CacheService.getScriptCache()
  var cacheStore = {};
  window.CacheService = {
    getScriptCache: function () {
      return {
        get: function (k) { var e = cacheStore[k]; return e && e.exp > Date.now() ? e.v : null; },
        put: function (k, v, sec) { cacheStore[k] = { v: String(v), exp: Date.now() + (sec || 600) * 1000 }; },
        remove: function (k) { delete cacheStore[k]; },
      };
    },
  };
  window.__clearCache = function () { cacheStore = {}; };
  // doPost (API cho trang web) trả về ContentService; file tự tạo được chia sẻ bằng DriveApp
  window.ContentService = {
    MimeType: { JSON: 'application/json' },
    createTextOutput: function (text) {
      return { setMimeType: function () { return this; }, getContent: function () { return text; } };
    },
  };
  window.__shared = {};
  window.DriveApp = {
    Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' },
    Permission: { VIEW: 'VIEW', EDIT: 'EDIT' },
    getFileById: function (id) { return { setSharing: function (a, p) { window.__shared[id] = a + ':' + p; } }; },
  };
  window.LockService = { getScriptLock: function () { return { waitLock: function () {}, tryLock: function () { return true; }, releaseLock: function () {} }; } };

  // google.script.run: gọi hàm global, trả kết quả bất đồng bộ, mô phỏng tuần tự hóa JSON
  function runner(ok, fail) {
    return new Proxy({}, {
      get: function (_, name) {
        if (name === 'withSuccessHandler') return function (f) { return runner(f, fail); };
        if (name === 'withFailureHandler') return function (f) { return runner(ok, f); };
        return function () {
          var args = JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments)));
          setTimeout(function () {
            try {
              // Mỗi lần gọi server là một lần chạy mới: biến toàn cục của Code.gs được làm mới
              if (typeof licenseMemo_ !== 'undefined') { licenseMemo_ = null; ssMemo_ = null; }
              var res = window[name].apply(null, args);
              ok && ok(res === undefined ? null : JSON.parse(JSON.stringify(res)));
            } catch (e) {
              console.error(e);
              fail && fail(e);
            }
          }, 150);
        };
      },
    });
  }
  window.google = { script: { run: runner() } };

  // Dữ liệu mẫu (chạy sau khi Code.gs đã được nạp)
  window.__seed = function () {
    // File bản quyền giả lập: cùng ID với LICENSE_FILE_ID trong Code.gs
    var lic = new Spreadsheet('Danh sách bản quyền');
    delete files[lic.id]; lic.id = LICENSE_FILE_ID; files[lic.id] = lic;
    var dd = function (n) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
    // File dữ liệu thứ 2 (trống) cấp cho email khác, để thử đổi email -> đổi file
    var other = new Spreadsheet('Dữ liệu cửa hàng 2');
    window.__other = other;
    lic.insertSheet('Sheet1').getRange(1, 1, 9, 5).setValues([
      ['Email', 'EndDate', 'Link Google Sheet', 'Ghi chú', 'PIN'],
      ['cuahang@gmail.com', dd(60), bound.getUrl(), 'Còn hạn', ''],
      ['HetHan@Gmail.com', dd(-1), bound.getUrl(), 'Hết hạn hôm qua', ''],
      ['homnay@gmail.com', dd(0), bound.getUrl(), 'Hết hạn cuối ngày hôm nay', ''],
      ['sapheth@gmail.com', dd(3), bound.getUrl(), 'Còn 3 ngày', ''],
      ['chuoi@gmail.com', '31/12/2020', bound.getUrl(), 'Ngày dạng chữ, đã hết hạn', ''],
      ['cuahang2@gmail.com', dd(90), other.getUrl(), 'File dữ liệu khác', 12345],
      ['chualink@gmail.com', dd(30), '', 'Chưa cấp link: app tự tạo file dữ liệu', ''],
      ['linksai@gmail.com', dd(30), 'https://docs.google.com/spreadsheets/d/khongtontaiXXXXXXXXXXXXXXXX/edit', 'Link tới file không mở được', ''],
    ]);
    PropertiesService.getScriptProperties().setProperty('LICENSE_EMAIL', 'cuahang@gmail.com');
    licenseMemo_ = null; ssMemo_ = null;
    setup();
    var ps = [
      ['Áo thun basic trắng', 'Áo', 'Cái', 65000, 129000, 40],
      ['Áo sơ mi linen', 'Áo', 'Cái', 140000, 289000, 12],
      ['Quần jean slim', 'Quần', 'Cái', 180000, 359000, 3],
      ['Váy hoa nhí', 'Váy', 'Cái', 120000, 249000, 18],
      ['Túi tote canvas', 'Phụ kiện', 'Cái', 45000, 99000, 0],
      ['Mũ lưỡi trai', 'Phụ kiện', 'Cái', 35000, 79000, 25],
    ];
    ps.forEach(function (p) {
      saveProduct({ TenSP: p[0], DanhMuc: p[1], DonVi: p[2], GiaNhap: p[3], GiaBan: p[4], TonKho: p[5] });
    });
    var cs = [
      ['Nguyễn Thị Lan', '0901234567', '12 Lê Lợi, Q.1, TP.HCM'],
      ['Trần Văn Minh', '0912345678', '45 Trần Phú, Hà Đông, Hà Nội'],
      ['Lê Hoàng Anh', '0987654321', '8 Nguyễn Văn Linh, Đà Nẵng'],
    ];
    cs.forEach(function (c) { saveCustomer({ TenKH: c[0], SDT: c[1], DiaChi: c[2] }); });

    var orders = [
      [0, 'Facebook', [['SP0001', 2], ['SP0006', 1]], 0, 25000, 12],
      [1, 'Shopee', [['SP0002', 1]], 20000, 0, 9],
      [2, 'Zalo', [['SP0004', 2]], 0, 30000, 6],
      [0, 'TikTok Shop', [['SP0001', 3]], 0, 20000, 3],
      [1, 'Facebook', [['SP0003', 1], ['SP0006', 2]], 50000, 25000, 1],
      [2, 'Website', [['SP0002', 2]], 0, 0, 0],
      [0, 'Facebook', [['SP0004', 1]], 0, 15000, 40],
      [1, 'Zalo', [['SP0001', 1]], 0, 0, 2],
    ];
    // Trả trước: 'all' = trả đủ, số = trả một phần, 0 = ghi nợ
    var prepaid = ['all', 'all', 100000, 0, 0, 'all', 'all', 0];
    orders.forEach(function (o, i) {
      var c = cs[o[0]];
      var items = o[2].map(function (x) { return { MaSP: x[0], SoLuong: x[1] }; });
      var sub = items.reduce(function (s, it) { return s + it.SoLuong * findBy_(readTable_('SanPham'), 'MaSP', it.MaSP).GiaBan; }, 0);
      var res = createOrder({
        TenKH: c[0], SDT: c[1], DiaChi: c[2], KenhBan: o[1], GiamGia: o[3], PhiShip: o[4], items: items,
        TraTruoc: prepaid[i] === 'all' ? sub - o[3] + o[4] : prepaid[i], HinhThuc: i % 2 ? 'Chuyển khoản' : 'COD',
      });
      // Lùi ngày đặt để biểu đồ có dữ liệu nhiều ngày
      var d = new Date(); d.setDate(d.getDate() - o[5]);
      bound.sheets.DonHang.data[i + 1][1] = d;
      var status = ['Hoàn thành', 'Hoàn thành', 'Đang giao', 'Đang xử lý', 'Mới', 'Mới', 'Hoàn thành', 'Đã hủy'][i];
      updateOrder(res.order.MaDH, { TrangThai: status });
    });
    saveSupplier({ TenNCC: 'Xưởng may Tân Bình', SDT: '0281234567', DiaChi: 'Tân Bình, TP.HCM' });
    importStock({ MaSP: 'SP0001', SoLuong: 20, GiaNhap: 62000, NhaCungCap: 'Xưởng may Tân Bình' });
    importStock({ MaSP: 'SP0002', SoLuong: 10, GiaNhap: 138000, NhaCungCap: 'Xưởng may Tân Bình', DaTra: 500000, HinhThuc: 'Chuyển khoản' });
    importStock({ MaSP: 'SP0006', SoLuong: 30, GiaNhap: 33000, NhaCungCap: 'Phụ kiện Chợ Lớn', DaTra: 0, GhiChu: 'Hẹn trả cuối tháng' });
    // Hàng có hạn sử dụng: tồn đầu kỳ (hạn ghi ở sản phẩm) + lô nhập (hạn ghi ở phiếu nhập)
    var day = function (n) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
    var ymd = function (n) { var d = day(n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    saveProduct({ TenSP: 'Serum vitamin C 30ml', DanhMuc: 'Mỹ phẩm', DonVi: 'Chai', GiaNhap: 150000, GiaBan: 320000, TonKho: 6, HanSuDung: ymd(12) });
    saveProduct({ TenSP: 'Trà sữa túi lọc (hộp)', DanhMuc: 'Thực phẩm', DonVi: 'Hộp', GiaNhap: 40000, GiaBan: 85000, TonKho: 4, HanSuDung: ymd(-3) });
    saveProduct({ TenSP: 'Kem chống nắng SPF50', DanhMuc: 'Mỹ phẩm', DonVi: 'Tuýp', GiaNhap: 120000, GiaBan: 259000, TonKho: 0 });
    importStock({ MaSP: 'SP0007', SoLuong: 12, GiaNhap: 150000, NhaCungCap: 'Phụ kiện Chợ Lớn', HanSuDung: ymd(200) });
    importStock({ MaSP: 'SP0009', SoLuong: 15, GiaNhap: 120000, NhaCungCap: 'Phụ kiện Chợ Lớn', HanSuDung: ymd(25) });
    // Mức tồn riêng cho áo sơ mi (mặc định 5)
    var sm = findBy_(readTable_('SanPham'), 'MaSP', 'SP0002');
    saveProduct(Object.assign({}, sm, { TonToiThieu: 25 }));
  };
})();
