/*
 * Giả lập Google (chỉ để thử bản web trên máy, dev/web-test.html): đăng nhập GIS, userinfo,
 * Sheets API v4 (đọc/ghi giá trị, tạo file, thêm/xóa sheet) và Drive API (tìm theo appProperties).
 * Dữ liệu giả lưu trong localStorage "mock.store" để tải lại trang vẫn còn.
 * Đổi tài khoản thử: localStorage.setItem('mock.email', 'ten@gmail.com').
 */
(function () {
  var LICENSE_ID = '1_6kSZpdJ5EeQezrnjYTbUa-8m_7AiIT9Iu7DOS_XeEQ';
  function serial(y, m, d) { return Date.UTC(y, m - 1, d) / 86400000 + 25569; }
  function load() {
    var s = JSON.parse(localStorage.getItem('mock.store') || 'null');
    if (s) return s;
    s = { seq: 1, files: {} };
    s.files[LICENSE_ID] = { title: 'Danh sách', owner: 'admin', public: true, appProperties: {}, sheets: [
      { sheetId: 0, title: 'Trang tính1', values: [
        ['Email', 'Enddate', 'Link Google Sheet'],
        ['shop@gmail.com', serial(2027, 12, 31), ''],
        ['hethan@gmail.com', serial(2026, 1, 1), ''],
        ['ganhet@gmail.com', serial(2026, 12, 21), 'https://docs.google.com/spreadsheets/d/khongduocdung/edit'],
      ] }] };
    return s;
  }
  var store = load();
  function save() { localStorage.setItem('mock.store', JSON.stringify(store)); }
  window.__mock = { store: function () { return store; }, reset: function () { localStorage.removeItem('mock.store'); store = load(); }, log: [] };
  function email() { return localStorage.getItem('mock.email') || 'shop@gmail.com'; }

  /* ----- Google Identity Services ----- */
  window.google = window.google || {};
  google.accounts = { oauth2: {
    initTokenClient: function (cfg) {
      return { requestAccessToken: function () {
        setTimeout(function () { cfg.callback({ access_token: 'tok-' + email(), expires_in: 3600, scope: cfg.scope }); }, 50);
      } };
    },
    hasGrantedAllScopes: function () { return true; },
    revoke: function (t, cb) { setTimeout(cb, 10); },
  } };

  /* ----- A1 ----- */
  function colNum(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + s.charCodeAt(i) - 64; return n; }
  function parseRange(a1) {
    var m = /^'((?:[^']|'')*)'(?:!(.*))?$/.exec(a1) || /^([^!]*)(?:!(.*))?$/.exec(a1);
    var title = m[1].replace(/''/g, "'"), ref = m[2] || '';
    var r = { title: title, r1: 1, c1: 1, r2: Infinity, c2: Infinity };
    var cells = /^([A-Z]*)(\d*)(?::([A-Z]*)(\d*))?$/.exec(ref);
    if (ref && cells) {
      if (cells[1]) r.c1 = colNum(cells[1]); if (cells[2]) r.r1 = +cells[2];
      if (cells[3]) r.c2 = colNum(cells[3]); if (cells[4]) r.r2 = +cells[4];
      if (!cells[3] && !cells[4]) { r.r2 = r.r1; r.c2 = r.c1; }
    }
    return r;
  }
  function sheetOf(f, title) {
    var s = f.sheets.filter(function (x) { return x.title === title; })[0];
    if (!s) throw { status: 400, message: 'Unable to parse range: ' + title };
    return s;
  }
  function trim(values) {
    var out = values.map(function (row) {
      row = row.slice(); while (row.length && (row[row.length - 1] === '' || row[row.length - 1] == null)) row.pop();
      return row;
    });
    while (out.length && !out[out.length - 1].length) out.pop();
    return out;
  }

  /* ----- fetch ----- */
  var realFetch = window.fetch;
  function reply(status, body) {
    return Promise.resolve(new Response(JSON.stringify(body), { status: status, headers: { 'Content-Type': 'application/json' } }));
  }
  window.fetch = function (url, init) {
    init = init || {};
    var u = new URL(url, location.href), method = (init.method || 'GET').toUpperCase();
    var body = init.body ? JSON.parse(init.body) : null;
    var authz = (init.headers && init.headers.Authorization) || '';
    var key = u.searchParams.get('key');
    var user = authz.indexOf('Bearer tok-') === 0 ? authz.slice(11) : '';
    if (!/googleapis\.com$/.test(u.hostname)) return realFetch.apply(this, arguments);
    __mock.log.push(method + ' ' + u.pathname + (u.search ? decodeURIComponent(u.search).slice(0, 120) : ''));
    try {
      if (u.pathname === '/oauth2/v3/userinfo') {
        if (!user) return reply(401, { error: { message: 'no auth' } });
        return reply(200, { email: user, email_verified: true });
      }
      if (!user && !key) return reply(401, { error: { message: 'Request is missing required authentication credential.' } });

      if (u.hostname === 'www.googleapis.com' && u.pathname.indexOf('/drive/v3/files') === 0) {
        var fid = u.pathname.split('/')[4];
        if (!fid && method === 'GET') {
          var q = u.searchParams.get('q');
          var m = /key='([^']+)' and value='([^']+)'/.exec(q);
          var list = Object.keys(store.files).filter(function (id) {
            var f = store.files[id];
            return f.owner === user && !f.trashed && f.appProperties[m[1]] === m[2];
          }).map(function (id) { return { id: id, name: store.files[id].title }; });
          return reply(200, { files: list });
        }
        if (fid && method === 'PATCH') {
          var pf = store.files[fid];
          if (!pf || pf.owner !== user) return reply(404, { error: { message: 'File not found' } });
          Object.assign(pf.appProperties, body.appProperties || {}); save();
          return reply(200, { id: fid });
        }
      }

      if (u.hostname === 'sheets.googleapis.com') {
        var parts = u.pathname.replace('/v4/spreadsheets', '').split('/').filter(Boolean);
        if (!parts.length && method === 'POST') {
          var id = 'mockfile' + (store.seq++) + 'abcdefghijklmnopqrst';
          var nf = { title: body.properties.title, owner: user, appProperties: {}, sheets: [] };
          (body.sheets || [{ properties: { title: 'Trang tính1' } }]).forEach(function (s, i) {
            nf.sheets.push({ sheetId: 1000 + i, title: s.properties.title, values: [] });
          });
          store.files[id] = nf; save();
          return reply(200, { spreadsheetId: id, sheets: nf.sheets.map(function (s, i) { return { properties: { sheetId: s.sheetId, title: s.title, index: i } }; }) });
        }
        var seg = parts[0].split(':'), sid = decodeURIComponent(seg[0]), f = store.files[sid];
        var allowed = f && !f.trashed && (f.owner === user || (key && f.public));
        if (!allowed) return reply(f ? 403 : 404, { error: { message: f ? 'The caller does not have permission' : 'Requested entity was not found.' } });
        if (key && method !== 'GET') return reply(401, { error: { message: 'API keys are not supported by this API for writes' } });

        if (parts.length === 1 && seg[1] === 'batchUpdate') {
          var replies = body.requests.map(function (rq) {
            if (rq.addSheet) {
              var ns = { sheetId: 2000 + (store.seq++), title: rq.addSheet.properties.title, values: [] };
              f.sheets.push(ns); return { addSheet: { properties: { sheetId: ns.sheetId, title: ns.title } } };
            }
            if (rq.deleteSheet) { f.sheets = f.sheets.filter(function (s) { return s.sheetId !== rq.deleteSheet.sheetId; }); return {}; }
            if (rq.updateSheetProperties && rq.updateSheetProperties.fields === 'title') {
              f.sheets.forEach(function (s) { if (s.sheetId === rq.updateSheetProperties.properties.sheetId) s.title = rq.updateSheetProperties.properties.title; });
            }
            return {};
          });
          save();
          return reply(200, { replies: replies });
        }
        if (parts.length === 1 && method === 'GET') {
          return reply(200, { properties: { title: f.title }, sheets: f.sheets.map(function (s, i) { return { properties: { sheetId: s.sheetId, title: s.title, index: i } }; }) });
        }
        var op = parts[1];
        if (op === 'values:batchGet') {
          return reply(200, { valueRanges: u.searchParams.getAll('ranges').map(function (r) {
            var pr = parseRange(r); return { range: r, values: trim(sheetOf(f, pr.title).values) };
          }) });
        }
        if (op === 'values:batchUpdate') {
          if (body.valueInputOption !== 'RAW') throw { status: 400, message: 'expected RAW' };
          body.data.forEach(function (d) {
            var pr = parseRange(d.range), sh = sheetOf(f, pr.title);
            d.values.forEach(function (row, i) {
              var ri = pr.r1 - 1 + i;
              while (sh.values.length <= ri) sh.values.push([]);
              row.forEach(function (v, j) {
                if (v instanceof Object) throw { status: 400, message: 'bad value' };
                sh.values[ri][pr.c1 - 1 + j] = v;
              });
            });
          });
          save();
          return reply(200, { totalUpdatedRows: body.data.length });
        }
        if (op === 'values:batchClear') {
          body.ranges.forEach(function (r) {
            var pr = parseRange(r), sh = sheetOf(f, pr.title);
            for (var i = pr.r1 - 1; i < Math.min(sh.values.length, pr.r2); i++) sh.values[i] = [];
          });
          save();
          return reply(200, {});
        }
      }
      return reply(404, { error: { message: 'mock: not handled ' + method + ' ' + u.pathname } });
    } catch (e) {
      return reply(e.status || 500, { error: { message: e.message || String(e) } });
    }
  };
})();
