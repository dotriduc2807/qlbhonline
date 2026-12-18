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
  Range.prototype.setValue = function (v) { return this.setValues([[v]]); };
  Range.prototype.setFontWeight = function () { return this; };
  Range.prototype.setNumberFormat = function () { return this; };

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
    create: function (name) { return new Spreadsheet(name); },
  };
  var props = {};
  window.PropertiesService = {
    getScriptProperties: function () {
      return {
        getProperty: function (k) { return props.hasOwnProperty(k) ? props[k] : null; },
        setProperty: function (k, v) { props[k] = String(v); },
      };
    },
  };
  window.LockService = { getScriptLock: function () { return { waitLock: function () {}, releaseLock: function () {} }; } };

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
    ];
    orders.forEach(function (o, i) {
      var c = cs[o[0]];
      var res = createOrder({
        TenKH: c[0], SDT: c[1], DiaChi: c[2], KenhBan: o[1], GiamGia: o[3], PhiShip: o[4],
        items: o[2].map(function (x) { return { MaSP: x[0], SoLuong: x[1] }; }),
      });
      // Lùi ngày đặt để biểu đồ có dữ liệu nhiều ngày
      var d = new Date(); d.setDate(d.getDate() - o[5]);
      bound.sheets.DonHang.data[i + 1][1] = d;
      var status = ['Hoàn thành', 'Hoàn thành', 'Đang giao', 'Đang xử lý', 'Mới', 'Mới'][i];
      updateOrder(res.MaDH, { TrangThai: status, ThanhToan: i < 2 ? 'Đã thanh toán (COD)' : 'Chưa thanh toán' });
    });
    importStock({ MaSP: 'SP0001', SoLuong: 20, GiaNhap: 62000, NhaCungCap: 'Xưởng may Tân Bình' });
  };
})();
