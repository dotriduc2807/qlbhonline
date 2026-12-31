/*
 * BẢN WEB (GitHub Pages, docs/index.html): giao diện src/Index.html chạy trên GitHub Pages,
 * mọi lệnh google.script.run.tenHam(...) được gửi tới Apps Script (doPost trong src/Code.gs):
 *   POST window.APP_URL   {"fn": "tenHam", "args": [...], "email": "<gmail người dùng>", "token": "<phiên PIN>"}
 * Người dùng không cần đăng nhập Google: chỉ nhập email đã đăng ký và mã PIN (nếu có); trình duyệt nhớ cho lần sau.
 * Apps Script tra email trong file danh sách, lấy hạn dùng và link Google Sheet dữ liệu rồi đọc ghi file đó.
 */
(function () {
  'use strict';
  var KEY = 'qlbh.email';
  var APP_URL = String(window.APP_URL || '').trim();

  function getEmail() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  // Phiên đăng nhập bằng mã PIN: chỉ gửi kèm đúng email đã nhập PIN
  var TOKEN_KEY = 'qlbh.token';
  function getToken(email) {
    try { var t = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); return t && t.email === email ? t.token : ''; } catch (e) { return ''; }
  }
  function setToken(email, token) { try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ email: email, token: token })); } catch (e) { /* chế độ riêng tư */ } }
  function setEmail(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* chế độ riêng tư */ } }

  var SETUP = {
    ok: false, kind: 'setup', email: '', endDate: '', daysLeft: null, warn: false,
    reason: 'Chưa điền URL ứng dụng web Apps Script vào docs/config.js (window.APP_URL). Xem README, mục "Bản web".',
  };

  var WRITES = /^(save|delete|record|create|update|import)/;
  var safeRetry = false; // server có nhận ra lệnh ghi gửi lại không (getBootstrap báo)
  var RETRY_AFTER = [1500, 4000];
  // Lệnh thêm mới gửi hỏng mà không rõ server đã ghi chưa: bấm lưu lại y nguyên thì dùng lại mã cũ, không tạo bản trùng
  var CREATES = /^(create|record|import)/, lostIds = {}, LOST_KEEP = 9 * 60 * 1000; // server nhớ mã 10 phút
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 12); }

  function call(name, args) {
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(APP_URL)) {
      if (name === 'getBootstrap') return Promise.resolve({ locked: true, license: SETUP });
      if (name === 'getLicenseStatus' || name === 'setLicenseEmail') return Promise.resolve(SETUP);
      return Promise.reject(new Error('[LICENSE] ' + SETUP.reason));
    }
    var email = name === 'setLicenseEmail' ? String(args[0] || '') : getEmail();
    var write = WRITES.test(name), same = CREATES.test(name) ? JSON.stringify([name, args, email]) : '', old = lostIds[same];
    var rid = !write ? undefined : old && Date.now() - old.at < LOST_KEEP ? old.id : newId();
    var body = JSON.stringify({ fn: name, args: args, email: email, token: getToken(email) || undefined, rid: rid });
    // Lệnh ghi bị rớt mạng: gửi lại cùng mã rid. Lần trước đã ghi rồi thì server chỉ trả lại kết quả, không ghi trùng
    return (function attempt(n) {
      return send(name, body, write).catch(function (e) {
        if (!e.lost || !write) throw e;
        if (!safeRetry || n >= RETRY_AFTER.length) {
          if (same) {
            lostIds[same] = { id: rid, at: Date.now() };
            e.message += ' Có thể lệnh đã được lưu: xem lại danh sách trước khi lưu lại.';
          }
          throw e;
        }
        return new Promise(function (r) { setTimeout(r, RETRY_AFTER[n]); }).then(function () { return attempt(n + 1); });
      });
    })(0).then(function (r) { delete lostIds[same]; return r; });
  }
  /** Lỗi không rõ server đã nhận lệnh hay chưa. */
  function lost(msg) { var e = new Error(msg); e.lost = true; return e; }

  function send(name, body, write) {
    return fetch(APP_URL, {
      method: 'POST',
      keepalive: write && body.length < 60000, // đóng trang ngay sau khi bấm lưu thì lệnh vẫn được gửi đi
      // text/plain: yêu cầu "đơn giản", trình duyệt không gửi preflight (Apps Script không trả lời OPTIONS)
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: body,
      redirect: 'follow',
    }).then(function (res) {
      return res.text();
    }, function () {
      throw lost('Không kết nối được máy chủ Apps Script. Kiểm tra mạng rồi thử lại.');
    }).then(function (text) {
      var data;
      try { data = JSON.parse(text); } catch (e) {
        throw lost('Apps Script không trả lời đúng. Kiểm tra URL trong docs/config.js và bản triển khai phải để ' +
          '"Người có quyền truy cập: Bất kỳ ai", đã triển khai phiên bản mới nhất của Code.gs.');
      }
      if (!data.ok) throw new Error(data.error || 'Lỗi không xác định.');
      // Server đã kiểm tra email hợp lệ: nhớ lại cho các lần sau
      if (name === 'setLicenseEmail' && data.result && data.result.email) {
        var used = data.result.email;
        if (!getToken(used)) try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* bỏ qua */ } // đổi email: bỏ phiên của email trước
        setEmail(used);
        if (data.result.token) setToken(data.result.email, data.result.token);
      }
      if (name === 'getBootstrap') safeRetry = !!(data.result && data.result.safeRetry);
      return data.result;
    });
  }

  function runner(ok, fail) {
    return new Proxy({}, {
      get: function (_, name) {
        if (name === 'withSuccessHandler') return function (f) { return runner(f, fail); };
        if (name === 'withFailureHandler') return function (f) { return runner(ok, f); };
        return function () {
          var args = Array.prototype.slice.call(arguments);
          call(name, args).then(function (r) { if (ok) ok(r); }, function (e) {
            console.error(e);
            if (fail) fail(e instanceof Error ? e : new Error(String(e)));
          });
        };
      },
    });
  }
  window.google = window.google || {};
  window.google.script = { run: runner() };
})();
