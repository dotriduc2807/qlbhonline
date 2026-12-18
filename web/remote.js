/*
 * BẢN WEB (GitHub Pages, docs/index.html): giao diện src/Index.html chạy trên GitHub Pages,
 * mọi lệnh google.script.run.tenHam(...) được gửi tới Apps Script (doPost trong src/Code.gs):
 *   POST window.APP_URL   {"fn": "tenHam", "args": [...], "email": "<gmail người dùng>"}
 * Người dùng không cần đăng nhập Google: chỉ nhập email đã đăng ký; email được nhớ trên trình duyệt.
 * Apps Script tra email trong file danh sách, lấy hạn dùng và link Google Sheet dữ liệu rồi đọc ghi file đó.
 */
(function () {
  'use strict';
  var KEY = 'qlbh.email';
  var APP_URL = String(window.APP_URL || '').trim();

  function getEmail() { try { return localStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function setEmail(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* chế độ riêng tư */ } }

  var SETUP = {
    ok: false, kind: 'setup', email: '', endDate: '', daysLeft: null, warn: false,
    reason: 'Chưa điền URL ứng dụng web Apps Script vào docs/config.js (window.APP_URL). Xem README, mục "Bản web".',
  };

  function call(name, args) {
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(APP_URL)) {
      if (name === 'getBootstrap') return Promise.resolve({ locked: true, license: SETUP });
      if (name === 'getLicenseStatus' || name === 'setLicenseEmail') return Promise.resolve(SETUP);
      return Promise.reject(new Error('[LICENSE] ' + SETUP.reason));
    }
    var email = name === 'setLicenseEmail' ? String(args[0] || '') : getEmail();
    return fetch(APP_URL, {
      method: 'POST',
      // text/plain: yêu cầu "đơn giản", trình duyệt không gửi preflight (Apps Script không trả lời OPTIONS)
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ fn: name, args: args, email: email }),
      redirect: 'follow',
    }).then(function (res) {
      return res.text();
    }, function () {
      throw new Error('Không kết nối được máy chủ Apps Script. Kiểm tra mạng rồi thử lại.');
    }).then(function (text) {
      var data;
      try { data = JSON.parse(text); } catch (e) {
        throw new Error('Apps Script không trả lời đúng. Kiểm tra URL trong docs/config.js và bản triển khai phải để ' +
          '"Người có quyền truy cập: Bất kỳ ai", đã triển khai phiên bản mới nhất của Code.gs.');
      }
      if (!data.ok) throw new Error(data.error || 'Lỗi không xác định.');
      // Server đã kiểm tra email hợp lệ: nhớ lại cho các lần sau
      if (name === 'setLicenseEmail' && data.result && data.result.email) setEmail(data.result.email);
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
