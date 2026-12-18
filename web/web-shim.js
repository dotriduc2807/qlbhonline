/*
 * BẢN WEB (GitHub Pages): chạy đúng mã src/Code.gs trong trình duyệt, đọc ghi Google Sheets qua API.
 *
 * Mỗi lần giao diện gọi google.script.run.tenHam(...):
 *   1. Tải (bất đồng bộ) file danh sách đăng ký (đọc công khai bằng API key) và file dữ liệu
 *      của người đang đăng nhập (OAuth, quyền drive.file = chỉ các file do app tạo).
 *   2. Chạy tenHam của Code.gs (đồng bộ) trên bản sao trong bộ nhớ, giả lập SpreadsheetApp.
 *   3. Ghi các dòng đã thay đổi lên Google Sheets, rồi trả kết quả cho giao diện.
 *
 * Cấu hình: docs/config.js (window.QLBH_CONFIG = { clientId, apiKey }).
 * Ngày giờ: hiểu theo giờ máy người dùng (Việt Nam), lưu trên Sheets dạng số ngày (serial) + định dạng ngày.
 */
(function () {
  'use strict';
  window.QLBH_WEB = true;
  var CFG = window.QLBH_CONFIG || {};
  var TZ = 'Asia/Ho_Chi_Minh';
  var DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
  var SCOPES = 'openid email ' + DRIVE_FILE_SCOPE;
  var SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
  var DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
  var USERINFO_API = 'https://www.googleapis.com/oauth2/v3/userinfo';
  var DATA_TAG = 'qlbhData';          // appProperties đánh dấu file dữ liệu do app tạo
  var DATA_NAME_PREFIX = 'Dữ liệu bán hàng';
  var LICENSE_TTL = 10 * 60 * 1000;   // đọc lại file danh sách tối đa 10 phút/lần

  /* ======================= localStorage ======================= */
  var LS = 'qlbh.';
  function lsGet(k) { try { return localStorage.getItem(LS + k); } catch (e) { return null; } }
  function lsSet(k, v) {
    try { if (v === null || v === undefined) localStorage.removeItem(LS + k); else localStorage.setItem(LS + k, String(v)); } catch (e) { /* chế độ riêng tư */ }
  }

  /* ======================= Đăng nhập Google (Google Identity Services) ======================= */
  var auth = null;
  try { auth = JSON.parse(lsGet('auth') || 'null'); } catch (e) { auth = null; }
  function tokenValid() { return !!(auth && auth.token && auth.exp > Date.now() + 60000); }
  function currentEmail() { return tokenValid() ? auth.email : ''; }

  function waitForGis() {
    return new Promise(function (resolve, reject) {
      var t0 = Date.now();
      (function poll() {
        if (window.google && google.accounts && google.accounts.oauth2) return resolve();
        if (Date.now() - t0 > 15000) return reject(new Error('Không tải được thư viện đăng nhập Google. Kiểm tra kết nối mạng rồi tải lại trang.'));
        setTimeout(poll, 100);
      })();
    });
  }

  /** Mở cửa sổ đăng nhập Google (phải gọi từ một cú bấm). switchAccount: cho chọn tài khoản khác. */
  function signIn(switchAccount) {
    if (!CFG.clientId) return Promise.reject(new Error('Trang web chưa được cấu hình: thiếu clientId trong config.js.'));
    return waitForGis().then(function () {
      return new Promise(function (resolve, reject) {
        var client = google.accounts.oauth2.initTokenClient({
          client_id: CFG.clientId,
          scope: SCOPES,
          callback: function (r) {
            if (r && r.error) return reject(new Error('Đăng nhập không thành công (' + r.error + ').'));
            resolve(r);
          },
          error_callback: function (e) {
            var t = e && e.type;
            reject(new Error(t === 'popup_closed' ? 'Bạn đã đóng cửa sổ đăng nhập.'
              : t === 'popup_failed_to_open' ? 'Trình duyệt đã chặn cửa sổ đăng nhập. Cho phép cửa sổ bật lên (pop-up) rồi thử lại.'
              : 'Đăng nhập không thành công.'));
          },
        });
        var opts = { prompt: switchAccount ? 'select_account' : '' };
        var hint = lsGet('lastEmail');
        if (!switchAccount && hint) opts.login_hint = hint;
        client.requestAccessToken(opts);
      });
    }).then(function (r) {
      if (!google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_FILE_SCOPE)) {
        throw new Error('App cần quyền "Xem, sửa, tạo và xóa những tệp Google Drive cụ thể mà bạn dùng với ứng dụng này" ' +
          'để lưu dữ liệu. Đăng nhập lại và tích chọn quyền đó.');
      }
      var token = r.access_token, exp = Date.now() + (Number(r.expires_in) || 3600) * 1000;
      return request('GET', USERINFO_API, undefined, { token: token }).then(function (u) {
        var email = String(u.email || '').toLowerCase();
        if (!email) throw new Error('Không lấy được email của tài khoản Google.');
        auth = { token: token, exp: exp, email: email };
        lsSet('auth', JSON.stringify(auth));
        lsSet('lastEmail', email);
        return email;
      });
    });
  }

  function signOut() {
    var t = auth && auth.token;
    auth = null;
    lsSet('auth', null);
    if (t && window.google && google.accounts && google.accounts.oauth2) {
      return new Promise(function (resolve) { google.accounts.oauth2.revoke(t, function () { resolve(); }); setTimeout(resolve, 3000); });
    }
    return Promise.resolve();
  }

  /* ======================= Gọi API ======================= */
  var SIGNIN_TAG = '[SIGNIN] ';
  function signInError(msg) { return new Error(SIGNIN_TAG + (msg || 'Đăng nhập bằng tài khoản Google đã đăng ký để bắt đầu sử dụng app.')); }

  /** opts.key: dùng API key (đọc file công khai); opts.token: token cụ thể; mặc định token đang đăng nhập. */
  function request(method, url, body, opts) {
    opts = opts || {};
    var headers = {};
    if (opts.key) {
      url += (url.indexOf('?') >= 0 ? '&' : '?') + 'key=' + encodeURIComponent(CFG.apiKey || '');
    } else {
      var token = opts.token || (tokenValid() ? auth.token : '');
      if (!token) return Promise.reject(signInError('Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.'));
      headers.Authorization = 'Bearer ' + token;
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(url, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body) })
      .then(function (res) {
        if (res.status === 401 && !opts.key && !opts.token) {
          if (auth) { auth.exp = 0; lsSet('auth', JSON.stringify(auth)); }
          throw signInError('Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.');
        }
        return res.text().then(function (text) {
          var data = null;
          try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }
          if (!res.ok) {
            var err = new Error((data && data.error && data.error.message) || ('Lỗi ' + res.status));
            err.status = res.status;
            throw err;
          }
          return data;
        });
      }, function () { throw new Error('Không kết nối được Google. Kiểm tra mạng rồi thử lại.'); });
  }

  /* ======================= Ngày giờ <-> số serial của Sheets ======================= */
  // Serial = số ngày kể từ 30/12/1899, theo giờ "trên mặt đồng hồ" (không múi giờ).
  function serialToDate(n) {
    var u = new Date(Math.round((n - 25569) * 86400000));
    return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate(), u.getUTCHours(), u.getUTCMinutes(), u.getUTCSeconds());
  }
  function dateToSerial(d) {
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()) / 86400000 + 25569;
  }
  /** Các tiêu đề cột ngày (đã chuẩn hóa bằng headerKey_ của Code.gs): cột dữ liệu của app + cột enddate. */
  var dateKeys = null;
  function isDateHeader(v) {
    if (typeof v !== 'string' || !v) return false;
    if (!dateKeys) {
      dateKeys = {};
      Object.keys(DATE_FIELDS).forEach(function (k) { dateKeys[headerKey_(k)] = 1; });
      LICENSE_END_HEADERS.forEach(function (k) { dateKeys[k] = 1; });
    }
    return !!dateKeys[headerKey_(v)];
  }
  /** Số trong cột ngày (dòng tiêu đề nằm trong 5 dòng đầu) -> Date, như SpreadsheetApp trả về. */
  function convertDates(rows) {
    var cols = {};
    for (var h = 0; h < Math.min(5, rows.length); h++) {
      rows[h].forEach(function (v, i) { if (cols[i] === undefined && isDateHeader(v)) cols[i] = h; });
    }
    Object.keys(cols).forEach(function (c) {
      for (var r = cols[c] + 1; r < rows.length; r++) {
        if (typeof rows[r][c] === 'number') rows[r][c] = serialToDate(rows[r][c]);
      }
    });
    return rows;
  }
  function toCell(v) {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return isNaN(v) ? '' : dateToSerial(v);
    return v;
  }

  /* ======================= SpreadsheetApp trong bộ nhớ ======================= */
  function hasContent(row) { return !!row && row.some(function (c) { return c !== '' && c !== null && c !== undefined; }); }

  function Range(sheet, row, col, nRows, nCols) {
    this.s = sheet; this.r = row; this.c = col; this.nr = nRows || 1; this.nc = nCols || 1;
  }
  Range.prototype.getValues = function () {
    var out = [];
    for (var i = 0; i < this.nr; i++) {
      var row = this.s.data[this.r - 1 + i] || [], vals = [];
      for (var j = 0; j < this.nc; j++) { var v = row[this.c - 1 + j]; vals.push(v === undefined || v === null ? '' : v); }
      out.push(vals);
    }
    return out;
  };
  Range.prototype.getValue = function () { return this.getValues()[0][0]; };
  Range.prototype.setValues = function (vals) {
    if (this.s.ss.readonly) throw new Error('File chỉ đọc.');
    for (var i = 0; i < vals.length; i++) {
      var idx = this.r - 1 + i;
      while (this.s.data.length <= idx) this.s.data.push([]);
      for (var j = 0; j < vals[i].length; j++) this.s.data[idx][this.c - 1 + j] = vals[i][j];
    }
    this.s.touch(this.r, this.r + vals.length - 1);
    return this;
  };
  Range.prototype.setValue = function (v) { return this.setValues([[v]]); };
  // Định dạng (đậm, màu, kiểu số) không cần cho app: bỏ qua
  ['setFontWeight', 'setNumberFormat', 'setFontSize', 'setBackground'].forEach(function (m) {
    Range.prototype[m] = function () { return this; };
  });

  function Sheet(ss, name, sheetId, data) {
    this.ss = ss; this.name = name; this.sheetId = sheetId; this.data = data || [];
    this.loadedRows = this.data.length;           // số dòng đang có trên Google Sheets
    this.isNew = sheetId === null;                // tạo trong lần gọi này
    this.dirtyMin = Infinity; this.dirtyMax = 0;  // các dòng (1-based) cần ghi lại
    this.frozen = 0;
  }
  Sheet.prototype.touch = function (from, to) {
    this.dirtyMin = Math.min(this.dirtyMin, from);
    this.dirtyMax = Math.max(this.dirtyMax, to);
  };
  Sheet.prototype.getName = function () { return this.name; };
  Sheet.prototype.setName = function (n) {
    if (!this.isNew && n !== this.name) this.renamed = true;
    delete this.ss.sheets[this.name]; this.name = n; this.ss.sheets[n] = this;
    return this;
  };
  Sheet.prototype.getLastRow = function () {
    for (var i = this.data.length - 1; i >= 0; i--) if (hasContent(this.data[i])) return i + 1;
    return 0;
  };
  Sheet.prototype.getLastColumn = function () {
    var w = 0;
    this.data.forEach(function (row) { for (var j = row.length - 1; j >= w; j--) if (row[j] !== '' && row[j] !== null && row[j] !== undefined) { w = j + 1; break; } });
    return w;
  };
  Sheet.prototype.getMaxRows = function () { return Math.max(1000, this.data.length); };
  Sheet.prototype.getRange = function (r, c, nr, nc) {
    if (typeof r !== 'number') throw new Error('Bản web chỉ hỗ trợ getRange(dòng, cột, ...).');
    return new Range(this, r, c, nr, nc);
  };
  Sheet.prototype.getDataRange = function () { return new Range(this, 1, 1, this.getLastRow(), this.getLastColumn()); };
  Sheet.prototype.deleteRow = function (r) {
    var last = this.data.length;
    this.data.splice(r - 1, 1);
    this.touch(r, last); // các dòng phía dưới bị dồn lên
  };
  Sheet.prototype.setFrozenRows = function (n) { this.frozen = n; return this; };
  Sheet.prototype.autoResizeColumns = function () { return this; };

  var pendingCount = 0;
  function Spreadsheet(id, name, readonly) {
    this.id = id; this.name = name; this.readonly = !!readonly;
    this.sheets = {}; this.order = []; this.deleted = [];
    this.isNewFile = false;
  }
  Spreadsheet.prototype.getId = function () { return this.id; };
  Spreadsheet.prototype.getName = function () { return this.name; };
  Spreadsheet.prototype.getUrl = function () { return 'https://docs.google.com/spreadsheets/d/' + this.id + '/edit'; };
  Spreadsheet.prototype.getSheetByName = function (n) { return this.sheets[n] || null; };
  Spreadsheet.prototype.getSheets = function () {
    var self = this;
    return this.order.filter(function (sh) { return self.sheets[sh.name] === sh; });
  };
  Spreadsheet.prototype.insertSheet = function (n) {
    if (this.sheets[n]) throw new Error('Đã có sheet "' + n + '".');
    var sh = new Sheet(this, n, null, []);
    this.sheets[n] = sh; this.order.push(sh);
    return sh;
  };
  Spreadsheet.prototype.deleteSheet = function (sh) {
    delete this.sheets[sh.name];
    if (!sh.isNew) this.deleted.push(sh);
  };

  var files = {};      // id -> Spreadsheet nạp cho lần gọi hiện tại
  var created = [];    // file tạo mới trong lần gọi hiện tại (chưa có ID thật)
  var licenseCache = null; // { at, rows: [{name, values}] }

  window.SpreadsheetApp = {
    openById: function (id) {
      var f = files[id];
      if (!f) throw new Error('Không mở được file ' + id + '.');
      return f;
    },
    create: function (name) {
      var id = 'qlbhpending' + (++pendingCount) + 'xxxxxxxxxxxxxxxx';
      var f = new Spreadsheet(id, name, false);
      f.isNewFile = true;
      f.insertSheet('Sheet1');
      files[id] = f; created.push(f);
      return f;
    },
    getActiveSpreadsheet: function () { return null; },
    getUi: function () { throw new Error('Không có menu Google Sheets trong bản web.'); },
    flush: function () {},
  };

  /* ======================= Các dịch vụ Apps Script khác ======================= */
  window.Session = {
    getScriptTimeZone: function () { return TZ; },
    getActiveUser: function () { return { getEmail: function () { return currentEmail(); } }; },
  };
  // Định dạng theo giờ máy (cùng cách tạo Date ở trên): yyyy, MM, dd, HH, mm, ss
  window.Utilities = {
    formatDate: function (d, tz, pattern) {
      var p = function (n) { return String(n).padStart(2, '0'); };
      var map = { yyyy: d.getFullYear(), MM: p(d.getMonth() + 1), dd: p(d.getDate()), HH: p(d.getHours()), mm: p(d.getMinutes()), ss: p(d.getSeconds()) };
      return pattern.replace(/yyyy|MM|dd|HH|mm|ss/g, function (t) { return map[t]; });
    },
  };
  var PROP = 'prop.';
  var propStore = {
    getProperty: function (k) { return lsGet(PROP + k); },
    setProperty: function (k, v) { lsSet(PROP + k, v); return propStore; },
    deleteProperty: function (k) { lsSet(PROP + k, null); return propStore; },
  };
  window.PropertiesService = { getScriptProperties: function () { return propStore; }, getUserProperties: function () { return propStore; } };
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
  // Một người dùng, các lần gọi chạy tuần tự (hàng đợi bên dưới) nên không cần khóa
  window.LockService = { getScriptLock: function () { return { waitLock: function () {}, tryLock: function () { return true; }, releaseLock: function () {} }; } };

  /* ======================= Nạp file từ Google Sheets ======================= */
  function quote(title) { return "'" + String(title).replace(/'/g, "''") + "'"; }

  /** Đọc toàn bộ các sheet của một file. opts.key: đọc công khai bằng API key. */
  function fetchSpreadsheet(id, opts) {
    var base = SHEETS_API + '/' + encodeURIComponent(id);
    return request('GET', base + '?fields=' + encodeURIComponent('properties(title),sheets(properties(sheetId,title,index))'), undefined, opts)
      .then(function (meta) {
        var sheets = (meta.sheets || []).map(function (s) { return s.properties; })
          .sort(function (a, b) { return (a.index || 0) - (b.index || 0); });
        if (!sheets.length) return { title: meta.properties.title, sheets: [] };
        var q = sheets.map(function (s) { return 'ranges=' + encodeURIComponent(quote(s.title)); }).join('&');
        return request('GET', base + '/values:batchGet?' + q + '&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER', undefined, opts)
          .then(function (vr) {
            return {
              title: meta.properties.title,
              sheets: sheets.map(function (s, i) {
                var r = (vr.valueRanges || [])[i] || {};
                return { sheetId: s.sheetId, title: s.title, values: r.values || [] };
              }),
            };
          });
      });
  }
  function buildSpreadsheet(id, raw, readonly) {
    var ss = new Spreadsheet(id, raw.title, readonly);
    raw.sheets.forEach(function (s) {
      var rows = convertDates(s.values.map(function (r) { return r.slice(); }));
      var sh = new Sheet(ss, s.title, s.sheetId, rows);
      ss.sheets[s.title] = sh; ss.order.push(sh);
    });
    return ss;
  }

  /** File danh sách đăng ký: đọc công khai (API key), nhớ 10 phút. Lỗi thì bỏ qua: Code.gs dùng kết quả lần trước. */
  function loadLicense(force) {
    if (licenseCache && !force && Date.now() - licenseCache.at < LICENSE_TTL) {
      files[LICENSE_FILE_ID] = buildSpreadsheet(LICENSE_FILE_ID, licenseCache.raw, true);
      return Promise.resolve();
    }
    if (!CFG.apiKey) return Promise.resolve();
    return fetchSpreadsheet(LICENSE_FILE_ID, { key: true }).then(function (raw) {
      licenseCache = { at: Date.now(), raw: raw };
      files[LICENSE_FILE_ID] = buildSpreadsheet(LICENSE_FILE_ID, raw, true);
    }, function (e) {
      console.warn('Không đọc được file danh sách:', e.message);
    });
  }

  /** File dữ liệu của người đang đăng nhập: ID nhớ trên máy, hoặc tìm trên Drive file app đã tạo. */
  function findDataFile() {
    var q = "appProperties has { key='" + DATA_TAG + "' and value='1' } and trashed=false";
    return request('GET', DRIVE_API + '?q=' + encodeURIComponent(q) + '&orderBy=createdTime&fields=' +
      encodeURIComponent('files(id,name)') + '&spaces=drive&pageSize=10').then(function (r) {
      return (r.files && r.files[0] && r.files[0].id) || '';
    });
  }
  function loadData() {
    var email = currentEmail(), key = 'data:' + email;
    var tryLoad = function (id) {
      if (!id) return Promise.resolve(false);
      return fetchSpreadsheet(id).then(function (raw) {
        files[id] = buildSpreadsheet(id, raw, false);
        lsSet(key, id);
        propStore.setProperty('DATA_AUTO:' + email, id);
        return true;
      }, function (e) {
        if (e.status === 404 || e.status === 403) return false; // file đã bị xóa / không còn quyền
        throw e;
      });
    };
    return tryLoad(lsGet(key)).then(function (ok) {
      if (ok) return;
      lsSet(key, null);
      return findDataFile().then(tryLoad).then(function (ok2) {
        // Chưa có file: Code.gs sẽ tự tạo (createDataFile_)
        if (!ok2) { propStore.deleteProperty('DATA_AUTO:' + email); propStore.deleteProperty('DATA_CHECKED'); }
      });
    });
  }

  /* ======================= Ghi thay đổi lên Google Sheets ======================= */
  function a1Col(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

  /** Dải dòng cần ghi của một sheet -> { range, values } và dải cần xóa (sheet ngắn đi). */
  function sheetWrites(sh) {
    var out = { data: [], clear: [] };
    if (sh.dirtyMax === 0 && !sh.isNew) return out;
    var width = 0;
    sh.data.forEach(function (row) { width = Math.max(width, row.length); });
    var from = sh.isNew ? 1 : sh.dirtyMin, to = sh.isNew ? sh.data.length : Math.min(sh.dirtyMax, sh.data.length);
    if (width && to >= from) {
      var values = [];
      for (var r = from; r <= to; r++) {
        var row = sh.data[r - 1] || [], vals = [];
        for (var c = 0; c < width; c++) vals.push(toCell(row[c]));
        values.push(vals);
      }
      out.data.push({ range: quote(sh.name) + '!A' + from + ':' + a1Col(width) + to, values: values });
    }
    if (!sh.isNew && sh.data.length < sh.loadedRows) {
      out.clear.push(quote(sh.name) + '!' + (sh.data.length + 1) + ':' + sh.loadedRows);
    }
    return out;
  }
  /** Định dạng cho sheet mới: tiêu đề đậm, cột ngày hiện dạng ngày, cố định dòng tiêu đề. */
  function newSheetFormats(sh) {
    var req = [], header = sh.data[0] || [];
    if (!header.length) return req;
    req.push({ repeatCell: { range: { sheetId: sh.sheetId, startRowIndex: 0, endRowIndex: 1 },
      cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } });
    header.forEach(function (h, i) {
      if (!DATE_FIELDS[h]) return;
      req.push({ repeatCell: { range: { sheetId: sh.sheetId, startRowIndex: 1, startColumnIndex: i, endColumnIndex: i + 1 },
        cell: { userEnteredFormat: { numberFormat: { type: 'DATE_TIME', pattern: h === 'HanSuDung' ? 'dd/mm/yyyy' : 'dd/mm/yyyy hh:mm' } } },
        fields: 'userEnteredFormat.numberFormat' } });
    });
    if (sh.frozen) {
      req.push({ updateSheetProperties: { properties: { sheetId: sh.sheetId, gridProperties: { frozenRowCount: sh.frozen } },
        fields: 'gridProperties.frozenRowCount' } });
    }
    return req;
  }

  function writeValuesAndFormats(ss, newSheets) {
    var base = SHEETS_API + '/' + encodeURIComponent(ss.id);
    var data = [], clear = [];
    ss.getSheets().forEach(function (sh) {
      var w = sheetWrites(sh);
      data = data.concat(w.data); clear = clear.concat(w.clear);
    });
    var p = Promise.resolve();
    if (clear.length) p = p.then(function () { return request('POST', base + '/values:batchClear', { ranges: clear }); });
    if (data.length) p = p.then(function () { return request('POST', base + '/values:batchUpdate', { valueInputOption: 'RAW', data: data }); });
    var fmt = [];
    newSheets.forEach(function (sh) { fmt = fmt.concat(newSheetFormats(sh)); });
    if (fmt.length) p = p.then(function () { return request('POST', base + ':batchUpdate', { requests: fmt }); });
    return p;
  }

  /** File đã có: xóa/đổi tên/thêm sheet, rồi ghi dữ liệu. */
  function saveFile(ss) {
    var structural = [], added = [];
    ss.deleted.forEach(function (sh) { structural.push({ deleteSheet: { sheetId: sh.sheetId } }); });
    ss.getSheets().forEach(function (sh) {
      if (sh.isNew) { added.push(sh); structural.push({ addSheet: { properties: { title: sh.name } } }); }
      else if (sh.renamed) structural.push({ updateSheetProperties: { properties: { sheetId: sh.sheetId, title: sh.name }, fields: 'title' } });
    });
    var dirty = ss.getSheets().some(function (sh) { return sh.isNew || sh.dirtyMax > 0 || sh.data.length < sh.loadedRows; });
    if (!structural.length && !dirty) return Promise.resolve();
    var p = Promise.resolve();
    if (structural.length) {
      p = request('POST', SHEETS_API + '/' + encodeURIComponent(ss.id) + ':batchUpdate', { requests: structural }).then(function (r) {
        (r.replies || []).forEach(function (rep) {
          if (rep.addSheet) {
            var props = rep.addSheet.properties, sh = ss.sheets[props.title];
            if (sh) sh.sheetId = props.sheetId;
          }
        });
      });
    }
    return p.then(function () { return writeValuesAndFormats(ss, added); });
  }

  /** File mới (SpreadsheetApp.create): tạo trên Drive với đủ các sheet, ghi dữ liệu, đánh dấu file dữ liệu. */
  function createFile(ss) {
    var sheets = ss.getSheets();
    var body = {
      properties: { title: ss.name, locale: 'vi_VN', timeZone: TZ },
      sheets: (sheets.length ? sheets : [ss.insertSheet('Sheet1')]).map(function (sh) { return { properties: { title: sh.name } }; }),
    };
    return request('POST', SHEETS_API, body).then(function (r) {
      var oldId = ss.id;
      ss.id = r.spreadsheetId;
      (r.sheets || []).forEach(function (s) {
        var sh = ss.sheets[s.properties.title];
        if (sh) sh.sheetId = s.properties.sheetId;
      });
      return writeValuesAndFormats(ss, ss.getSheets()).then(function () {
        if (ss.name.indexOf(DATA_NAME_PREFIX) !== 0) return;
        var appProperties = {}; appProperties[DATA_TAG] = '1';
        return request('PATCH', DRIVE_API + '/' + encodeURIComponent(ss.id) + '?fields=id', { appProperties: appProperties }).then(function () {
          lsSet('data:' + currentEmail(), ss.id);
        });
      }).then(function () { return [oldId, ss.id]; });
    });
  }

  /** Thay ID tạm (file vừa tạo) bằng ID thật trong kết quả trả về và trong PropertiesService. */
  function replaceIds(map, text) {
    Object.keys(map).forEach(function (oldId) { text = text.split(oldId).join(map[oldId]); });
    return text;
  }
  function fixStoredIds(map) {
    if (!Object.keys(map).length) return;
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k.indexOf(LS + PROP) !== 0) continue;
        var v = localStorage.getItem(k), nv = replaceIds(map, v);
        if (nv !== v) localStorage.setItem(k, nv);
      }
    } catch (e) { /* bỏ qua */ }
  }

  function flush() {
    var map = {};
    var p = Promise.resolve();
    created.forEach(function (ss) {
      p = p.then(function () { return createFile(ss); }).then(function (pair) { map[pair[0]] = pair[1]; });
    });
    Object.keys(files).forEach(function (id) {
      var ss = files[id];
      if (ss.readonly || ss.isNewFile) return;
      p = p.then(function () { return saveFile(ss); });
    });
    return p.then(function () { fixStoredIds(map); return map; });
  }

  /* ======================= google.script.run ======================= */
  function lockedSignIn() {
    var reason = auth && auth.email
      ? 'Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục.'
      : 'Đăng nhập bằng tài khoản Google đã đăng ký để bắt đầu sử dụng app.';
    if (!CFG.clientId) reason = 'Trang web chưa được cấu hình đăng nhập Google (thiếu clientId trong config.js). Xem README, mục "Bản web".';
    return { ok: false, kind: CFG.clientId ? 'signin' : 'setup', email: '', endDate: '', daysLeft: null, reason: reason, warn: false };
  }

  /** Một lần gọi: nạp dữ liệu -> chạy hàm Code.gs -> ghi thay đổi -> trả kết quả (đã qua JSON như Apps Script). */
  function execute(name, args) {
    files = {}; created = [];
    if (!tokenValid()) {
      var lic = lockedSignIn();
      if (name === 'getBootstrap') return Promise.resolve({ locked: true, license: lic });
      if (name === 'getLicenseStatus') return Promise.resolve(lic);
      return Promise.reject(new Error((lic.kind === 'signin' ? SIGNIN_TAG : '[LICENSE] ') + lic.reason));
    }
    var fresh = name === 'getBootstrap' || name === 'getLicenseStatus';
    return Promise.all([loadLicense(fresh), loadData()]).then(function () {
      if (typeof window[name] !== 'function') throw new Error('Không có hàm ' + name + '.');
      if (typeof licenseMemo_ !== 'undefined') { licenseMemo_ = null; ssMemo_ = null; }
      var res = window[name].apply(null, args);
      var text = JSON.stringify(res === undefined ? null : res);
      return flush().then(function (map) {
        return JSON.parse(replaceIds(map, text));
      }, function (e) {
        if (String(e.message).indexOf(SIGNIN_TAG) >= 0) throw e;
        throw new Error('Không lưu được lên Google Sheets: ' + e.message + ' Tải lại trang rồi thử lại.');
      });
    });
  }

  var queue = Promise.resolve();
  function runner(ok, fail) {
    return new Proxy({}, {
      get: function (_, name) {
        if (name === 'withSuccessHandler') return function (f) { return runner(f, fail); };
        if (name === 'withFailureHandler') return function (f) { return runner(ok, f); };
        return function () {
          var args = JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments)));
          queue = queue.then(function () {
            return execute(name, args).then(function (res) { if (ok) ok(res); }, function (e) {
              console.error(e);
              if (fail) fail(e instanceof Error ? e : new Error(String(e)));
            });
          });
        };
      },
    });
  }
  function attachRun() {
    window.google = window.google || {};
    if (!google.script) google.script = { run: runner() };
  }
  attachRun();

  window.QLBH = {
    signIn: signIn,
    signOut: signOut,
    email: currentEmail,
    configured: function () { return !!(CFG.clientId && CFG.apiKey); },
    _gisLoaded: attachRun, // thư viện Google có thể ghi đè window.google: gắn lại google.script
  };
})();
