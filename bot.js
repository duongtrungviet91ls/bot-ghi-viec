'use strict';
/*
 * Bot Báo việc MTTQ — bot Zalo ghi việc trong nhóm / chat riêng và nhắc hạn theo giờ hành chính.
 * v3.8: TĂNG TỐC TRẢ LỜI — (1) quyết định tìm web của thư ký gộp vào cuộc gọi hiểu ý
 * (aiUnderstand trả kèm search/query), bỏ hẳn cuộc gọi Gemini riêng secretaryDecideSearch:
 * mỗi câu thư ký bớt một vòng đi về; (2) cuộc gọi phân loại chạy tắt suy luận
 * (thinkingBudget 0, model nào từ chối mức ép thì tự thử lại không ép) và chỉ chờ tối đa
 * 12 giây/model thay vì 30; (3) xử lý tin nhắn song song GIỮA các cuộc trò chuyện bằng
 * hàng đợi theo chat (trong cùng một chat vẫn đúng thứ tự) — câu thư ký chậm không còn
 * chặn các tin sau ở chat khác.
 * v3.7.1: vá lệnh "phiên bản"/"kiểm tra cập nhật" bị lớp AI chen vào trả lời thay (hai
 * lệnh này có ở v3.6 nhưng quên xếp vào nhóm lệnh cứng chạy ngay — isRuleStrong).
 * v3.7: MỞ RỘNG TRA CỨU — lệnh cứng không cần khóa AI: "bot, tỷ giá" (bảng Vietcombank,
 * nhớ đệm 10 phút vì nguồn chỉ cho gọi 1 lần/5 phút), "bot, thời tiết [nơi]" (Open-Meteo,
 * mặc định Lạng Sơn), "bot, tin tức" (Google Tin tức: Mặt trận/Lạng Sơn + thời sự nổi bật).
 * Thư ký: câu hỏi dạng tra cứu (tỷ giá, giá vàng/xăng, thời tiết, tin tức…) bị ÉP tìm web
 * thay vì để AI tự quyết (bản cũ từng từ chối oan câu tỷ giá bằng một "nguyên tắc" bịa);
 * hỏi tỷ giá/thời tiết thì nạp thẳng dữ liệu nguồn chính thức vào ngữ cảnh cho AI.
 * v3.10: lệnh "bot, trạng thái" — bot báo extension còn sống hay mất tín hiệu (theo nhịp
 * ghé cầu nối + phiên bản extension gửi kèm từ v2.41), lệnh đăng đang chờ/đang chạy,
 * và tình trạng cập nhật extension.
 * v3.9: TỰ CẬP NHẬT EXTENSION ĐĂNG BÀI — bot tải bản extension mới từ cùng kho GitHub
 * (ext-version.json + file dưới ext/), kiểm mã băm từng file, chép đè vào thư mục
 * extension đã khai báo 1 lần trong ext-update.json, rồi báo qua cầu nối để extension
 * tự nạp lại khi rảnh; "bot, kiểm tra cập nhật" cũng kiểm tra luôn extension.
 * v3.6.1: vá nhỏ theo ghi chú QA v3.5 — (1) lặp hằng tháng có chữ "hạn" trước "ngày X"
 * thì tiêu đề không còn dính "hạn"; (2) đường AI khi thiếu hạn giữ cờ lặp vào pending.
 * v3.6: TỰ CẬP NHẬT — bot tự kiểm tra bản mới trên kho GitHub của chủ bot (version.json),
 * tự tải + kiểm tra mã băm từng file, sao lưu bản cũ, nhờ updater.js thay file và khởi động
 * lại; bản mới lỗi lúc khởi động thì tự quay về bản cũ và nhắn báo. Lệnh: "bot, phiên bản",
 * "bot, kiểm tra cập nhật". v3.5: việc lặp định kỳ + trực ban Chrome. v3.3: bản tin sáng 07:45.
 * v3.11: CHỐNG TREO + VÁ NÓNG từ log máy thật 24/11 — mọi cuộc gọi Zalo có giới hạn chờ
 * (callApi 30 giây, vòng nghe tin 35 giây: treo là tự ngắt và nghe lại), đăng nhập lúc khởi
 * động tự thử lại tối đa ~2 phút (mạng sau mất điện lên chậm hơn lúc Windows đăng nhập —
 * bản cũ lỗi một lần là chết); GỠ ép thinkingBudget=0 của v3.8 (gemini-3.5-flash-lite trả
 * 400 INVALID_ARGUMENT, lỗi không nhắc chữ "thinking" nên cơ chế thử lại không kích hoạt —
 * một cuộc gọi chết); lệnh phiên bản nhận thêm cách nói "kiểm tra phiên bản".
 * v3.12: SỔ HẠN CÔNG VIỆC — hạn chót LƯU TRÊN NỀN TẢNG Mặt trận số (API /api/bot/so-han,
 * khóa trong file so-han-config.txt cạnh bot.js, KHÔNG nằm trong kho này). Lệnh mới:
 * "bot, hạn: <việc> — <thời hạn>" (bóc hạn xác định theo giờ VN, không bóc được mới nhờ
 * AI rồi HỎI LẠI xác nhận), "bot, sổ hạn" / "bot, hạn", "xong <từ khóa>", "dời hạn <từ
 * khóa> sang <ngày>". Động cơ nhắc bám vòng reminderTick: nhắc sáng theo mốc T-3/T-1/
 * hết hạn hôm nay/quá hạn mỗi ngày (hợp nhất với bản tin 07:45 — bản tin gửi kèm mục
 * Sổ hạn và chính là lượt gửi ghi mốc sáng ngày làm việc) + nhắc trước hạn ~3 giờ;
 * chống nhắc trùng bằng khóa mốc phía máy chủ (cac_moc_da_nhac) nên bot khởi động lại
 * cũng không nhắc lại.
 *
 * Nền tảng: Zalo Bot Platform (Bot Creator). Nhận tin bằng long polling (getUpdates),
 * gửi tin bằng sendMessage — không cần tên miền hay cổng công khai.
 *
 * Chạy:  BOT_TOKEN='123456789:abc-xyz' node bot.js
 * Dữ liệu: ./data/tasks.json (việc theo từng chat) + ./data/state.json (offset getUpdates).
 *
 * Trong nhóm Zalo, nền tảng chỉ chuyển cho bot các tin: (1) @nhắc tên bot, (2) trả lời (quote)
 * một tin của bot — đúng với cách dùng "gọi bot" trong nhóm. Chat riêng: mọi tin đều tới bot.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BOT_VERSION = '3.14.3';

// ============================== CẤU HÌNH ==============================
const CONFIG = {
  // Giờ hành chính: Thứ 2–Thứ 6, sáng 07:30–11:30, chiều 13:30–17:30.
  // Muốn đổi giờ của cơ quan thì sửa ở đây (định dạng [giờ, phút]).
  officeDays: [1, 2, 3, 4, 5], // 0=Chủ nhật … 6=Thứ 7 (theo Date.getDay())
  officeSessions: [[[7, 30], [11, 30]], [[13, 30], [17, 30]]],
  briefingTime: [7, 45], // Bản tin sáng (v3.3): thứ 2–6 lúc 07:45 gửi việc đến hạn hôm nay + quá hạn.
  // Trực ban Chrome (v3.5): lệnh đăng bài chờ quá lâu mà extension không ghé cầu nối thì bot tự xử.
  watchdogStaleMs: 3 * 60 * 1000,   // lệnh chờ >3 phút + extension vắng >3 phút → coi như Chrome đang tắt/ngủ
  watchdogRelaunchMs: 10 * 60 * 1000, // tối thiểu 10 phút giữa 2 lần tự mở Chrome
  watchdogWarnMs: 10 * 60 * 1000,   // lệnh chờ >10 phút vẫn không ai nhận → nhắn cảnh báo vào chat đã ra lệnh (1 lần/lệnh)
  // Tự cập nhật (v3.6): kho GitHub công khai chứa version.json + các file chương trình.
  // Mã nguồn trên kho KHÔNG chứa token/khóa (chúng nằm ở file riêng trên máy này).
  // Biến môi trường BOT_UPDATE_MANIFEST / BOT_UPDATE_BASE cho phép trỏ sang nguồn khác khi kiểm thử.
  updateManifestUrl: process.env.BOT_UPDATE_MANIFEST || 'https://raw.githubusercontent.com/duongtrungviet91ls/bot-ghi-viec/main/version.json',
  updateFilesBase: process.env.BOT_UPDATE_BASE || 'https://raw.githubusercontent.com/duongtrungviet91ls/bot-ghi-viec/main/',
  updateCheckMs: 6 * 60 * 60 * 1000, // 6 giờ tự kiểm tra bản mới 1 lần (và ngay khi khởi động)
  updateOkDelayMs: Number(process.env.BOT_UPDATE_OK_DELAY_MS || 60000), // chạy ổn đủ lâu thì coi như cập nhật thành công
  // Tự cập nhật EXTENSION đăng bài (v3.9): bản kê riêng ext-version.json, file nằm dưới ext/ trên cùng kho.
  // Biến môi trường BOT_EXT_MANIFEST / BOT_EXT_BASE cho phép trỏ sang nguồn khác khi kiểm thử.
  extManifestUrl: process.env.BOT_EXT_MANIFEST || 'https://raw.githubusercontent.com/duongtrungviet91ls/bot-ghi-viec/main/ext-version.json',
  extFilesBase: process.env.BOT_EXT_BASE || 'https://raw.githubusercontent.com/duongtrungviet91ls/bot-ghi-viec/main/ext/',
  extCheckMs: 30 * 60 * 1000, // 30 phút kiểm tra bản extension mới 1 lần
  // Tra cứu trực tiếp (v3.7)
  fxCacheMs: 10 * 60 * 1000,        // Vietcombank chỉ cho gọi 1 lần/5 phút → nhớ đệm 10 phút
  weatherCacheMs: 15 * 60 * 1000,   // thời tiết nhớ đệm 15 phút cho mỗi địa điểm
  newsCacheMs: 10 * 60 * 1000,      // tin tức nhớ đệm 10 phút
  defaultPlace: { name: 'Lạng Sơn', lat: 21.85, lon: 106.76 },
  defaultDueTime: [17, 0],      // Không nói giờ → hạn lúc 17:00 ngày hạn
  pollTimeoutSec: 20,
  // Chống treo (v3.11): trước đây các cuộc gọi Zalo KHÔNG có giới hạn chờ phía máy khách —
  // mạng chết ngầm sau mất điện là bot treo vô hạn (tiến trình sống mà điếc hẳn).
  apiTimeoutMs: 30000,       // giới hạn chờ cho mọi cuộc gọi Zalo thường qua callApi
  pollFetchTimeoutMs: 35000, // giới hạn chờ cho vòng nghe tin: pollTimeoutSec + 15 giây dự phòng — quá là tự ngắt, nghe lại
  loginRetryMs: Number(process.env.BOT_LOGIN_RETRY_MS || 10000), // nghỉ giữa các lần thử đăng nhập lại lúc khởi động
  loginRetryMax: 12,         // thử đăng nhập tối đa 12 lần (~2 phút) — mạng sau mất điện thường lên chậm hơn lúc Windows đăng nhập
  reminderTickMs: 60 * 1000,
  dataDir: path.join(__dirname, 'data'),
  // Lớp AI (Gemini) — hiểu câu nói tự nhiên. Tắt khi không có khóa (ai-key.txt / GEMINI_API_KEY).
  // Danh sách model thử lần lượt: model nào bị Google cho nghỉ hưu (lỗi 404) thì tự nhảy sang model kế tiếp.
  // Thứ tự ưu tiên: bản Lite lên đầu — nó KHÔNG "suy nghĩ" mặc định, sinh ra cho việc trích xuất/phân loại
  // nên trả lời trong 1–3 giây; bản Flash thường thông minh hơn nhưng mặc định bật suy nghĩ mức trung bình
  // (có câu nghĩ quá 30 giây) nên để dự phòng và bị giới hạn token suy nghĩ cho nhanh.
  aiModels: [
    { id: 'gemini-3.5-flash-lite' },
    { id: 'gemini-3.8-flash', thinkingBudget: 256 },
    { id: 'gemini-3.6-flash', thinkingBudget: 256 },
  ],
  aiTimeoutMs: 30000,
  aiClassifyTimeoutMs: 12000, // cuộc gọi phân loại ý định (v3.8): việc nhẹ, treo quá 12 giây thì chuyển model ngay cho nhanh
  searchTimeoutMs: 9000,   // chờ tối đa cho 1 lần tìm web / đọc trang ở chế độ thư ký
  historyMax: 12,          // số lượt hội thoại thư ký ghi nhớ cho mỗi chat (để hiểu câu hỏi tiếp nối)
  bridgePort: 8791,        // cổng cầu nối ngay trên máy này để extension Chrome lấy lệnh đăng bài (chỉ nghe 127.0.0.1)
};

// ============================== TIỆN ÍCH CHỮ ==============================
// Gấp tiếng Việt về không dấu, GIỮ NGUYÊN độ dài chuỗi (để cắt chuỗi gốc theo vị trí tìm được).
function foldVN(s) {
  const map = {
    'àáảãạăằắẳẵặâầấẩẫậ': 'a', 'èéẻẽẹêềếểễệ': 'e', 'ìíỉĩị': 'i',
    'òóỏõọôồốổỗộơờớởỡợ': 'o', 'ùúủũụưừứửữự': 'u', 'ỳýỷỹỵ': 'y', 'đ': 'd',
  };
  let out = s.toLowerCase();
  for (const chars in map) for (const ch of chars) out = out.split(ch).join(map[chars]);
  return out;
}
const pad = (n) => String(n).padStart(2, '0');
function fmtDT(d) {
  const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return `${days[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function atTime(base, [h, m]) { const d = new Date(base); d.setHours(h, m, 0, 0); return d; }
function addDays(base, n) { const d = new Date(base); d.setDate(d.getDate() + n); return d; }

// ============================== GIỜ HÀNH CHÍNH ==============================
function isOffice(dt) {
  if (!CONFIG.officeDays.includes(dt.getDay())) return false;
  const mins = dt.getHours() * 60 + dt.getMinutes();
  return CONFIG.officeSessions.some(([[h1, m1], [h2, m2]]) => mins >= h1 * 60 + m1 && mins <= h2 * 60 + m2);
}
// Thời điểm trong giờ hành chính gần nhất NHỎ HƠN HOẶC BẰNG dt (nếu dt đang trong giờ thì là chính dt).
function prevOfficeTime(dt) {
  for (let back = 0; back < 10; back++) {
    const day = atTime(addDays(dt, -back), [0, 0]);
    if (!CONFIG.officeDays.includes(day.getDay())) continue;
    for (const [start, end] of [...CONFIG.officeSessions].reverse()) {
      const sessStart = atTime(day, start), sessEnd = atTime(day, end);
      if (+dt >= +sessEnd) return sessEnd;          // buổi đã kết thúc → cuối buổi là mốc gần nhất
      if (+dt >= +sessStart) return new Date(dt);   // đang trong buổi → chính dt
    }
  }
  return new Date(dt);
}
// Thời điểm trong giờ hành chính gần nhất LỚN HƠN HOẶC BẰNG dt.
function nextOfficeTime(dt) {
  let d = new Date(dt);
  for (let i = 0; i < 10; i++) {
    if (CONFIG.officeDays.includes(d.getDay())) {
      const mins = d.getHours() * 60 + d.getMinutes();
      for (const [[h1, m1], [h2, m2]] of CONFIG.officeSessions) {
        if (mins < h1 * 60 + m1) return atTime(d, [h1, m1]);
        if (mins < h2 * 60 + m2) return new Date(d);
      }
    }
    d = atTime(addDays(d, 1), [0, 0]);
  }
  return new Date(dt);
}
// Lập các mốc nhắc cho một hạn: 24 giờ trước, sáng ngày đến hạn (07:45), 1 giờ trước.
// Mọi mốc đều được kéo về giờ hành chính và phải nằm TRƯỚC hạn.
function planReminders(due, now) {
  const dueDayStart = atTime(due, [0, 0]);
  const raw = [new Date(+due - 24 * 3600 * 1000), atTime(dueDayStart, [7, 45]), new Date(+due - 3600 * 1000)];
  const out = [];
  for (let t of raw) {
    if (!isOffice(t)) t = prevOfficeTime(t);
    if (+t >= +due) t = prevOfficeTime(new Date(+due - 60 * 1000));
    if (+t > +now && +t < +due && !out.some((x) => +x === +t)) out.push(t);
  }
  if (!out.length) { // Việc tạo sát hạn: nhắc ngay khi tới giờ hành chính gần nhất (hoặc ngay nếu còn kịp)
    const t = isOffice(now) ? new Date(now) : nextOfficeTime(now);
    if (+t < +due) out.push(t);
  }
  return out.sort((a, b) => a - b);
}

// ============================== PHÂN TÍCH HẠN (tiếng Việt) ==============================
// Trả về { due: Date, start, end } — đoạn [start,end) trong chuỗi ĐÃ GẤP là phần diễn tả hạn, hoặc null.
function parseDeadline(folded, now) {
  let m;
  // Giờ cụ thể: 14h, 14h30, 14:30
  let time = null;
  const tm = folded.match(/(\d{1,2})\s*h\s*(\d{2})?|(\d{1,2}):(\d{2})/);
  if (tm) time = [parseInt(tm[1] || tm[3], 10), parseInt(tm[2] || tm[4] || '0', 10)];

  // "X phút nữa" / "sau X phút" — hạn tương đối theo phút (cho kiểu nhắc nhanh)
  if ((m = folded.match(/(\d+)\s*phut\s*nua/)) || (m = folded.match(/sau\s*(\d+)\s*phut/))) {
    return { due: new Date(+now + parseInt(m[1], 10) * 60 * 1000), start: m.index, end: m.index + m[0].length };
  }
  // "sau X giờ"
  if ((m = folded.match(/sau\s*(\d+)\s*gio/))) {
    return { due: new Date(+now + parseInt(m[1], 10) * 3600 * 1000), start: m.index, end: m.index + m[0].length };
  }

  const sessionTime = () => {
    if (/\b(sang|trua)\b/.test(folded)) return [11, 30];
    if (/\bchieu\b/.test(folded)) return [17, 0];
    return null;
  };
  const pickTime = () => time || sessionTime() || CONFIG.defaultDueTime;

  // "X giờ nữa" — hạn tương đối theo giờ
  if ((m = folded.match(/(\d+)\s*gio\s*nua/))) {
    return { due: new Date(+now + parseInt(m[1], 10) * 3600 * 1000), start: m.index, end: m.index + m[0].length };
  }
  // Ngày cụ thể: 25/11 hoặc 25/11/2026
  if ((m = folded.match(/(\d{1,2})\/(\d{1,2})(\/(\d{4}))?/))) {
    const day = parseInt(m[1], 10), mon = parseInt(m[2], 10) - 1;
    let year = m[4] ? parseInt(m[4], 10) : now.getFullYear();
    let due = atTime(new Date(year, mon, day), pickTime());
    if (!m[4] && +due < +now - 12 * 3600 * 1000) { due = atTime(new Date(year + 1, mon, day), pickTime()); }
    return { due, start: m.index, end: m.index + m[0].length };
  }
  // "X ngày nữa"
  if ((m = folded.match(/(\d+)\s*ngay\s*nua/))) {
    const due = atTime(addDays(now, parseInt(m[1], 10)), pickTime());
    return { due, start: m.index, end: m.index + m[0].length };
  }
  // Thứ trong tuần: thứ 2..thứ 7, thứ hai.., chủ nhật / cn
  const wd = { 'thu 2': 1, 'thu hai': 1, 'thu 3': 2, 'thu ba': 2, 'thu 4': 3, 'thu tu': 3, 'thu 5': 4, 'thu nam': 4, 'thu 6': 5, 'thu sau': 5, 'thu 7': 6, 'thu bay': 6, 'chu nhat': 0, 'cn': 0 };
  for (const k in wd) {
    const idx = folded.indexOf(k);
    if (idx !== -1) {
      let add = (wd[k] - now.getDay() + 7) % 7;
      let due = atTime(addDays(now, add), pickTime());
      if (+due <= +now) due = atTime(addDays(now, add + 7), pickTime());
      if (/tuan\s*sau/.test(folded)) due = atTime(addDays(due, 7), pickTime()); // "thứ 3 tuần sau"
      return { due, start: idx, end: idx + k.length };
    }
  }
  // Cuối tháng
  if ((m = folded.match(/cuoi\s*thang/))) {
    const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { due: atTime(last, pickTime()), start: m.index, end: m.index + m[0].length };
  }
  // Cuối tuần (Thứ 6 tuần này) / tuần sau (Thứ 6 tuần sau)
  if ((m = folded.match(/cuoi\s*tuan\s*sau|tuan\s*sau/))) {
    const add = (5 - now.getDay() + 7) % 7 + 7; // Thứ 6 tuần sau
    return { due: atTime(addDays(now, add), pickTime()), start: m.index, end: m.index + m[0].length };
  }
  if ((m = folded.match(/cuoi\s*tuan/))) {
    let add = (5 - now.getDay() + 7) % 7;
    let due = atTime(addDays(now, add), pickTime());
    if (+due <= +now) due = atTime(addDays(now, add + 7), pickTime());
    return { due, start: m.index, end: m.index + m[0].length };
  }
  // Hôm nay / ngày mai / ngày kia (mốt)
  const rel = [ [/ngay\s*kia|\bmot\b/, 2], [/ngay\s*mai|\bmai\b/, 1], [/hom\s*nay|\bnay\b/, 0] ];
  for (const [re, add] of rel) {
    if ((m = folded.match(re))) {
      let due = atTime(addDays(now, add), pickTime());
      if (add === 0 && +due <= +now && time) due = atTime(addDays(now, 1), pickTime()); // nói giờ hôm nay nhưng đã qua → mai
      return { due, start: m.index, end: m.index + m[0].length };
    }
  }
  // Chỉ có giờ, không có ngày → hôm nay, nếu đã qua giờ đó thì mai
  if (time) {
    let due = atTime(now, time);
    if (+due <= +now) due = atTime(addDays(now, 1), time);
    const idx = folded.indexOf(tm[0]);
    return { due, start: idx, end: idx + tm[0].length };
  }
  // Chỉ có buổi (sáng/chiều) không ngày → buổi gần nhất còn ở phía trước
  const st = sessionTime();
  if (st) {
    let due = atTime(now, st);
    if (+due <= +now) due = atTime(addDays(now, 1), st);
    return { due, start: 0, end: folded.length };
  }
  return null;
}

// ============================== PHÂN TÍCH LỆNH ==============================
// Tách một câu lệnh "ghi việc" thành { title, assignee, due, dueText }
function parseAddCommand(rawText, now) {
  let text = rawText.trim();
  let folded = foldVN(text);
  let due = null;

  // Việc lặp (v3.5): có cụm chu kỳ ("lặp … hằng tuần", "mỗi tháng"…) thì nhận diện và cắt khỏi tiêu đề.
  let recur = null;
  const rm = folded.match(/(lap\s+lai\s+|lap\s+|dinh\s+ky\s+)?(hang|moi)\s+(tuan|thang|ngay)\b/);
  if (rm) {
    recur = detectRecur(folded);
    if (recur) {
      text = (text.slice(0, rm.index) + ' ' + text.slice(rm.index + rm[0].length)).replace(/\s{2,}/g, ' ').trim();
      // Chữ "lặp / lặp lại / định kỳ" thường đứng ở đầu câu, tách khỏi cụm chu kỳ → bỏ riêng.
      const lm = foldVN(text).match(/^(lap\s+lai|lap|dinh\s+ky)\s*[:：]?\s*/);
      if (lm) text = text.slice(lm[0].length).trim();
      folded = foldVN(text);
    }
  }
  // Lặp hằng tháng kiểu "ngày 25 … 17h": bộ phân tích hạn hiểu sai "ngày X" đứng một mình
  // (nó gán thành hôm nay) → tự dựng hạn kỳ đầu, đồng thời cắt "ngày X" và giờ khỏi tiêu đề TRƯỚC.
  if (recur && recur.type === 'monthly') {
    const fM = foldVN(text);
    const dm = fM.match(/ngay\s+(\d{1,2})\b/);
    if (dm) {
      const day = Math.min(31, Math.max(1, parseInt(dm[1], 10)));
      const tm = fM.match(/(\d{1,2})\s*h\s*(\d{2})?|(\d{1,2}):(\d{2})/);
      const hh = tm ? parseInt(tm[1] ?? tm[3], 10) : CONFIG.defaultDueTime[0];
      const mm = tm ? parseInt((tm[2] ?? tm[4]) || '0', 10) : CONFIG.defaultDueTime[1];
      let cand = new Date(now.getFullYear(), now.getMonth(), Math.min(day, daysInMonth(now.getFullYear(), now.getMonth())), hh, mm);
      if (cand <= now) cand = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(day, daysInMonth(now.getFullYear(), now.getMonth() + 1)), hh, mm);
      due = cand;
      const spans = [[dm.index, dm.index + dm[0].length]];
      if (tm) spans.push([tm.index, tm.index + tm[0].length]);
      // "hạn"/"trước" đứng ngay trước "ngày X" (vd "hạn ngày 25 hằng tháng 17h"): nhánh
      // này bỏ qua parseDeadline nên từ khóa không bị cắt như đường thường → cắt riêng
      // (v3.6.1: trước đây tiêu đề còn dính "hạn" thành "Nộp báo cáo, hạn").
      const hm = fM.match(/\b(han|truoc)\s*[:：]?\s+(?=ngay\s+\d{1,2}\b)/);
      if (hm) spans.push([hm.index, hm.index + hm[0].length]);
      spans.sort((a, b) => b[0] - a[0]);
      for (const [s, e] of spans) text = (text.slice(0, s) + ' ' + text.slice(e));
      text = text.replace(/\s{2,}/g, ' ').trim();
      folded = foldVN(text);
    }
  }

  // Tìm đoạn hạn: ưu tiên phần sau từ "hạn"/"trước"; không có thì quét cả câu.
  // (Bỏ qua nếu hạn đã được dựng ở nhánh lặp hằng tháng phía trên.)
  let parsed = null;
  if (!due) {
    const hanIdx = folded.search(/\bhan\b|\btruoc\b/);
    if (hanIdx !== -1) { parsed = parseDeadline(folded.slice(hanIdx), now); if (parsed) { parsed.start += hanIdx; parsed.end += hanIdx; } }
    if (!parsed) parsed = parseDeadline(folded, now);
  }
  if (parsed) {
    due = parsed.due;
    // Cắt đoạn hạn khỏi tiêu đề: từ từ khóa hạn (nếu có ngay trước) tới hết đoạn hạn + phần giờ phía sau
    let cutStart = parsed.start, cutEnd = parsed.end;
    const before = folded.slice(Math.max(0, cutStart - 6), cutStart);
    if (/\bhan\s*$|\btruoc\s*$/.test(before)) cutStart -= before.match(/\b(han|truoc)\s*$/)[0].length;
    // giờ có thể nằm ngay sau ngày (vd "thứ 6 17h" — đã nằm trong đoạn nếu cùng vùng; quét thêm tối đa 8 ký tự)
    const tail = folded.slice(cutEnd, cutEnd + 9);
    const tailTime = tail.match(/^\s*(\d{1,2})\s*h\s*(\d{2})?|^\s*(\d{1,2}):(\d{2})/);
    if (tailTime) cutEnd += tailTime[0].length;
    text = (text.slice(0, cutStart) + ' ' + text.slice(cutEnd)).trim();
  }


  // Người được giao: "giao cho anh Tùng" / "cho chị Lan làm"
  let assignee = null;
  const f2 = foldVN(text);
  const am = f2.match(/giao\s*cho\s+([^,.;]+)/) || f2.match(/cho\s+(anh|chi|em|ban|ong|ba)\s+([^,.;]+)/);
  if (am) {
    assignee = text.slice(am.index + (am[0].length - (am[2] || am[1]).length)).trim();
    if (am[1] && /^(anh|chi|em|ban|ong|ba)$/.test(foldVN(am[1]))) assignee = text.slice(am.index, am.index + am[0].length).replace(/^.*?cho\s+/i, '').trim();
    text = (text.slice(0, am.index) + ' ' + text.slice(am.index + am[0].length)).trim();
  }

  const title = text.replace(/^[:：\-\s]+/, '').replace(/[,;\s]+$/, '').trim();
  return { title: title ? title[0].toUpperCase() + title.slice(1) : '', assignee, due, recur };
}

// Lệnh cứng "mạnh": chạy ngay, KHÔNG qua lớp AI. Mọi lệnh có case trong handleMessage đều
// phải có mặt ở đây — thiếu là AI chen vào trả lời thay (đã gặp thật 2026-11-23: lệnh
// "phiên bản" và "kiểm tra cập nhật" bị thư ký AI trả lời văn hoa thay vì chạy lệnh, v3.7.1 vá).
function isRuleStrong(cmd) {
  return ['help', 'list', 'briefing', 'done', 'delete', 'redue', 'remind', 'version', 'update', 'status', 'netlog', 'fx', 'weather', 'news', 'sohan_list', 'sohan_done', 'sohan_move', 'sohan_move_bad', 'sohan_task'].includes(cmd.type) || (cmd.type === 'add' && !!cmd.due) || (cmd.type === 'sohan_add' && !!cmd.dueEpoch);
}

function parseCommandInner(rawText, now) {
  let text = rawText.trim();
  // Bỏ tiếng gọi đầu câu: "@Bot …", "bot ơi", "bot," …
  text = text.replace(/^@\S+\s*/, '').replace(/^bot(\s+oi)?[\s,:]*/i, '').trim();
  const f = foldVN(text);
  let m;
  if (/^(tro giup|help|huong dan)/.test(f) || f === '') return { type: 'help' };
  if (/^(viec hom nay|viec sang|ban tin sang|hom nay co viec gi|viec can lam hom nay)/.test(f)) return { type: 'briefing' };
  if (/^(phien ban|version|kiem tra phien ban)/.test(f)) return { type: 'version' }; // "kiểm tra phiên bản" là cách nói tự nhiên — nhận thêm từ v3.11 (trước đây rơi xuống AI)
  if (/^(kiem tra cap nhat|cap nhat(\s+(di|bot|len))?$)/.test(f)) return { type: 'update' };
  if (/^(trang thai|status)/.test(f)) return { type: 'status' };
  if (/^(nhat ky mang|log mang|mang the nao)/.test(f)) return { type: 'netlog' }; // v3.14.2
  // Tra cứu trực tiếp (v3.7): lệnh cứng, không cần khóa AI.
  if (/^(ty gia|ti gia)\b/.test(f)) return { type: 'fx', code: fxCodeOf(f) };
  if ((m = f.match(/^thoi tiet\b\s*(.*)$/))) return { type: 'weather', place: m[1] ? text.slice(text.length - m[1].length).trim() : '' };
  if (/^(tin tuc|tin moi|doc bao|tin hom nay)\b/.test(f)) return { type: 'news' };
  if ((m = f.match(/^xong\s+(viec\s*)?(\d+)/)) || (m = f.match(/^da\s+xong\s+(viec\s*)?(\d+)/))) return { type: 'done', n: parseInt(m[2], 10) };
  if ((m = f.match(/^(xoa|huy)\s+(viec\s*)?(\d+)/))) return { type: 'delete', n: parseInt(m[3], 10) };
  if ((m = f.match(/^sua\s+han\s+(viec\s*)?(\d+)\s+(.+)/))) {
    const p = parseDeadline(foldVN(m[3]), now);
    return p ? { type: 'redue', n: parseInt(m[2], 10), due: p.due } : { type: 'unknown' };
  }
  // ===== SỔ HẠN (v3.12) — lệnh cứng, xử lý riêng ở handleSohanCommand (không qua AI) =====
  if (f === 'so han' || f === 'han') return { type: 'sohan_list' };
  if ((m = f.match(/^doi han\s+(.+?)\s+sang\s+(.+)$/))) {
    const kwStart = f.indexOf(m[1]);
    const keyword = text.slice(kwStart, kwStart + m[1].length).trim();
    const p = parseSohanDeadline(m[2], now);
    return p ? { type: 'sohan_move', keyword, dueEpoch: p.epochSec } : { type: 'sohan_move_bad', keyword };
  }
  if ((m = f.match(/^(?:da\s+)?xong\s+(\D.+)$/))) {
    const kwStart = f.indexOf(m[1]);
    return { type: 'sohan_done', keyword: text.slice(kwStart, kwStart + m[1].length).trim() };
  }
  {
    // Việc KHÔNG hạn (v3.13): "bot, việc: <tên việc> [#thẻ]" — vào Sổ hạn với han_luc null.
    const vm = f.match(/^viec\s*[:：]\s*/);
    if (vm) {
      const rawBody = text.slice(vm[0].length);
      if (rawBody.trim()) {
        const { text: clean, tuKhoa } = extractHashtags(rawBody);
        if (clean) return { type: 'sohan_task', title: sohanCap(clean), tuKhoa };
      }
    }
    let sohanBody = null;
    const pm = f.match(/^(them han|ghi han|them so han)\b\s*[:：]?\s*/) || f.match(/^han\s*[:：]\s*/);
    if (pm) sohanBody = text.slice(pm[0].length);
    if (sohanBody !== null && sohanBody.trim()) return parseSohanAdd(sohanBody, now);
  }
  if (/^(danh sach|liet ke|xem viec|viec nao|viec)$/.test(f) || /^viec\s+(sắp|sắp den|sắp tới)/.test(f) || /^viec/.test(f) && /den han|sap/.test(f)) return { type: 'list' };
  // Nhắc nhanh kiểu tự nhiên: "nhắc tao, 2 phút nữa đi ngủ", "nhắc mình đi ngủ sau 5 phút"
  if (/(^|\s)nhac\s+(tao|toi|minh|anh|chi|em)\b/.test(f) || /^nhac\b/.test(f)) {
    const p = parseDeadline(f, now);
    if (p) {
      let body = text.slice(0, p.start) + ' ' + text.slice(p.end);
      // Bỏ phần "nhắc tao/…" VÀ mọi chữ phía trước nó (thường là tên bot bị @gọi, vd "Mặt trận Lạng Sơn nhắc tao")
      const nm = foldVN(body).match(/nhac\s+(tao|toi|minh|anh|chi|em)/);
      if (nm) body = body.slice(nm.index + nm[0].length);
      else { const nm2 = foldVN(body).match(/^\s*nhac\s*/); if (nm2) body = body.slice(nm2[0].length); }
      let title = body.replace(/^[\s,:]+/, '').replace(/[\s,]+$/, '').trim();
      title = title ? title[0].toUpperCase() + title.slice(1) : 'Việc được nhắc';
      return { type: 'remind', title, due: p.due };
    }
  }
  const mAdd = f.match(/^(ghi viec|them viec|giao viec|nhac viec|viec moi)/);
  if (mAdd) {
    // Cắt theo bản đã gấp (giữ nguyên độ dài) nên áp được cho cả câu có dấu và không dấu
    let body = text.slice(mAdd[0].length);
    const mCho = foldVN(body).match(/^\s*(cho\s+(tao|toi|minh))?\s*[:：]?\s*/);
    body = body.slice(mCho[0].length);
    return { type: 'add', ...parseAddCommand(body, now) };
  }
  return { type: 'unknown' };
}

function parseCommand(rawText, now) {
  const first = parseCommandInner(rawText, now);
  if (first.type !== 'unknown') return first;
  // Dự phòng cho tin @nhắc tên bot dài trong nhóm (vd "@Bot Mặt trận Lạng Sơn ghi việc: …"):
  // tìm vị trí bắt đầu của từ khóa lệnh trong câu và phân tích lại từ đó.
  const f = foldVN(rawText);
  const m = f.match(/(ghi viec|them viec|giao viec|nhac viec|nhac\s+(tao|toi|minh)|tro giup|danh sach|liet ke|xem viec|viec hom nay|ban tin sang|sua han|xong\s+\d|xoa\s+\d|so han|them han|ghi han|doi han|han\s*[:：]|xong\s+\D)/);
  if (m && m.index > 0) return parseCommandInner(rawText.slice(m.index), now);
  return first;
}

// ============================== LƯU TRỮ ==============================
function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function saveJson(file, data) {
  fs.mkdirSync(CONFIG.dataDir, { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
  fs.renameSync(tmp, file);
}
const tasksFile = path.join(CONFIG.dataDir, 'tasks.json');
const stateFile = path.join(CONFIG.dataDir, 'state.json');
let store = loadJson(tasksFile, { chats: {}, pending: {} }); // chats[chatId] = [task], pending["chatId|userId"] = {title, assignee, recur}
if (!store.users) store.users = {}; // users[userId] = { name, privateChatId, lastSeen } — nạp 1 lần khi người dùng chat riêng với bot
if (!store.history) store.history = {}; // history[chatId] = [{r:'u'|'a', t}] — mạch hội thoại của chế độ thư ký
if (!store.posters) store.posters = []; // posters = [userId] — những người được quyền ra lệnh đăng bài qua bot
if (!store.postQueue) store.postQueue = []; // postQueue = [{id,url,by,byId,chatId,at,status}] — hàng đợi lệnh đăng bài chờ extension xử lý
let state = loadJson(stateFile, { seen: [] });
if (!Array.isArray(state.seen)) state.seen = []; // chống trùng theo message_id (Zalo không có offset/update_id)
const saveStore = () => saveJson(tasksFile, store);
const saveState = () => saveJson(stateFile, state);
let seq = Math.max(0, ...Object.values(store.chats).flat().map((t) => t.seq || 0));

// ============================== ZALO API ==============================
// Token lấy từ biến môi trường BOT_TOKEN; nếu không có thì đọc file token.txt cạnh bot.js
// (file này do Chay_Bot.bat tạo ở lần chạy đầu — chỉ lưu trên máy của người dùng, không commit).
let TOKEN = (process.env.BOT_TOKEN || '').trim();
if (!TOKEN) {
  try { TOKEN = fs.readFileSync(path.join(__dirname, 'token.txt'), 'utf8').split(/\r?\n/)[0].trim(); } catch { TOKEN = ''; }
}
const api = (method) => `https://bot-api.zaloplatforms.com/bot${TOKEN}/${method}`;
async function callApi(method, payload) {
  // (v3.11) Có giới hạn chờ: quá apiTimeoutMs là ngắt và báo lỗi rõ ràng, không treo vô hạn.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.apiTimeoutMs);
  let res;
  try {
    res = await fetch(api(method), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}), signal: ctrl.signal });
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error(`${method}: quá ${Math.round(CONFIG.apiTimeoutMs / 1000)} giây không phản hồi (mạng treo?)`);
    throw e;
  } finally { clearTimeout(timer); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.ok === false || (data.error && data.error !== 0)) {
    throw new Error(`${method}: HTTP ${res.status} ${JSON.stringify(data)}`);
  }
  return data.result ?? data.data ?? data;
}
async function send(chatId, text) {
  // Zalo giới hạn 2.000 ký tự/tin: ưu tiên cắt theo đoạn văn cho dễ đọc, đoạn quá dài mới cắt cứng.
  text = String(text);
  const chunks = [];
  let cur = '';
  for (const para of text.split(/\n{2,}/)) {
    if (cur && (cur + '\n\n' + para).length <= 1900) { cur += '\n\n' + para; continue; }
    if (cur) chunks.push(cur);
    let p = para;
    while (p.length > 1900) { chunks.push(p.slice(0, 1900)); p = p.slice(1900); }
    cur = p;
  }
  if (cur) chunks.push(cur);
  for (const c of chunks) await callApi('sendMessage', { chat_id: chatId, text: c });
}
// Bóc tách phản hồi getUpdates của Zalo. Khác Telegram: Zalo trả TỪNG SỰ KIỆN MỘT dưới dạng
// { ok:true, result:{ message:{...}, event_name:"message.text.received" } } — result KHÔNG phải mảng,
// không có update_id/offset. (Bản cũ chờ mảng nên đã bỏ qua mọi tin nhắn — bot "điếc" dù đăng nhập tốt.)
function extractUpdates(data) {
  const r = data?.result ?? data?.data ?? data;
  if (!r || typeof r !== 'object') return [];
  if (Array.isArray(r)) return r;
  if (Array.isArray(r.updates)) return r.updates;
  if (r.message || r.event_name) return [r];
  return [];
}
// Long polling riêng cho getUpdates: Zalo trả error_code 408 "Request timeout" khi hết
// thời gian chờ mà không có tin mới — đó là trạng thái BÌNH THƯỜNG (không có tin), không phải lỗi.
async function pollUpdates() {
  // (v3.11) Giới hạn chờ phía máy khách: kết nối chết ngầm (sau mất điện/router khởi động
  // lại) làm fetch treo vô hạn ở bản cũ — nay quá pollFetchTimeoutMs là ngắt, vòng lặp
  // ghi log rồi tự nghe lại sau 5 giây.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.pollFetchTimeoutMs);
  let res;
  try {
    res = await fetch(api('getUpdates'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal,
      body: JSON.stringify({ timeout: CONFIG.pollTimeoutSec }), // getUpdates của Zalo chỉ nhận timeout
    });
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error(`getUpdates: quá ${Math.round(CONFIG.pollFetchTimeoutMs / 1000)} giây không phản hồi — ngắt để nghe lại`);
    throw e;
  } finally { clearTimeout(timer); }
  const data = await res.json().catch(() => null);
  const errCode = data?.error_code ?? data?.error?.code;
  if (errCode === 408 || data?.description === 'Request timeout') return [];
  if (!res.ok || !data || data.ok === false || (data.error && data.error !== 0)) {
    throw new Error(`getUpdates: HTTP ${res.status} ${JSON.stringify(data)}`);
  }
  return extractUpdates(data);
}

// ============================== XỬ LÝ VIỆC ==============================
function openTasks(chatId) { return (store.chats[chatId] || []).filter((t) => !t.done); }
function listText(chatId) {
  const list = openTasks(chatId).sort((a, b) => new Date(a.due) - new Date(b.due));
  if (!list.length) return 'Hiện không có việc nào đang mở. Gọi “bot, ghi việc: … hạn …” để thêm việc mới.';
  return '📌 Việc đang mở (theo hạn gần nhất):\n' + list.map((t, i) => {
    const due = new Date(t.due);
    const overdue = +due < Date.now() ? ' ⛔ QUÁ HẠN' : '';
    return `${i + 1}. ${t.title}\n   ⏰ Hạn: ${fmtDT(due)}${t.assignee ? `\n   👤 ${t.assignee}` : ''}${t.recur ? `\n   🔁 Lặp ${t.recur.label}` : ''}${overdue}`;
  }).join('\n');
}

// ============================== SỔ HẠN CÔNG VIỆC (v3.12) ==============================
// Hạn chót cấp cơ quan lưu TRÊN NỀN TẢNG Mặt trận số (không lưu ở máy bot): bot chỉ là
// một khách hàng của API /api/bot/so-han. Cấu hình ở file so-han-config.txt CẠNH bot.js
// (2 dòng URL=… và TOKEN=…, KHÔNG bao giờ đưa vào kho Git — xem so-han-config.example.txt).
// Mọi mốc thời gian của Sổ hạn tính theo GIỜ VIỆT NAM (UTC+7) một cách xác định từ epoch,
// không phụ thuộc múi giờ của máy chạy bot.
// Cơ chế chống nhắc trùng: máy chủ ghi khóa mốc vào cac_moc_da_nhac của từng hạn
// (POST …/reminded); bot chỉ gửi mốc nào chưa có khóa và chỉ ghi khóa SAU khi gửi thành
// công — bot khởi động lại, gửi lại nhịp sau cũng không nhắc trùng.
const SOHAN_CONFIG_FILE = path.join(__dirname, 'so-han-config.txt');
let sohanConfigOverride = null; // chỉ dành cho kiểm thử (setSohanTestDeps)
let sohanFetchImpl = null;       // chỉ dành cho kiểm thử (setSohanTestDeps)
function setSohanTestDeps(deps) {
  if (!deps) { sohanConfigOverride = null; sohanFetchImpl = null; return; }
  if ('config' in deps) sohanConfigOverride = deps.config;
  if ('fetch' in deps) sohanFetchImpl = deps.fetch;
}
function loadSohanConfig() {
  if (sohanConfigOverride) return sohanConfigOverride;
  try {
    const cfg = {};
    for (const line of fs.readFileSync(SOHAN_CONFIG_FILE, 'utf8').split(/\r?\n/)) {
      const i = line.indexOf('=');
      if (i < 1) continue;
      cfg[line.slice(0, i).trim().toUpperCase()] = line.slice(i + 1).trim();
    }
    if (cfg.URL && cfg.TOKEN) return { url: cfg.URL.replace(/\/+$/, ''), token: cfg.TOKEN };
  } catch { /* chưa có file cấu hình */ }
  return null;
}
function sohanErr(code, msg) { const e = new Error(msg); e.code = code; return e; }
async function sohanRequest(method, p, body) {
  const cfg = loadSohanConfig();
  if (!cfg) throw sohanErr('NOT_CONFIGURED', 'chưa có file so-han-config.txt');
  const doFetch = sohanFetchImpl || globalThis.fetch;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  let res;
  try {
    res = await doFetch(cfg.url + p, {
      method, signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', 'X-Bot-Token': cfg.token },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (e) {
    throw sohanErr('NETWORK', e && e.name === 'AbortError' ? 'quá 15 giây không phản hồi' : ('không kết nối được: ' + ((e && e.message) || e)));
  } finally { clearTimeout(timer); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw sohanErr('HTTP_' + res.status, (data && data.error) || ('HTTP ' + res.status));
  return data;
}
const sohanGetOpen = async () => sohanRequest('GET', '/api/bot/so-han/open');
const sohanCreate = async (payload) => sohanRequest('POST', '/api/bot/so-han', payload);
const sohanDone = async (id) => sohanRequest('POST', `/api/bot/so-han/${encodeURIComponent(id)}/done`, {});
const sohanMove = async (id, hanLuc) => sohanRequest('POST', `/api/bot/so-han/${encodeURIComponent(id)}/move`, { han_luc: hanLuc });
const sohanReminded = async (id, key) => sohanRequest('POST', `/api/bot/so-han/${encodeURIComponent(id)}/reminded`, { key });

// ---- Giờ Việt Nam từ epoch (xác định, không lệ thuộc múi giờ máy) ----
const VN_OFFSET_MS = 7 * 3600 * 1000;
function vnParts(ms) {
  const d = new Date(Number(ms) + VN_OFFSET_MS);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), wd: d.getUTCDay() };
}
function vnEpochSec(y, mo, d, h, mi) { return Math.floor((Date.UTC(y, mo - 1, d, h, mi, 0) - VN_OFFSET_MS) / 1000); }
function vnDateStr(ms) { const p = vnParts(ms); return `${p.y}-${pad(p.mo)}-${pad(p.d)}`; }
// Số ngày lịch VN từ thời điểm a tới thời điểm b (dương = b ở ngày sau a).
function vnDayDiff(aMs, bMs) {
  const a = vnParts(aMs), b = vnParts(bMs);
  return Math.round((Date.UTC(b.y, b.mo - 1, b.d) - Date.UTC(a.y, a.mo - 1, a.d)) / 86400000);
}
function fmtSohanDue(epochSec) {
  const p = vnParts(Number(epochSec) * 1000);
  const days = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return `${days[p.wd]}, ${pad(p.d)}/${pad(p.mo)}/${p.y} lúc ${pad(p.h)}:${pad(p.mi)}`;
}
function sohanRelLabel(item, nowMs) {
  if (!item || item.han_luc === null || item.han_luc === undefined) return 'không có hạn';
  const diff = vnDayDiff(nowMs, Number(item.han_luc) * 1000);
  if (diff > 0) return `còn ${diff} ngày`;
  if (diff < 0) return `QUÁ HẠN ${-diff} ngày`;
  return Number(item.han_luc) * 1000 >= nowMs ? 'hôm nay' : 'QUÁ HẠN hôm nay';
}

// ---- Bộ phân tích thời hạn XÁC ĐỊNH cho Sổ hạn (đầu vào: chuỗi ĐÃ GẤP dấu) ----
// Khác parseDeadline của việc nội bộ: mặc định 23:59 (không phải 17:00), ngày dd/mm đã
// qua theo NGÀY VN thì sang năm sau (đúng hôm nay thì giữ năm nay), giờ nhận ở mọi vị
// trí phổ biến quanh ngày ("23:59 ngày 24/11", "24/11 17:00", "17h30 24/11").
// Trả { epochSec, start, end } — [start,end) là đoạn chữ diễn tả hạn trong chuỗi đã gấp.
function parseSohanDeadline(folded, now) {
  const nowMs = now instanceof Date ? +now : Number(now || Date.now());
  const f = String(folded || '');
  let time = null, tm = null;
  const tmTry = f.match(/(\d{1,2}):(\d{2})/) || f.match(/(\d{1,2})\s*h\s*(\d{2})\b/) || f.match(/(\d{1,2})\s*gio\s*(\d{2})\b/) || f.match(/(\d{1,2})\s*h\b/) || f.match(/(\d{1,2})\s*gio\b/);
  if (tmTry) {
    const hh = parseInt(tmTry[1], 10), mm = parseInt(tmTry[2] || '0', 10);
    if (hh <= 23 && mm <= 59) { time = [hh, mm]; tm = tmTry; }
  }
  let date = null, dm = null;
  if ((dm = f.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/))) {
    const d = parseInt(dm[1], 10), mo = parseInt(dm[2], 10);
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
    const today = vnParts(nowMs);
    let y = dm[3] ? parseInt(dm[3], 10) : today.y;
    if (!dm[3] && (mo < today.mo || (mo === today.mo && d < today.d))) y = today.y + 1; // ngày đã qua → sang năm; đúng hôm nay thì giữ
    const chk = new Date(Date.UTC(y, mo - 1, d));
    if (chk.getUTCDate() !== d || chk.getUTCMonth() !== mo - 1) return null; // ngày không tồn tại (vd 31/2)
    date = { y, mo, d };
  } else if ((dm = f.match(/ngay\s+mai|\bmai\b/))) {
    const t = vnParts(nowMs + 86400000); date = { y: t.y, mo: t.mo, d: t.d };
  } else if ((dm = f.match(/hom\s+nay/))) {
    const t = vnParts(nowMs); date = { y: t.y, mo: t.mo, d: t.d };
  } else {
    const wdMap = { 'thu 2': 1, 'thu hai': 1, 'thu 3': 2, 'thu ba': 2, 'thu 4': 3, 'thu tu': 3, 'thu 5': 4, 'thu nam': 4, 'thu 6': 5, 'thu sau': 5, 'thu 7': 6, 'thu bay': 6, 'chu nhat': 0 };
    let best = null;
    // Khóa dài hơn thắng khi cùng vị trí: "thu bay" chứa "thu ba" — không sắp xếp thì
    // "thứ bảy" bị hiểu nhầm thành thứ ba (đã bắt được ở kiểm thử v3.12).
    for (const k of Object.keys(wdMap).sort((a, b) => b.length - a.length)) {
      const idx = f.indexOf(k);
      if (idx !== -1 && (!best || idx < best.index)) best = { index: idx, len: k.length, wd: wdMap[k] };
    }
    if (best) {
      dm = { index: best.index, 0: f.slice(best.index, best.index + best.len) };
      const add = (best.wd - vnParts(nowMs).wd + 7) % 7; // thứ đó sắp tới; trùng hôm nay → hôm nay
      const t = vnParts(nowMs + add * 86400000); date = { y: t.y, mo: t.mo, d: t.d };
    }
  }
  if (!date) return null;
  const [hh, mm] = time || [23, 59]; // không kèm giờ → 23:59 giờ VN ngày đó
  let start = dm.index, end = dm.index + dm[0].length;
  if (tm) { start = Math.min(start, tm.index); end = Math.max(end, tm.index + tm[0].length); }
  return { epochSec: vnEpochSec(date.y, date.mo, date.d, hh, mm), start, end };
}
function sohanCap(t) { t = String(t || '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; }
// Tách #thẻ khỏi nội dung lệnh (v3.13) → { text, tuKhoa }: thẻ chuyển chữ
// thường, bỏ '#', tối đa 6 thẻ, mỗi thẻ tối đa 30 ký tự, không trùng; phần
// chữ còn lại giữ nguyên để bóc tên việc/hạn. Nền tảng chuẩn hoá lại lần nữa.
function extractHashtags(s) {
  const tags = [];
  const text = String(s || '').replace(/#([^\s#,]+)/g, (m, t) => {
    const tag = t.toLowerCase().slice(0, 30);
    if (tag && !tags.includes(tag) && tags.length < 6) tags.push(tag);
    return ' ';
  }).replace(/\s{2,}/g, ' ').trim();
  return { text, tuKhoa: tags.join(',') };
}
const sohanTagSuffix = (tuKhoa) => tuKhoa ? ` 🏷️ ${String(tuKhoa).split(',').filter(Boolean).map((t) => '#' + t).join(' ')}` : '';
// Tách câu ghi hạn thành { type:'sohan_add', title, dueEpoch|null, rawBody }.
// Ưu tiên dấu phân cách "—"/"–"/" - " (phần sau là thời hạn); không có thì bóc đoạn hạn
// ngay trong câu và phần còn lại là tên việc.
function parseSohanAdd(bodyOrig, now) {
  const { text: body, tuKhoa } = extractHashtags(bodyOrig);
  let sepIdx = -1, sepLen = 0;
  for (const sep of [' — ', ' – ', ' - ']) { const i = body.lastIndexOf(sep); if (i > sepIdx) { sepIdx = i; sepLen = sep.length; } }
  if (sepIdx > 0) {
    const title = body.slice(0, sepIdx).trim();
    const p = parseSohanDeadline(foldVN(body.slice(sepIdx + sepLen)), now);
    if (p) return { type: 'sohan_add', title: sohanCap(title), dueEpoch: p.epochSec, rawBody: body, tuKhoa };
    return { type: 'sohan_add', title: sohanCap(title) || sohanCap(body), dueEpoch: null, rawBody: body, tuKhoa };
  }
  const p = parseSohanDeadline(foldVN(body), now);
  if (p) {
    let title = (body.slice(0, p.start) + ' ' + body.slice(p.end)).replace(/\s{2,}/g, ' ').trim().replace(/[\s,;:—–-]+$/, '').trim();
    const wm = foldVN(title).match(/\b(den han|han|truoc)\s*$/);
    if (wm) title = title.slice(0, title.length - wm[0].length).trim().replace(/[\s,;:]+$/, '').trim();
    return { type: 'sohan_add', title: sohanCap(title), dueEpoch: p.epochSec, rawBody: body, tuKhoa };
  }
  return { type: 'sohan_add', title: sohanCap(body), dueEpoch: null, rawBody: body, tuKhoa };
}

// ---- Khớp từ khóa với tiêu đề hạn đang mở (không phân biệt hoa thường/dấu) ----
function sohanNormKw(s) { return foldVN(s || '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s{2,}/g, ' ').trim(); }
function matchSohanItems(items, keyword) {
  const q = sohanNormKw(keyword);
  if (!q) return [];
  const qToks = q.split(' ');
  return (items || []).filter((it) => {
    const t = sohanNormKw(it.tieu_de);
    if (!t) return false;
    if (t.includes(q)) return true;
    const tToks = t.split(' ');
    return qToks.every((tok) => tToks.includes(tok) || t.includes(tok));
  });
}

// ---- Chọn mốc nhắc (hàm THUẦN — có kiểm thử) ----
// morning=true: mốc sáng theo ngày lịch VN — T3 (còn đúng 3 ngày), T1 (còn 1 ngày),
// DUE (hết hạn hôm nay), OD (đã quá hạn, nhắc MỖI NGÀY nên khóa chứa ngày gửi).
// SOON: còn mở, chưa quá hạn và chỉ còn ≤3 giờ — kiểm ở mọi nhịp.
// Chỉ trả mốc mà khóa của nó CHƯA có trong cac_moc_da_nhac của hạn đó.
// Sự kiện cố định (#sukien: họp, tập huấn) qua giờ là khép lại — máy chủ tự
// đóng khi đọc danh sách mở; phía bot cũng loại khỏi nhắc quá hạn/bản tin để
// đệm cũ không làm nó bị nhắc lại hôm sau. Việc KPI quá hạn vẫn nhắc mỗi ngày.
function sohanIsFixedEvent(item) {
  return String((item && item.tu_khoa) || '').split(',').map((t) => t.trim()).includes('sukien');
}
function sohanMilestones(item, nowMs, opts = {}) {
  const out = [];
  if (!item || item.han_luc === null || item.han_luc === undefined) return out; // việc không hạn: không nhắc
  if (sohanIsFixedEvent(item) && Number(item.han_luc) * 1000 < nowMs) return out; // sự kiện đã qua: không nhắc nữa
  const rec = new Set(item.cac_moc_da_nhac || []);
  const dueMs = Number(item.han_luc) * 1000;
  const D = vnDateStr(dueMs);
  const diff = vnDayDiff(nowMs, dueMs);
  if (opts.morning) {
    let kind = null, key = null;
    if (diff === 3) { kind = 'T3'; key = `T3@${D}`; }
    else if (diff === 1) { kind = 'T1'; key = `T1@${D}`; }
    else if (diff === 0) { kind = 'DUE'; key = `DUE@${D}`; }
    else if (diff < 0) { kind = 'OD'; key = `OD@${D}:${vnDateStr(nowMs)}`; }
    if (kind && !rec.has(key)) out.push({ kind, key });
  }
  if (opts.soon !== false) {
    const nowSec = Math.floor(Number(nowMs) / 1000);
    if (Number(item.han_luc) >= nowSec && Number(item.han_luc) - nowSec <= 3 * 3600) {
      const key = `SOON@${D}`;
      if (!rec.has(key)) out.push({ kind: 'SOON', key });
    }
  }
  return out;
}
function chooseSohanReminders(items, nowMs, morning) {
  return (items || []).flatMap((it) => sohanMilestones(it, nowMs, { morning: !!morning, soon: true }).map((ms) => ({ item: it, kind: ms.kind, key: ms.key })));
}

// ---- Đệm danh sách hạn mở (cho mục Sổ hạn trong bản tin sáng + nhịp nhắc) ----
let sohanCache = { at: 0, items: null };
function setSohanCache(items) { sohanCache = { at: Date.now(), items: items || [] }; }
async function refreshSohanCache() {
  try {
    const data = await sohanGetOpen();
    setSohanCache(Array.isArray(data && data.items) ? data.items : []);
    return sohanCache.items;
  } catch (e) {
    console.error('[Sổ hạn] Không lấy được danh sách hạn mở:', e.message); // lỗi nền: chỉ ghi log, không làm phiền nhóm
    return null;
  }
}
function sohanLine(it, nowMs) {
  return `• ${it.tieu_de} — ⏰ ${fmtSohanDue(it.han_luc)} (${sohanRelLabel(it, nowMs)})${it.nguoi_lien_quan ? ` — 👤 ${it.nguoi_lien_quan}` : ''}`;
}
// Mục xem trong bản tin 07:45 — CHỈ ĐỂ XEM, không ghi mốc (ghi mốc do lượt nhắc sáng).
function sohanBriefingSection(now) {
  if (!sohanCache.items) return null;
  const nowMs = +now;
  const items = (sohanCache.items || []).filter((it) => it.han_luc !== null && it.han_luc !== undefined
    && !(sohanIsFixedEvent(it) && Number(it.han_luc) * 1000 < nowMs));
  const overdue = items.filter((it) => Number(it.han_luc) * 1000 < nowMs);
  const today = items.filter((it) => Number(it.han_luc) * 1000 >= nowMs && vnDayDiff(nowMs, Number(it.han_luc) * 1000) === 0);
  const soon = items.filter((it) => { const d = vnDayDiff(nowMs, Number(it.han_luc) * 1000); return Number(it.han_luc) * 1000 >= nowMs && d >= 1 && d <= 3; });
  if (!overdue.length && !today.length && !soon.length) return '⏰ Hạn hôm nay / sắp tới:\nKhông có hạn nào sắp tới.';
  const parts = ['⏰ Hạn hôm nay / sắp tới:'];
  if (overdue.length) parts.push(`⛔ Đã quá hạn:\n${overdue.map((it) => sohanLine(it, nowMs)).join('\n')}`);
  if (today.length) parts.push(`📌 Hết hạn hôm nay:\n${today.map((it) => sohanLine(it, nowMs)).join('\n')}`);
  if (soon.length) parts.push(`🔜 Trong 3 ngày tới:\n${soon.map((it) => sohanLine(it, nowMs)).join('\n')}`);
  return parts.join('\n');
}
function sohanListText(items, nowMs) {
  if (!items || !items.length) return '📒 Sổ hạn đang trống — chưa có việc nào đang mở.\nGhi hạn mới: “bot, hạn: <tên việc> — <thời hạn>”, ví dụ “bot, hạn: Nộp báo cáo — 24/11 17:00”.\nGhi việc không hạn: “bot, việc: <tên việc>”, ví dụ “bot, việc: Rà soát hồ sơ #kpi”.';
  const deadlines = items.filter((it) => it.han_luc !== null && it.han_luc !== undefined);
  const tasks = items.filter((it) => it.han_luc === null || it.han_luc === undefined);
  const parts = [];
  if (deadlines.length) {
    const lines = deadlines.map((it, i) => `${i + 1}. ${fmtSohanDue(it.han_luc)} — ${it.tieu_de} (${sohanRelLabel(it, nowMs)})${sohanTagSuffix(it.tu_khoa)}${it.nguoi_lien_quan ? `\n   👤 ${it.nguoi_lien_quan}` : ''}${it.ghi_chu ? `\n   📝 ${it.ghi_chu}` : ''}`);
    parts.push(`📒 SỔ HẠN — ${deadlines.length} hạn đang mở (gần nhất trước):\n${lines.join('\n')}`);
  }
  if (tasks.length) {
    const lines = tasks.map((it, i) => `${i + 1}. ${it.tieu_de}${sohanTagSuffix(it.tu_khoa)}${it.nguoi_lien_quan ? `\n   👤 ${it.nguoi_lien_quan}` : ''}${it.ghi_chu ? `\n   📝 ${it.ghi_chu}` : ''}`);
    parts.push(`📋 VIỆC KHÔNG HẠN — ${tasks.length} việc đang mở:\n${lines.join('\n')}`);
  }
  return parts.join('\n\n');
}

// ---- Chờ xác nhận / chờ chọn (tối giản, theo chat+người gửi, hết hạn sau 5 phút) ----
// Dùng cho: (1) hạn do AI bóc — chỉ lưu sau khi người dùng trả lời "đồng ý";
// (2) đóng việc/dời hạn khớp nhiều kết quả — người dùng trả lời số thứ tự.
const sohanPending = new Map();
const sohanPKey = (chatId, userId) => `${chatId}|${userId}`;
function setSohanPending(key, v) { v.expires = Date.now() + 5 * 60 * 1000; sohanPending.set(key, v); }
function getSohanPending(key) {
  const v = sohanPending.get(key);
  if (!v) return null;
  if (Date.now() > v.expires) { sohanPending.delete(key); return null; }
  return v;
}
async function sohanApiFail(chatId, e) {
  if (e && e.code === 'NOT_CONFIGURED') {
    await send(chatId, '⚠️ Tính năng Sổ hạn CHƯA ĐƯỢC CẤU HÌNH trên máy chạy bot (thiếu file so-han-config.txt cạnh bot.js) nên em chưa kết nối được với nền tảng Mặt trận số — hạn này chưa được ghi ở đâu cả. Anh/chị báo quản trị đặt file cấu hình (URL + token do nền tảng cấp) rồi thử lại nhé.');
  } else {
    await send(chatId, `⚠️ Em KHÔNG KẾT NỐI ĐƯỢC với nền tảng Mặt trận số để xử lý Sổ hạn (${(e && e.message) || e}) — thao tác chưa được thực hiện. Anh/chị thử lại sau ít phút nhé.`);
  }
}
// Trả true nếu tin nhắn là câu trả lời cho một chờ Sổ hạn đang mở.
async function handleSohanPending(text, chatId, fromName, userId) {
  const key = sohanPKey(chatId, userId);
  const pend = getSohanPending(key);
  if (!pend) return false;
  const f = foldVN(text).trim();
  const isCancel = /^(huy|huy bo|khong|thoi|bo qua)$/.test(f);
  try {
    if (pend.kind === 'confirm_add') {
      if (/^(dong y|ok|oke|xac nhan|dong y luu|luu di)$/.test(f)) {
        sohanPending.delete(key);
        const item = await sohanCreate({ tieu_de: pend.title, han_luc: pend.han_luc, tu_khoa: pend.tuKhoa || '' });
        sohanCache = { at: 0, items: null };
        await send(chatId, `✅ Đã ghi vào Sổ hạn: ${(item && item.tieu_de) || pend.title}${sohanTagSuffix((item && item.tu_khoa) || pend.tuKhoa)}\n⏰ Hạn: ${fmtSohanDue((item && item.han_luc) || pend.han_luc)}`);
        return true;
      }
      if (isCancel) { sohanPending.delete(key); await send(chatId, 'Đã hủy — hạn này không được ghi vào Sổ hạn.'); return true; }
      return false;
    }
    if (pend.kind === 'choose_done' || pend.kind === 'choose_move') {
      if (isCancel) { sohanPending.delete(key); await send(chatId, 'Đã hủy thao tác Sổ hạn.'); return true; }
      const nm = f.match(/^(\d+)$/);
      if (!nm) return false;
      const pick = pend.items[parseInt(nm[1], 10) - 1];
      if (!pick) { await send(chatId, `Số ${nm[1]} không có trong danh sách vừa liệt kê — anh/chị chọn lại số từ 1 đến ${pend.items.length}, hoặc trả lời “hủy”.`); return true; }
      sohanPending.delete(key);
      if (pend.kind === 'choose_done') {
        await sohanDone(pick.id);
        await send(chatId, `🎉 Đã đóng việc trong Sổ hạn: ${pick.tieu_de} ${sohanDueSuffix(pick)}.`);
      } else {
        const item = await sohanMove(pick.id, pend.newEpoch);
        await send(chatId, `✅ Đã dời hạn “${pick.tieu_de}”: ${pick.han_luc !== null && pick.han_luc !== undefined ? fmtSohanDue(pick.han_luc) : 'không có hạn'} → ${fmtSohanDue((item && item.han_luc) || pend.newEpoch)}.`);
      }
      sohanCache = { at: 0, items: null };
      return true;
    }
  } catch (e) { await sohanApiFail(chatId, e); return true; }
  return false;
}
// Nhờ Gemini bóc câu ghi hạn mà bộ xác định bó tay → { tieu_de, han_luc(epoch giây) } hoặc null.
// Kết quả CHỈ dùng để hỏi lại xác nhận, không lưu thẳng.
async function aiParseSohan(text, now) {
  try {
    const prompt = `Bạn là lớp trích xuất thời hạn cho một sổ hạn công việc ở Việt Nam. Bây giờ là ${fmtSohanDue(Math.floor(+now / 1000))} (giờ Việt Nam).
Đọc câu của người dùng và trả về DUY NHẤT một JSON: {"tieu_de": string|null, "han_luc": string|null}
- tieu_de: tên việc ngắn gọn, bỏ phần diễn tả thời hạn.
- han_luc: thời hạn dạng ISO 8601 kèm múi giờ +07:00 (ví dụ "2026-11-24T23:59:00+07:00"). Không nói giờ thì để 23:59 ngày đó. TUYỆT ĐỐI không bịa: không suy ra được thời hạn thì han_luc=null.
Câu của người dùng: "${String(text).replace(/"/g, '“')}"`;
    const raw = await callGemini(prompt, true, { timeoutMs: CONFIG.aiClassifyTimeoutMs });
    const m = String(raw || '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    const o = JSON.parse(m[0]);
    if (!o || !o.tieu_de) return null;
    let epoch = null;
    if (typeof o.han_luc === 'number' && o.han_luc > 1e9) epoch = Math.floor(o.han_luc);
    else if (typeof o.han_luc === 'string') { const ms = Date.parse(o.han_luc); if (!isNaN(ms)) epoch = Math.floor(ms / 1000); }
    if (!epoch) return null;
    return { tieu_de: sohanCap(o.tieu_de), han_luc: epoch };
  } catch (e) { console.error('[Sổ hạn] AI bóc hạn lỗi:', e.message); return null; }
}
function sohanNumberedList(items, nowMs) {
  return items.map((it, i) => `${i + 1}. ${it.tieu_de} — ${it.han_luc !== null && it.han_luc !== undefined ? `⏰ ${fmtSohanDue(it.han_luc)} (${sohanRelLabel(it, nowMs)})` : 'không có hạn'}`).join('\n');
}
const sohanDueSuffix = (it) => (it && it.han_luc !== null && it.han_luc !== undefined) ? `(hạn ${fmtSohanDue(it.han_luc)})` : '(việc không hạn)';
async function handleSohanCommand(cmd, chatId, fromName, userId, rawText, now) {
  const key = sohanPKey(chatId, userId);
  try {
    switch (cmd.type) {
      case 'sohan_list': {
        const data = await sohanGetOpen();
        const items = Array.isArray(data && data.items) ? data.items : [];
        setSohanCache(items);
        await send(chatId, sohanListText(items, +now));
        return;
      }
      case 'sohan_task': {
        if (!cmd.title) { await send(chatId, 'Anh/chị muốn ghi việc gì? Ví dụ: “bot, việc: Rà soát hồ sơ #kpi”.'); return; }
        const item = await sohanCreate({ tieu_de: cmd.title, han_luc: null, tu_khoa: cmd.tuKhoa || '' });
        sohanCache = { at: 0, items: null };
        await send(chatId, `✅ Đã ghi việc vào Sổ hạn: ${(item && item.tieu_de) || cmd.title}${sohanTagSuffix((item && item.tu_khoa) || cmd.tuKhoa)}\nViệc không có hạn chót — chỉ theo dõi và tính KPI cuối tháng.\nXem sổ: “bot, sổ hạn”. Xong việc thì báo: “xong <từ khóa>”.`);
        return;
      }
      case 'sohan_add': {
        if (!cmd.title) { await send(chatId, 'Anh/chị muốn ghi hạn cho việc gì? Ví dụ: “bot, hạn: Nộp báo cáo — 24/11 17:00”.'); return; }
        if (cmd.dueEpoch) {
          const item = await sohanCreate({ tieu_de: cmd.title, han_luc: cmd.dueEpoch, tu_khoa: cmd.tuKhoa || '' });
          sohanCache = { at: 0, items: null };
          await send(chatId, `✅ Đã ghi vào Sổ hạn: ${(item && item.tieu_de) || cmd.title}${sohanTagSuffix((item && item.tu_khoa) || cmd.tuKhoa)}\n⏰ Hạn: ${fmtSohanDue((item && item.han_luc) || cmd.dueEpoch)}\nXem sổ: “bot, sổ hạn”. Xong việc thì báo: “xong <từ khóa>”.`);
          return;
        }
        // Bộ xác định không bóc được → nhờ AI, rồi HỎI LẠI xác nhận (chưa lưu).
        const aiRes = AI_KEY ? await aiParseSohan(rawText, now) : null;
        if (aiRes) {
          setSohanPending(key, { kind: 'confirm_add', title: aiRes.tieu_de, han_luc: aiRes.han_luc, tuKhoa: cmd.tuKhoa || '' });
          await send(chatId, `Em chưa chắc về thời hạn trong câu này — em hiểu như sau, anh/chị xác nhận giúp em:\n📌 ${aiRes.tieu_de}\n⏰ Hạn: ${fmtSohanDue(aiRes.han_luc)}\nTrả lời “đồng ý” để lưu vào Sổ hạn, “hủy” để bỏ qua (em chờ tối đa 5 phút).`);
          return;
        }
        await send(chatId, 'Em chưa bóc được thời hạn trong câu này. Anh/chị ghi theo mẫu: “bot, hạn: <tên việc> — <thời hạn>”, ví dụ “bot, hạn: Nộp báo cáo — 24/11 17:00”, “bot, hạn: Họp giao ban — thứ 6” hoặc “bot, hạn: Gửi công văn — mai”.');
        return;
      }
      case 'sohan_done': {
        const data = await sohanGetOpen();
        const items = Array.isArray(data && data.items) ? data.items : [];
        const ms = matchSohanItems(items, cmd.keyword);
        if (!ms.length) { await send(chatId, `Không tìm thấy hạn đang mở nào khớp với “${cmd.keyword}” trong Sổ hạn. Gọi “bot, sổ hạn” để xem lại danh sách.`); return; }
        if (ms.length > 1) {
          setSohanPending(key, { kind: 'choose_done', items: ms.map((i) => ({ id: i.id, tieu_de: i.tieu_de, han_luc: i.han_luc })) });
          await send(chatId, `Có ${ms.length} hạn khớp với “${cmd.keyword}” — anh/chị muốn đóng hạn nào? Trả lời số thứ tự (chờ tối đa 5 phút, “hủy” để thôi):\n${sohanNumberedList(ms, +now)}`);
          return;
        }
        await sohanDone(ms[0].id);
        sohanCache = { at: 0, items: null };
        await send(chatId, `🎉 Đã đóng việc trong Sổ hạn: ${ms[0].tieu_de} ${sohanDueSuffix(ms[0])}. Cảm ơn anh/chị!`);
        return;
      }
      case 'sohan_move_bad': {
        await send(chatId, `Em chưa bóc được ngày/giờ mới trong câu dời hạn cho “${cmd.keyword}”. Anh/chị nói rõ ngày/giờ mới giúp em, ví dụ: “dời hạn ${cmd.keyword} sang 28/11 17:00”.`);
        return;
      }
      case 'sohan_move': {
        const data = await sohanGetOpen();
        const items = Array.isArray(data && data.items) ? data.items : [];
        const ms = matchSohanItems(items, cmd.keyword);
        if (!ms.length) { await send(chatId, `Không tìm thấy hạn đang mở nào khớp với “${cmd.keyword}” trong Sổ hạn. Gọi “bot, sổ hạn” để xem lại danh sách.`); return; }
        if (ms.length > 1) {
          setSohanPending(key, { kind: 'choose_move', items: ms.map((i) => ({ id: i.id, tieu_de: i.tieu_de, han_luc: i.han_luc })), newEpoch: cmd.dueEpoch });
          await send(chatId, `Có ${ms.length} hạn khớp với “${cmd.keyword}” — anh/chị muốn dời hạn nào sang ${fmtSohanDue(cmd.dueEpoch)}? Trả lời số thứ tự (chờ tối đa 5 phút, “hủy” để thôi):\n${sohanNumberedList(ms, +now)}`);
          return;
        }
        const item = await sohanMove(ms[0].id, cmd.dueEpoch);
        sohanCache = { at: 0, items: null };
        await send(chatId, `✅ Đã dời hạn “${ms[0].tieu_de}”: ${ms[0].han_luc !== null && ms[0].han_luc !== undefined ? fmtSohanDue(ms[0].han_luc) : 'không có hạn'} → ${fmtSohanDue((item && item.han_luc) || cmd.dueEpoch)}.`);
        return;
      }
      default: return;
    }
  } catch (e) { await sohanApiFail(chatId, e); }
}
// Gửi 1 tin gộp tới mọi chat bot đã biết (đúng tập đích mà bản tin sáng 07:45 vẫn gửi:
// morningBriefingTick cũng vòng qua Object.keys(store.chats)). Trả true nếu có ít nhất
// một nơi nhận được — chỉ khi đó mới ghi khóa mốc phía máy chủ.
async function sohanBroadcast(text) {
  const targets = Object.keys(store.chats || {});
  if (!targets.length) { console.log('[Sổ hạn] Chưa biết chat nào để gửi nhắc — bỏ qua lượt này.'); return false; }
  let ok = false;
  for (const chatId of targets) {
    try { await send(chatId, text); ok = true; } catch (e) { console.error('[Sổ hạn] Gửi nhắc lỗi:', e.message); }
  }
  return ok;
}
async function sohanMarkAll(picks) {
  for (const pk of picks) {
    // Ghi vao dem cuc bo NGAY: dem chi lam moi toi da 5 phut/lan, khong ghi
    // thi nhip nhac moi phut lai chon trung moc SOON va gui lap lai lien tuc
    // (loi bao 3 lan trong thoi gian ngan, 11/12/2026).
    if (!Array.isArray(pk.item.cac_moc_da_nhac)) pk.item.cac_moc_da_nhac = [];
    if (!pk.item.cac_moc_da_nhac.includes(pk.key)) pk.item.cac_moc_da_nhac.push(pk.key);
    try { await sohanReminded(pk.item.id, pk.key); } catch (e) { console.error('[Sổ hạn] Ghi mốc nhắc lỗi:', e.message); }
  }
}
// Động cơ nhắc Sổ hạn — gọi từ reminderTick (mỗi phút; dữ liệu hạn mở làm mới tối đa
// 5 phút/lần nên nhịp kiểm tra thực tế dày hơn yêu cầu 30 phút rất nhiều).
// HỢP NHẤT VỚI BẢN TIN SÁNG: sáng ngày LÀM VIỆC, lượt nhắc sáng do chính morningBriefingTick
// đảm nhiệm (bản tin kèm mục Sổ hạn + ghi mốc sau khi gửi xong, đánh dấu store.sohanMorningDate)
// nên ở đây lượt sáng ngày làm việc chỉ chạy từ 07:46–08:30 như một đường DỰ PHÒNG khi bản
// tin bị lỡ (bot khởi động muộn), và bị chặn hẳn nếu bản tin đã ghi mốc hôm nay. Ngày không
// làm việc (không có bản tin) thì lượt sáng chạy thẳng 07:30–08:30 tại đây. Như vậy không
// bao giờ có hai tin sáng trùng nội dung.
let sohanTickRunning = false;
async function sohanReminderTick(now) {
  if (sohanTickRunning) return; // nhip truoc chua xong thi bo qua, tranh gui trung
  sohanTickRunning = true;
  try { await sohanReminderTickInner(now); }
  finally { sohanTickRunning = false; }
}
async function sohanReminderTickInner(now) {
  const nowMs = +now;
  let items = sohanCache.items;
  if (!items || Date.now() - sohanCache.at > 5 * 60 * 1000) {
    items = await refreshSohanCache();
    if (!items) return; // nền tảng chưa cấu hình/không tới được → bỏ qua lặng lẽ (đã ghi log)
  }
  if (!items.length) return;
  const p = vnParts(nowMs);
  const officeDay = CONFIG.officeDays.includes(now.getDay());
  const inMorningWindow = officeDay
    ? ((p.h === 7 && p.mi >= 46) || (p.h === 8 && p.mi <= 30))
    : ((p.h === 7 && p.mi >= 30) || (p.h === 8 && p.mi <= 30));
  let morningPicks = [];
  if (inMorningWindow && store.sohanMorningDate !== vnDateStr(nowMs)) {
    morningPicks = chooseSohanReminders(items, nowMs, true).filter((x) => x.kind !== 'SOON');
  }
  const morningIds = new Set(morningPicks.map((x) => String(x.item.id)));
  const soonPicks = chooseSohanReminders(items, nowMs, false).filter((x) => x.kind === 'SOON' && !morningIds.has(String(x.item.id)));
  if (morningPicks.length) {
    const KIND_ORDER = ['OD', 'DUE', 'T1', 'T3'];
    const KIND_LABEL = { OD: '⛔ Đã quá hạn', DUE: '⏰ Hết hạn hôm nay', T1: '📌 Còn 1 ngày nữa', T3: '📌 Còn 3 ngày nữa' };
    const parts = ['⏰ NHẮC SỔ HẠN CÔNG VIỆC'];
    for (const kind of KIND_ORDER) {
      const g = morningPicks.filter((x) => x.kind === kind);
      if (g.length) parts.push(`${KIND_LABEL[kind]}:\n${g.map((x) => sohanLine(x.item, nowMs)).join('\n')}`);
    }
    parts.push('Xong việc nào thì báo: “xong <từ khóa>”. Dời hạn: “dời hạn <từ khóa> sang <ngày mới>”.');
    if (await sohanBroadcast(parts.join('\n\n'))) {
      await sohanMarkAll(morningPicks);
      store.sohanMorningDate = vnDateStr(nowMs); saveStore();
    }
  }
  if (soonPicks.length) {
    const text = `⏰ SẮP ĐẾN HẠN — các hạn sau chỉ còn chưa đầy 3 giờ:\n${soonPicks.map((x) => sohanLine(x.item, nowMs)).join('\n')}\nXong việc nào thì báo: “xong <từ khóa>”.`;
    if (await sohanBroadcast(text)) await sohanMarkAll(soonPicks);
  }
}

// ============================== BẢN TIN SÁNG (v3.3) ==============================
// Mỗi sáng ngày làm việc lúc 07:45 bot tự gửi vào từng chat có việc mở: việc quá hạn +
// việc đến hạn hôm nay + việc đến hạn ngày mai. Không có việc nào trong 3 nhóm thì im lặng.
// Gọi "bot, việc hôm nay" để xem ngay bất cứ lúc nào (không cần chờ 07:45).
function briefingText(chatId, now) {
  const list = openTasks(chatId).sort((a, b) => new Date(a.due) - new Date(b.due));
  const sohanSec = sohanBriefingSection(now); // v3.12: mục Sổ hạn (chỉ xem; null khi chưa nạp được dữ liệu hạn)
  if (!list.length && !sohanSec) return null;
  const tomorrow = atTime(addDays(now, 1), [0, 0]);
  const dayAfter = atTime(addDays(now, 2), [0, 0]);
  const overdue = list.filter((t) => +new Date(t.due) < +now);
  const today = list.filter((t) => +new Date(t.due) >= +now && +new Date(t.due) < +tomorrow);
  const next = list.filter((t) => +new Date(t.due) >= +tomorrow && +new Date(t.due) < +dayAfter);
  if (!overdue.length && !today.length && !next.length && !sohanSec) return null;
  const line = (t) => `• ${t.title} — ⏰ ${fmtDT(new Date(t.due))}${t.assignee ? ` — 👤 ${t.assignee}` : ''}${t.recur ? ' 🔁' : ''}`;
  const dayLabel = fmtDT(now).split(' ').slice(0, 3).join(' ');
  const parts = [`☀️ BẢN TIN VIỆC SÁNG — ${dayLabel}`];
  if (overdue.length) parts.push(`⛔ Quá hạn (${overdue.length}):\n${overdue.map(line).join('\n')}`);
  if (today.length) parts.push(`📌 Đến hạn hôm nay (${today.length}):\n${today.map(line).join('\n')}`);
  if (next.length) parts.push(`🔜 Đến hạn ngày mai (${next.length}):\n${next.map(line).join('\n')}`);
  if (sohanSec) parts.push(sohanSec);
  parts.push('Xong việc nào thì báo: “bot, xong …” theo số trong danh sách việc (“bot, việc”).');
  return parts.join('\n\n');
}

// Gọi từ reminderTick (chạy mỗi phút): chỉ bắn đúng phút 07:45 ngày làm việc, mỗi ngày 1 lần.
// Ghi briefingLast TRƯỚC khi gửi để bot khởi động lại trong cùng phút không gửi trùng;
// nếu gửi lỗi thì ngày đó bỏ qua (sáng hôm sau gửi lại bình thường).
async function morningBriefingTick(now) {
  if (!CONFIG.officeDays.includes(now.getDay())) return;
  const [h, m] = CONFIG.briefingTime;
  if (now.getHours() !== h || now.getMinutes() !== m) return;
  const today = now.toDateString();
  if (store.briefingLast === today) return;
  store.briefingLast = today; saveStore();
  // v3.12: bản tin sáng ngày làm việc CHÍNH LÀ lượt nhắc sáng của Sổ hạn — nạp hạn mở mới
  // nhất để mục Sổ hạn trong bản tin là dữ liệu tươi, gửi xong mới ghi khóa mốc sáng
  // (T3/T1/DUE/OD) phía máy chủ và đánh dấu store.sohanMorningDate để sohanReminderTick
  // không gửi thêm một tin sáng trùng nữa.
  const sohanItems = await refreshSohanCache();
  const morningMarks = sohanItems ? chooseSohanReminders(sohanItems, +now, true).filter((x) => x.kind !== 'SOON') : [];
  let sentAny = false;
  for (const chatId of Object.keys(store.chats)) {
    const text = briefingText(chatId, now);
    if (text) {
      try { await send(chatId, text); sentAny = true; } catch (e) { console.error('send briefing:', e.message); }
    }
  }
  if (sohanItems) {
    if (sentAny && morningMarks.length) await sohanMarkAll(morningMarks);
    if (sentAny || morningMarks.length === 0) { store.sohanMorningDate = vnDateStr(+now); saveStore(); }
  }
}

// ============================== VIỆC LẶP ĐỊNH KỲ (v3.5) ==============================
// Nhận diện chu kỳ từ câu chữ đã gấp dấu: "hằng tuần / mỗi tuần", "hằng tháng / mỗi tháng", "hằng ngày / mỗi ngày".
function detectRecur(folded) {
  const f = String(folded || '');
  if (/(hang|moi)\s+tuan/.test(f)) return { type: 'weekly', label: 'hằng tuần' };
  if (/(hang|moi)\s+thang/.test(f)) return { type: 'monthly', label: 'hằng tháng' };
  if (/(hang|moi)\s+ngay/.test(f)) return { type: 'daily', label: 'hằng ngày' };
  return null;
}
const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
// Hạn kỳ sau: giữ nguyên giờ; tháng thì giữ ngày (tháng ngắn hơn thì lùi về ngày cuối tháng đó).
function advanceDue(due, recur) {
  const d = new Date(due);
  if (!recur) return d;
  if (recur.type === 'weekly') d.setDate(d.getDate() + 7);
  else if (recur.type === 'daily') d.setDate(d.getDate() + 1);
  else if (recur.type === 'monthly') {
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + 1);
    d.setDate(Math.min(day, daysInMonth(d.getFullYear(), d.getMonth())));
  }
  return d;
}
// Sinh việc kỳ sau cho 1 việc lặp (gọi khi việc được báo xong, hoặc khi đã qua hạn mà chưa sinh).
// Cờ spawnedNext trên việc cũ chống sinh trùng; việc mới tự lên lịch nhắc như việc thường.
function spawnNext(chatId, task, now) {
  if (!task.recur || task.spawnedNext) return null;
  task.spawnedNext = true;
  const next = addTask(chatId, task.createdBy, {
    title: task.title, assignee: task.assignee, due: advanceDue(new Date(task.due), task.recur),
    assigneeId: task.assigneeId, recur: task.recur,
  });
  console.log(`[Việc lặp] Đã sinh kỳ sau cho "${task.title}" → hạn ${fmtDT(new Date(next.due))}`);
  return next;
}

function addTask(chatId, fromName, { title, assignee, due, assigneeId, recur }) {
  const now = new Date();
  const task = {
    seq: ++seq, title, assignee: assignee || fromName, assigneeId: assigneeId || null, due: due.toISOString(),
    createdBy: fromName, createdAt: now.toISOString(), done: false,
    reminders: planReminders(due, now).map((d) => ({ at: d.toISOString(), sent: false })),
    overdueLast: null, recur: recur || null, spawnedNext: false,
  };
  (store.chats[chatId] = store.chats[chatId] || []).push(task);
  saveStore();
  return task;
}

// ===== Nhắc riêng (DM) cho người được giao việc =====
// Chuẩn hóa tên để khớp: bỏ dấu + bỏ xưng hô đầu tên ("anh Tùng" → "tung").
function normName(name) {
  return foldVN(name || '').replace(/^(anh|chi|em|ong|ba|co|chu|bac)\s+/, '').trim();
}
// Tìm người dùng đã đăng ký theo tên hiển thị. Chỉ trả về khi khớp CHẮC CHẮN (khớp đúng 1 người).
function findUserByName(users, name) {
  const q = normName(name);
  if (!q) return null;
  const entries = Object.entries(users || {});
  const exact = entries.filter(([, u]) => normName(u.name) === q);
  if (exact.length === 1) return { id: exact[0][0], ...exact[0][1] };
  const partial = entries.filter(([, u]) => { const n = normName(u.name); return n.length >= 2 && (n.includes(q) || q.includes(n)); });
  if (partial.length === 1) return { id: partial[0][0], ...partial[0][1] };
  return null;
}
// Phân giải người được giao: tự giao (assigneeId = chính người ghi) hay giao cho người khác (khớp theo tên).
function resolveAssignee(assigneeName, fromName, userId) {
  const isForOther = !!assigneeName && normName(assigneeName) !== normName(fromName);
  if (!isForOther) return { isForOther: false, assigneeId: userId || null, matched: null };
  const matched = findUserByName(store.users, assigneeName);
  return { isForOther: true, assigneeId: matched?.id || null, matched };
}
// Dòng ghi chú sau khi giao việc cho người khác: có nhắn riêng được không.
function assignNote(r) {
  if (!r.isForOther) return '';
  if (r.matched?.privateChatId) return '\nBot sẽ nhắn nhắc riêng cho người được giao khi tới hạn.';
  if (r.matched) return '\nBot đã nhận diện được người được giao và sẽ thử nhắn riêng khi tới hạn (muốn chắc chắn: nhờ anh/chị ấy gọi “@Bot /start” ngay trong nhóm 1 lần).';
  return '\n(Lưu ý: bot chưa nhận diện được người được giao trong hệ thống. Nhờ anh/chị ấy gọi “@Bot /start” ngay trong nhóm, hoặc nhắn /start ở chat riêng với bot — chỉ 1 lần duy nhất.)';
}
// Ghi 1 việc đã đủ hạn: lưu + nhắn riêng cho người được giao (nếu nhận diện được) + xác nhận trong chat.
// Dùng chung cho lệnh cứng, luồng chờ-hạn và lớp AI.
async function createTaskWithNotes(chatId, fromName, userId, { title, assignee, due, recur }) {
  const r = resolveAssignee(assignee, fromName, userId);
  const task = addTask(chatId, fromName, { title, assignee, due, assigneeId: r.assigneeId, recur });
  if (r.isForOther && r.matched) {
    const target = r.matched.privateChatId || r.matched.id;
    try {
      await send(target, `📋 Bạn được giao việc: ${task.title}\n⏰ Hạn: ${fmtDT(new Date(task.due))}\n👤 Người giao: ${fromName}\nTới hạn bot sẽ nhắc bạn tại đây và trong nhóm.`);
      if (!r.matched.privateChatId && store.users[r.matched.id]) { store.users[r.matched.id].privateChatId = target; saveStore(); }
    } catch (e) { console.error('DM giao việc:', e.message); }
  }
  await send(chatId, `✅ Đã ghi việc: ${task.title}\n⏰ Hạn: ${fmtDT(new Date(task.due))}\n👤 ${task.assignee}${task.recur ? `\n🔁 Việc lặp ${task.recur.label} — kỳ sau sẽ tự sinh khi kỳ này báo xong hoặc qua hạn.` : ''}\nBot sẽ nhắc trước hạn trong giờ hành chính.${assignNote(r)}`);
  return task;
}

// Gửi thêm 1 bản nhắc vào chat RIÊNG của người được giao.
// Đã biết địa chỉ chat riêng thì dùng; chưa biết thì thử gửi thẳng tới mã người dùng
// (ở Zalo, địa chỉ chat riêng trùng mã người dùng) — gửi được thì ghi nhớ luôn cho lần sau.
async function dmCopy(chatId, task, text) {
  if (!task.assigneeId) return;
  const u = store.users?.[task.assigneeId];
  if (!u) return;
  const target = u.privateChatId || task.assigneeId;
  if (target === chatId) return; // việc vốn nằm ở đúng chat riêng đó rồi
  try {
    await send(target, text + '\n— Đây là bản nhắc riêng cho bạn; việc này cũng được nhắc trong nhóm.');
    if (!u.privateChatId) { u.privateChatId = target; saveStore(); console.log(`[nhắc riêng] Tự mở được chat riêng với ${u.name} — đã ghi nhớ.`); }
  } catch (e) { console.error('dmCopy:', e.message); }
}

// ============================== LỚP AI (Gemini) ==============================
// Khóa lấy từ biến môi trường GEMINI_API_KEY hoặc file ai-key.txt cạnh bot.js (Chay_Bot.bat hỏi ở lần chạy đầu).
// AI chỉ làm nhiệm vụ HIỂU câu nói tự nhiên và trích xuất ý định dạng JSON; việc tính hạn, ghi việc,
// nhắc hạn vẫn do mã cứng đảm nhiệm (parseDeadline/addTask/reminderTick) — AI sai thì bot quay về lệnh cứng.
let AI_KEY = (process.env.GEMINI_API_KEY || '').trim();
if (!AI_KEY) { try { AI_KEY = fs.readFileSync(path.join(__dirname, 'ai-key.txt'), 'utf8').split(/\r?\n/)[0].trim(); } catch { AI_KEY = ''; } }

function parseAiJson(raw) {
  if (!raw) return null;
  const m = String(raw).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const o = JSON.parse(m[0]);
    const actions = ['add_task', 'quick_remind', 'list', 'briefing', 'done', 'delete', 'change_due', 'answer', 'clarify', 'chat', 'secretary'];
    if (!o || typeof o !== 'object' || !actions.includes(o.action)) return null;
    return o;
  } catch { return null; }
}

async function aiUnderstand(text, now, fromName, chatId) {
  const tasks = openTasks(chatId).sort((a, b) => new Date(a.due) - new Date(b.due));
  const taskLines = tasks.length
    ? tasks.map((t, i) => `${i + 1}. ${t.title} — hạn ${fmtDT(new Date(t.due))} — người làm: ${t.assignee}`).join('\n')
    : '(chưa có việc nào đang mở)';
  const userNames = Object.values(store.users || {}).map((u) => u.name).filter(Boolean).join(', ') || '(chưa rõ)';
  const prompt = `Bạn là lớp hiểu ngôn ngữ cho một bot Zalo ghi việc và nhắc hạn trong nhóm công tác ở Việt Nam. Nhiệm vụ: đọc tin nhắn của người dùng và trả về DUY NHẤT một JSON đúng mẫu dưới đây, không giải thích thêm.

Bối cảnh:
- Bây giờ là: ${fmtDT(now)}.
- Người nhắn: ${fromName}.
- Danh sách việc đang mở (đánh số theo thứ tự này):
${taskLines}
- Thành viên bot đã biết: ${userNames}.

Mẫu JSON: {"action": "...", "title": string|null, "assignee": string|null, "due_text": string|null, "task_ref": number|null, "reply": string|null, "search": boolean, "query": string|null}

Quy tắc chọn action:
- "add_task": người dùng muốn ghi một việc công tác có hạn chót. title = nội dung việc (ngắn gọn, bỏ phần hạn và phần giao việc). assignee = tên người được giao như viết trong câu (vd "anh Tùng"); nếu việc của chính người nhắn thì null. due_text = trích NGUYÊN VĂN đoạn chữ diễn tả thời hạn trong câu (vd "mai 9h", "thứ 6 17h", "25/11", "cuối tháng"); không thấy thời hạn thì null. TUYỆT ĐỐI không tự bịa thời hạn.
- "quick_remind": nhắc hẹn cá nhân kiểu "nhắc tao/tôi/mình ... nữa" hoặc hẹn đúng một giờ cụ thể để nhắc (vd "nhắc tao 2 phút nữa đi ngủ", "15h nhắc mình gọi điện"). due_text trích nguyên văn như trên.
- "list": muốn xem danh sách việc.
- "briefing": muốn xem bản tin việc sáng / việc hôm nay (vd "việc hôm nay", "bản tin sáng").
- "done" / "delete": báo xong hoặc xóa một việc — task_ref là số thứ tự của việc đó trong danh sách trên (suy ra từ nội dung câu nếu họ không nói số).
- "change_due": đổi hạn một việc — task_ref + due_text mới.
- "answer": hỏi về tình hình/danh sách việc (vd "tuần này còn việc gì?", "việc nào quá hạn?") — trả lời ngắn gọn, đúng dữ kiện đã cho, viết vào reply.
- "clarify": không đủ thông tin cốt yếu để làm (không rõ việc gì) — reply là một câu hỏi lại lịch sự, ngắn.
- "chat": chào hỏi, xã giao đơn thuần — reply thân thiện, rất ngắn.
- "secretary": MỌI yêu cầu còn lại có nội dung — hỏi kiến thức, tra cứu thông tin bên ngoài (số điện thoại, địa chỉ, quy định, tin tức, thời tiết...), soạn thảo văn bản, dịch, tóm tắt, giải thích, tư vấn. Khi phân vân giữa "answer" và "secretary": chỉ dùng "answer" khi câu trả lời nằm trọn trong danh sách việc đã cho ở trên; ngoài ra cứ dùng "secretary".
- Trường "search"/"query" (quyết định tra cứu web, chỉ có ý nghĩa với action "secretary"; các action khác để search=false, query=null): để search=true khi câu trả lời CẦN dữ kiện tươi bên ngoài — giá cả/tỷ giá/thời tiết/tin tức/sự kiện mới, số điện thoại, địa chỉ, tên người, số liệu cụ thể, thông tin có thể đã thay đổi theo thời gian; khi đó query là cụm từ tìm kiếm ngắn gọn, rõ nghĩa, giữ nguyên tên riêng (tiếng Việt có dấu càng tốt). Để search=false khi chỉ cần kiến thức phổ thông bền vững, soạn thảo, dịch thuật, giải thích khái niệm hoặc tư vấn cách làm.

Ví dụ:
- "mai 9h nhắc tao qua tỉnh ủy họp giao ban" → {"action":"quick_remind","title":"Qua tỉnh ủy họp giao ban","assignee":null,"due_text":"mai 9h","task_ref":null,"reply":null}
- "ghi việc chuẩn bị tài liệu hội nghị giao cho anh Tùng, hạn thứ 5 tuần này" → {"action":"add_task","title":"Chuẩn bị tài liệu hội nghị","assignee":"anh Tùng","due_text":"thứ 5 tuần này","task_ref":null,"reply":null}
- "việc nộp báo cáo xong rồi" (nếu đó là việc số 2 trong danh sách) → {"action":"done","title":null,"assignee":null,"due_text":null,"task_ref":2,"reply":null}

Tin nhắn của người dùng: "${text.replace(/"/g, '“')}"`;
  // Phân loại là việc nhẹ: giới hạn chờ 12 giây/model cho đáp nhanh (v3.8; ép tắt suy luận đã gỡ ở v3.11 — xem callGemini).
  const raw = await callGemini(prompt, true, { timeoutMs: CONFIG.aiClassifyTimeoutMs });
  const parsed = parseAiJson(raw);
  if (raw && !parsed) console.error('[AI] Không đọc được phản hồi:', String(raw).slice(0, 300));
  return parsed;
}
let aiModelWorking = null;

// Gọi Gemini dùng chung cho mọi nhu cầu AI (hiểu lệnh kiêm quyết định tra cứu, thư ký soạn trả lời):
// thử lần lượt các model trong CONFIG.aiModels, model nào chạy được thì ghi nhớ dùng tiếp;
// mọi lỗi (404 model nghỉ hưu, 429 hết hạn mức của model đó, treo quá giờ, lỗi mạng) đều nhảy sang model kế tiếp.
// jsonMode=true ép trả JSON (nhiệt độ thấp); false trả văn bản tự do.
// opts: { timeoutMs } — giới hạn chờ riêng cho cuộc gọi nhẹ (phân loại dùng 12 giây thay vì 30).
// (v3.11 GỠ cơ chế ép thinkingBudget của v3.8: trên máy thật, gemini-3.5-flash-lite trả 400
// INVALID_ARGUMENT cho thinkingBudget=0 với thông điệp lỗi chung chung KHÔNG nhắc chữ
// "thinking", nên cơ chế "thử lại không ép" không bao giờ kích hoạt và mọi câu AI đều vấp
// một cuộc gọi chết trước khi sang model dự phòng. Giữ mặc định thinking theo từng model
// như trước v3.8 — bản Lite vốn không tự suy luận.)
async function callGemini(promptText, jsonMode = true, opts = {}) {
  const timeoutMs = opts.timeoutMs || CONFIG.aiTimeoutMs;
  const order = aiModelWorking ? [...CONFIG.aiModels.filter((m) => m.id === aiModelWorking), ...CONFIG.aiModels.filter((m) => m.id !== aiModelWorking)] : CONFIG.aiModels;
  for (const spec of order) {
    const model = spec.id;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': AI_KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptText }] }],
          generationConfig: {
            ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
            temperature: jsonMode ? 0.2 : 0.4,
            ...(spec.thinkingBudget ? { thinkingConfig: { thinkingBudget: spec.thinkingBudget } } : {}),
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        const why = res.status === 404 ? 'không còn hoạt động (404)' : `trả lỗi ${res.status}: ${JSON.stringify(data).slice(0, 200)}`;
        console.error(`[AI] Model ${model} ${why} — thử model khác.`);
        continue;
      }
      if (!aiModelWorking) { aiModelWorking = model; console.log(`[AI] Đang dùng model: ${model}`); }
      return data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    } catch (e) {
      const why = e && e.name === 'AbortError' ? `quá ${Math.round(timeoutMs / 1000)} giây không trả lời` : (e && e.message) || String(e);
      console.error(`[AI] Model ${model} lỗi: ${why} — thử model khác.`);
      continue;
    } finally { clearTimeout(timer); }
  }
  console.error('[AI] Tất cả model đều không dùng được — bot tạm quay về lệnh cứng.');
  return null;
}

// Thực thi ý định do AI trích xuất. Trả về true nếu đã xử lý xong; false để nơi gọi quay về lệnh cứng.
async function handleViaAI(text, chatId, fromName, userId, pKey, now) {
  let ai;
  try { ai = await aiUnderstand(text, now, fromName, chatId); }
  catch (e) { console.error('[AI] Lỗi gọi Gemini:', e.message); return false; }
  if (!ai) return false;
  console.log(`[AI] action=${ai.action} title=${ai.title || ''} due_text=${ai.due_text || ''} ref=${ai.task_ref || ''}`);
  const due = ai.due_text ? (parseDeadline(foldVN(String(ai.due_text)), now)?.due || null) : null;
  switch (ai.action) {
    case 'add_task': {
      if (!ai.title) return false;
      if (!due) {
        // v3.6.1: giữ cờ lặp vào pending như đường lệnh cứng — không thì khi người dùng
        // bổ sung hạn sau, việc lặp vô tình thành việc một lần.
        store.pending[pKey] = { title: ai.title, assignee: ai.assignee || fromName, recur: detectRecur(foldVN(text)) || null };
        saveStore();
        await send(chatId, ai.reply || `Đã nhận việc “${ai.title}” nhưng chưa rõ hạn. Hạn lúc nào anh/chị? (ví dụ: “mai 9h”, “thứ 6 17h”, “25/11”)`);
        return true;
      }
      await createTaskWithNotes(chatId, fromName, userId, { title: ai.title, assignee: ai.assignee || fromName, due, recur: detectRecur(foldVN(text)) });
      return true;
    }
    case 'quick_remind': {
      if (!due) return false;
      const task = {
        seq: ++seq, title: ai.title || 'Việc được nhắc', assignee: fromName, assigneeId: userId || null,
        due: due.toISOString(), createdBy: fromName, createdAt: now.toISOString(), done: false, exact: true,
        reminders: [{ at: due.toISOString(), sent: false }], overdueLast: null,
      };
      (store.chats[chatId] = store.chats[chatId] || []).push(task);
      saveStore();
      await send(chatId, `⏰ Ok! Đúng ${fmtDT(due)} mình sẽ nhắc: ${task.title}`);
      return true;
    }
    case 'list': await send(chatId, listText(chatId)); return true;
    case 'briefing': { const t = briefingText(chatId, now); await send(chatId, t || 'Hôm nay không có việc nào đến hạn, cũng không có việc quá hạn.'); return true; }
    case 'done': case 'delete': {
      const list = openTasks(chatId).sort((a, b) => new Date(a.due) - new Date(b.due));
      const task = ai.task_ref ? list[ai.task_ref - 1] : null;
      if (!task) return false;
      if (ai.action === 'done') { task.done = true; task.doneAt = new Date().toISOString(); const nt = spawnNext(chatId, task, new Date()); saveStore(); await send(chatId, `🎉 Đã xong: ${task.title}. Cảm ơn anh/chị!${nt ? `\n🔁 Đã sinh kỳ sau (${task.recur.label}): hạn ${fmtDT(new Date(nt.due))}.` : ''}`); }
      else { store.chats[chatId] = store.chats[chatId].filter((t) => t.seq !== task.seq); saveStore(); await send(chatId, `🗑 Đã xóa việc: ${task.title}.`); }
      return true;
    }
    case 'change_due': {
      const list = openTasks(chatId).sort((a, b) => new Date(a.due) - new Date(b.due));
      const task = ai.task_ref ? list[ai.task_ref - 1] : null;
      if (!task || !due) return false;
      task.due = due.toISOString();
      task.reminders = planReminders(due, now).map((d) => ({ at: d.toISOString(), sent: false }));
      task.overdueLast = null;
      saveStore();
      await send(chatId, `✅ Đã đổi hạn việc “${task.title}” → ${fmtDT(due)}.`);
      return true;
    }
    case 'secretary': return await handleSecretary(text, chatId, fromName, ai);
    case 'answer': case 'clarify': case 'chat': {
      if (ai.reply) { await send(chatId, String(ai.reply).slice(0, 1900)); return true; }
      return false;
    }
    default: return false;
  }
}

// ============================== TRA CỨU WEB (miễn phí, không cần khóa) ==============================
function decodeEntities(s) {
  return String(s).replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
}
function stripHtml(html) {
  return decodeEntities(String(html).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}
async function fetchText(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CONFIG.searchTimeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36', 'Accept-Language': 'vi,en;q=0.8' },
    });
    if (!res.ok) return null;
    return await res.text();
  } catch { return null; } finally { clearTimeout(timer); }
}
function parseBingResults(html) {
  const out = [];
  for (const chunk of String(html).split('b_algo').slice(1)) {
    const m = chunk.match(/<h2[^>]*><a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a><\/h2>/);
    if (!m) continue;
    const p = chunk.match(/<p[^>]*>([\s\S]*?)<\/p>/);
    out.push({ title: stripHtml(m[2]), url: decodeEntities(m[1]), snippet: p ? stripHtml(p[1]) : '' });
    if (out.length >= 5) break;
  }
  return out.filter((r) => r.title && r.url.startsWith('http'));
}
function parseDdgResults(html) {
  const links = [...String(html).matchAll(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
  const snips = [...String(html).matchAll(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g)];
  const out = [];
  links.forEach((m, i) => {
    let url = decodeEntities(m[1]);
    const uddg = url.match(/[?&]uddg=([^&]+)/);
    if (uddg) { try { url = decodeURIComponent(uddg[1]); } catch { /* giữ nguyên nếu giải mã lỗi */ } }
    out.push({ title: stripHtml(m[2]), url, snippet: snips[i] ? stripHtml(snips[i][1]) : '' });
  });
  return out.filter((r) => r.title && r.url.startsWith('http')).slice(0, 5);
}
async function wikiSearch(query) {
  const raw = await fetchText(`https://vi.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=5`);
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    return (data?.query?.search || []).map((it) => ({ title: it.title, url: `https://vi.wikipedia.org/wiki/${encodeURIComponent(it.title.replace(/ /g, '_'))}`, snippet: stripHtml(it.snippet || '') }));
  } catch { return []; }
}
// Vì sao bot không tìm thẳng bằng Google: google.com/search CHẶN chương trình — chỉ trả trang
// "hãy bật JavaScript" + CAPTCHA (đã kiểm chứng thực tế 2026-11-16; các cổng trung gian như Ecosia,
// Brave, Startpage, Mojeek, Yandex, Cốc Cốc cũng đều chặn/vỏ rỗng với truy vấn tự động).
// Đường Google thật duy nhất là tính năng tra cứu tích sẵn trong Gemini (cần bật thanh toán) — để dành khi cần.
// Hiện tại bot GỘP kết quả Bing + DuckDuckGo (bỏ trùng) cho phủ rộng, cộng thêm Google Tin tức cho câu hỏi tin tức.
function parseGoogleNews(xml) {
  const out = [];
  for (const item of String(xml).split('<item>').slice(1)) {
    const t = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
    const l = item.match(/<link>(https?:[^<]+)<\/link>/);
    if (!t || !l) continue;
    const d = item.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/);
    const p = item.match(/<pubDate>([^<]+)<\/pubDate>/);
    out.push({ title: decodeEntities(t[1].trim()), url: l[1].trim(), snippet: (d ? stripHtml(d[1]) : '') + (p ? ` (${p[1].trim()})` : '') });
    if (out.length >= 5) break;
  }
  return out.filter((r) => r.title && r.url.startsWith('http'));
}
async function googleNews(query) {
  const xml = await fetchText(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=vi&gl=VN&ceid=VN:vi`);
  return xml ? parseGoogleNews(xml) : [];
}
// Tìm web: gộp Bing + DuckDuckGo (bỏ trùng theo đường link); câu hỏi mùi tin tức thì gộp thêm Google Tin tức;
// cả hai nguồn chính đều trống mới lùi về Wikipedia tiếng Việt.
async function webSearch(query) {
  const q = encodeURIComponent(query);
  const [bingHtml, ddgHtml] = await Promise.all([
    fetchText(`https://www.bing.com/search?q=${q}&setlang=vi`),
    fetchText(`https://html.duckduckgo.com/html/?q=${q}`),
  ]);
  const merged = [];
  const seen = new Set();
  const push = (r) => { const k = r.url.replace(/\/+$/, ''); if (!seen.has(k)) { seen.add(k); merged.push(r); } };
  const bingR = bingHtml ? parseBingResults(bingHtml) : [];
  const ddgR = ddgHtml ? parseDdgResults(ddgHtml) : [];
  bingR.forEach(push);
  ddgR.forEach(push);
  const srcs = [];
  if (bingR.length) srcs.push('Bing');
  if (ddgR.length) srcs.push('DuckDuckGo');
  if (/(tin tuc|tin moi|hom nay|su kien|thoi su)/.test(foldVN(query))) {
    const news = await googleNews(query);
    news.forEach(push);
    if (news.length) srcs.push('Google Tin tức');
  }
  const out = merged.slice(0, 6);
  if (out.length) { console.log(`[Tra cứu] "${query}" → ${out.length} kết quả (${srcs.join(' + ') || 'web'})`); return out; }
  const wiki = await wikiSearch(query);
  if (wiki.length) { console.log(`[Tra cứu] "${query}" → ${wiki.length} kết quả (Wikipedia)`); return wiki; }
  console.log(`[Tra cứu] "${query}" → không lấy được kết quả`);
  return [];
}
async function fetchPageText(url) {
  const html = await fetchText(url);
  if (!html) return null;
  const t = stripHtml(html);
  return t ? t.slice(0, 5000) : null;
}
async function fetchJson(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || CONFIG.searchTimeoutMs);
  try { const res = await fetch(url, { signal: ctrl.signal }); if (!res.ok) return null; return await res.json().catch(() => null); }
  catch { return null; } finally { clearTimeout(timer); }
}

// ============================== TRA CỨU TRỰC TIẾP (v3.7) ==============================
// Ba nguồn dữ liệu máy đọc được, chính thức/miễn phí, không cần khóa — các lệnh này là
// LỆNH CỨNG nên không cần khóa AI vẫn chạy:
//  - Tỷ giá: XML của Vietcombank (nguồn tự ghi "chỉ 1 lần gọi mỗi 5 phút" → nhớ đệm 10 phút).
//  - Thời tiết: Open-Meteo (miễn phí, không khóa) — mặc định Lạng Sơn, gõ thêm tên nơi thì tra nơi đó.
//  - Tin tức: Google Tin tức (RSS) — đã kiểm chứng chạy được với truy vấn tự động.
function parseFxXml(xml) {
  const s = String(xml || '');
  const dtM = s.match(/<DateTime>([^<]+)<\/DateTime>/);
  let datetime = '';
  if (dtM) {
    // Gốc dạng Mỹ "11/23/2026 6:11:55 PM" → hiển thị "23/11/2026 18:11"
    const m = dtM[1].trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)$/i);
    if (m) { let hh = parseInt(m[4], 10) % 12; if (/pm/i.test(m[7])) hh += 12; datetime = `${m[2].padStart(2, '0')}/${m[1].padStart(2, '0')}/${m[3]} ${String(hh).padStart(2, '0')}:${m[5]}`; }
    else datetime = dtM[1].trim();
  }
  const rates = [];
  for (const row of s.split('<Exrate ').slice(1)) {
    const g = (k) => { const mm = row.match(new RegExp(k + '="([^"]*)"')); return mm ? mm[1].trim() : ''; };
    const code = g('CurrencyCode');
    if (!code) continue;
    rates.push({ code, name: g('CurrencyName'), buy: g('Buy'), transfer: g('Transfer'), sell: g('Sell') });
  }
  return rates.length ? { datetime, rates } : null;
}
const FX_ALIASES = [
  ['USD', /\b(usd|do la|dola|do my|my kim|do)\b/],
  ['EUR', /\b(eur|euro)\b/],
  ['CNY', /\b(cny|nhan dan te|yuan|te trung)\b/],
  ['JPY', /\b(jpy|yen)\b/],
  ['GBP', /\b(gbp|bang anh)\b/],
  ['AUD', /\b(aud|do uc)\b/],
  ['THB', /\b(thb|baht)\b/],
  ['KRW', /\b(krw|won)\b/],
  ['SGD', /\b(sgd|do sing)\b/],
];
function fxCodeOf(folded) { for (const [code, re] of FX_ALIASES) if (re.test(folded)) return code; return null; }
const FX_DEFAULT_CODES = ['USD', 'EUR', 'CNY', 'JPY', 'GBP', 'AUD'];
function fxText(fx, onlyCode) {
  if (!fx) return null;
  const rows = onlyCode ? fx.rates.filter((r) => r.code === onlyCode) : FX_DEFAULT_CODES.map((code) => fx.rates.find((r) => r.code === code)).filter(Boolean);
  if (!rows.length) return null;
  const lines = rows.map((r) => `• ${r.code}: mua ${r.buy} · chuyển khoản ${r.transfer} · bán ${r.sell}`);
  return `💱 Tỷ giá Vietcombank${fx.datetime ? ` (cập nhật ${fx.datetime})` : ''}:\n${lines.join('\n')}\nĐơn vị: đồng Việt Nam. Hỏi riêng một loại: “bot, tỷ giá USD”.`;
}
let fxCache = { at: 0, data: null };
async function getFxRates() {
  if (fxCache.data && Date.now() - fxCache.at < CONFIG.fxCacheMs) return fxCache.data;
  const xml = await fetchText('https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx');
  const data = xml ? parseFxXml(xml) : null;
  if (data) { fxCache = { at: Date.now(), data }; console.log(`[Tỷ giá] Đã nạp bảng Vietcombank (${data.rates.length} ngoại tệ, ${data.datetime})`); }
  return data;
}

function wmoText(code) {
  const c = Number(code);
  if (c === 0) return 'trời quang';
  if (c === 1) return 'gần như quang';
  if (c === 2) return 'có mây từng phần';
  if (c === 3) return 'nhiều mây';
  if (c === 45 || c === 48) return 'sương mù';
  if ([51, 53, 55].includes(c)) return 'mưa phùn';
  if ([56, 57].includes(c)) return 'mưa phùn đóng băng';
  if ([61, 63, 65].includes(c)) return 'mưa';
  if ([66, 67].includes(c)) return 'mưa đóng băng';
  if ([71, 73, 75, 77].includes(c)) return 'tuyết';
  if ([80, 81, 82].includes(c)) return 'mưa rào';
  if ([85, 86].includes(c)) return 'mưa tuyết';
  if (c === 95) return 'dông';
  if (c === 96 || c === 99) return 'dông kèm mưa đá';
  return 'không rõ';
}
function weatherText(j, placeName) {
  if (!j || !j.current || !j.daily || !j.daily.time) return null;
  const cur = j.current, d = j.daily;
  const lines = [`🌤 Thời tiết ${placeName} lúc này: ${Math.round(cur.temperature_2m)}°C, ${wmoText(cur.weather_code)}, gió ${Math.round(cur.wind_speed_10m)} km/h.`];
  if (d.time.length) {
    const rain = d.precipitation_probability_max && d.precipitation_probability_max[0] != null ? `, khả năng mưa ${d.precipitation_probability_max[0]}%` : '';
    lines.push(`Hôm nay: ${Math.round(d.temperature_2m_min[0])}–${Math.round(d.temperature_2m_max[0])}°C, ${wmoText(d.weather_code[0])}${rain}.`);
  }
  if (d.time.length > 1) lines.push(`Ngày mai: ${Math.round(d.temperature_2m_min[1])}–${Math.round(d.temperature_2m_max[1])}°C, ${wmoText(d.weather_code[1])}.`);
  lines.push('Nguồn: Open-Meteo.');
  return lines.join('\n');
}
const weatherCache = new Map();
async function geocodePlace(name) {
  const j = await fetchJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=vi`);
  const list = (j && j.results) || [];
  const vn = list.find((r) => r.country_code === 'VN') || list[0];
  return vn ? { name: vn.name, lat: vn.latitude, lon: vn.longitude } : null;
}
async function getWeather(placeName) {
  let place = CONFIG.defaultPlace;
  const key = placeName ? foldVN(placeName) : 'lang son';
  if (placeName && key !== 'lang son') {
    const g = await geocodePlace(placeName);
    if (g) place = g; else return null;
  }
  const c = weatherCache.get(key);
  if (c && Date.now() - c.at < CONFIG.weatherCacheMs) return c.text;
  const j = await fetchJson(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=Asia%2FBangkok&forecast_days=3`);
  const text = weatherText(j, place.name);
  if (text) { weatherCache.set(key, { at: Date.now(), text }); console.log(`[Thời tiết] Đã nạp cho ${place.name}`); }
  return text;
}

function parseNewsItems(xml, limit) {
  const out = [];
  for (const item of String(xml || '').split('<item>').slice(1)) {
    const t = item.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/);
    if (!t) continue;
    let title = decodeEntities(t[1].trim());
    const srcM = item.match(/<source[^>]*>([^<]+)<\/source>/);
    let source = srcM ? decodeEntities(srcM[1].trim()) : '';
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    else if (!source && title.includes(' - ')) { const parts = title.split(' - '); source = parts.pop(); title = parts.join(' - '); }
    const p = item.match(/<pubDate>([^<]+)<\/pubDate>/);
    const when = p ? new Date(p[1].trim()) : null;
    out.push({ title, source, when: when && !isNaN(when) ? when : null });
    if (out.length >= (limit || 5)) break;
  }
  return out.filter((r) => r.title);
}
function newsTimeText(when, now) {
  if (!when) return '';
  const dd = (n) => String(n).padStart(2, '0');
  return when.toDateString() === now.toDateString() ? `${dd(when.getHours())}:${dd(when.getMinutes())}` : `${dd(when.getDate())}/${dd(when.getMonth() + 1)}`;
}
function newsText(groups, now) {
  const parts = ['📰 Tin mới nhất:'];
  for (const g of groups) {
    if (!g.items.length) continue;
    parts.push(`\n— ${g.label}:`);
    g.items.forEach((it, i) => parts.push(`${i + 1}. ${it.title}${it.source ? ` (${it.source}${it.when ? ', ' + newsTimeText(it.when, now) : ''})` : ''}`));
  }
  return parts.length > 1 ? parts.join('\n') : null;
}
let newsCache = { at: 0, text: null };
async function getNewsText(now) {
  if (newsCache.text && Date.now() - newsCache.at < CONFIG.newsCacheMs) return newsCache.text;
  const rss = (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=vi&gl=VN&ceid=VN:vi`;
  const [mttqXml, lsXml, topXml] = await Promise.all([
    fetchText(rss('Mặt trận Tổ quốc Lạng Sơn')),
    fetchText(rss('Lạng Sơn')),
    fetchText('https://news.google.com/rss?hl=vi&gl=VN&ceid=VN:vi'),
  ]);
  const seen = new Set();
  const pick = (xml, n) => parseNewsItems(xml, 8).filter((it) => { const k = foldVN(it.title); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, n);
  const text = newsText([
    { label: 'Mặt trận & Lạng Sơn', items: [...pick(mttqXml, 3), ...pick(lsXml, 3)] },
    { label: 'Thời sự nổi bật', items: pick(topXml, 5) },
  ], now);
  if (text) { newsCache = { at: Date.now(), text }; console.log('[Tin tức] Đã nạp bản tin Google Tin tức'); }
  return text;
}

// Câu hỏi dạng tra cứu (số liệu/giá cả/tin tức/thời tiết): thư ký bị ÉP tìm web, không để
// AI tự quyết định bỏ qua rồi bịa lý do từ chối (đã gặp thật 2026-11-18 với câu tỷ giá).
const LOOKUP_RE = /(ty gia|ti gia|gia vang|gia xang|gia dau|gia ngoai te|thoi tiet|tin tuc|tin moi|thoi su|gia do|gia usd|gia eur|chung khoan|vn-?index)/;
function isLookupQuestion(folded) { return LOOKUP_RE.test(folded); }

// ============================== CHẾ ĐỘ THƯ KÝ ==============================
function pushHistory(chatId, role, text) {
  const h = (store.history[chatId] = store.history[chatId] || []);
  h.push({ r: role, t: String(text).slice(0, 800) });
  while (h.length > CONFIG.historyMax) h.shift();
  saveStore();
}
function historyText(chatId) {
  const h = store.history[chatId] || [];
  if (!h.length) return '(chưa có)';
  return h.map((m) => `${m.r === 'u' ? 'Người dùng' : 'Bot'}: ${m.t}`).join('\n');
}
// Thư ký toàn năng: hỏi đáp tự do + tra cứu ngoài + soạn thảo, có nhớ mạch hội thoại của từng chat.
// (v3.8: quyết định tra cứu web được gộp vào cuộc gọi hiểu ý aiUnderstand — intent.search/query —
// nên hàm secretaryDecideSearch riêng trước đây đã bỏ; mỗi câu thư ký bớt hẳn một vòng Gemini.)
async function handleSecretary(text, chatId, fromName, intent) {
  try {
    let ctx = '';
    const urlM = text.match(/https?:\/\/[^\s)]+/);
    if (urlM) {
      const page = await fetchPageText(urlM[0]);
      if (page) ctx = `\n\nNội dung trang web người dùng gửi kèm (${urlM[0]}):\n${page}`;
    }
    if (!ctx) {
      // Tra cứu trực tiếp (v3.7): hỏi tỷ giá/thời tiết thì nạp thẳng dữ liệu nguồn chính
      // thức làm ngữ cảnh — nhanh và đúng hơn tìm web, khỏi cần AI quyết định tìm hay không.
      const fSec = foldVN(text);
      if (/(ty gia|ti gia)/.test(fSec)) {
        const fx = await getFxRates();
        if (fx) ctx = `\n\nTỷ giá Vietcombank chính thức (cập nhật ${fx.datetime}, đơn vị đồng Việt Nam):\n` + fx.rates.map((r) => `${r.code}: mua tiền mặt ${r.buy}, mua chuyển khoản ${r.transfer}, bán ${r.sell}`).join('\n');
      } else if (/thoi tiet/.test(fSec)) {
        const w = await getWeather(null);
        if (w) ctx = '\n\nDữ liệu thời tiết vừa lấy từ Open-Meteo:\n' + w;
      }
    }
    if (!ctx) {
      // Quyết định tìm web lấy từ chính cuộc gọi hiểu ý (intent.search/query) — không gọi
      // thêm Gemini. Câu hỏi dạng tra cứu thì ÉP tìm web kể cả khi AI phân loại nói không
      // cần — tránh việc AI bỏ qua tra cứu rồi bịa một "nguyên tắc" để từ chối (2026-11-18).
      const force = isLookupQuestion(foldVN(text));
      if (force || (intent && intent.search)) {
        const results = await webSearch((intent && intent.query) || text);
        if (results.length) ctx = '\n\nKết quả tra cứu web vừa thực hiện:\n' + results.map((r, i) => `${i + 1}. ${r.title}\n${r.snippet}\nNguồn: ${r.url}`).join('\n');
        else ctx = '\n\n(Vừa thử tra cứu web nhưng không lấy được kết quả. Hãy nói rõ lần này chưa tra cứu được; chỉ trả lời phần kiến thức chắc chắn và khuyên người dùng kiểm chứng lại các dữ kiện cụ thể.)';
      }
    }
    const prompt = `Bạn là "Bot Mặt trận Lạng Sơn" — thư ký AI hỗ trợ một nhóm công tác của Mặt trận Tổ quốc Việt Nam tỉnh Lạng Sơn trên Zalo.
Hãy trả lời bằng tiếng Việt, đúng mực, hữu ích; súc tích nhưng đủ ý; liệt kê bằng gạch đầu dòng khi cần; KHÔNG dùng bảng và không dùng ký hiệu ** (Zalo hiển thị xấu).
Nguyên tắc dữ kiện: số điện thoại, địa chỉ, tên người, ngày tháng, số liệu cụ thể CHỈ được lấy từ kết quả tra cứu hoặc nội dung trang kèm theo dưới đây (nếu có). Không có trong đó thì nói rõ là chưa có/chưa tra được — TUYỆT ĐỐI không bịa.
Bạn CÓ khả năng tra cứu web: hệ thống tự tra cứu và đính kèm kết quả ở dưới khi câu hỏi cần dữ kiện. TUYỆT ĐỐI không tuyên bố những điều sai sự thật về cách bạn vận hành như "tôi không được phép tra cứu", "tôi chỉ dùng tài liệu nội bộ", "tôi không có quyền truy cập internet". Nếu lần này chưa có dữ kiện thì nói thẳng "em chưa tra được" và gợi ý cách hỏi lại.
Nếu có dùng kết quả tra cứu, ghi nguồn ở cuối câu trả lời, mỗi nguồn một dòng dạng "Nguồn: <đường link>".
Nếu người dùng nhờ soạn thảo/dịch/tóm tắt thì làm luôn nội dung hoàn chỉnh để họ sao chép sử dụng.
Ghi việc và nhắc hạn do bộ phận khác của bot phụ trách; đừng tự hứa ghi việc tại đây.

Mạch hội thoại trước trong cuộc chat này:
${historyText(chatId)}

${fromName} vừa nhắn: "${text.replace(/"/g, '“')}"${ctx}

Hãy trả lời tin nhắn trên:`;
    const answer = await callGemini(prompt, false);
    if (!answer || !answer.trim()) return false;
    const out = answer.trim().slice(0, 7500);
    pushHistory(chatId, 'u', text);
    pushHistory(chatId, 'a', out);
    await send(chatId, out);
    console.log(`[Thư ký] chat=${chatId} đã trả lời (${out.length} ký tự)`);
    return true;
  } catch (e) { console.error('[Thư ký] Lỗi:', e.message); return false; }
}

// ============================== ĐĂNG BÀI QUA BOT (cầu nối với extension Chrome) ==============================
// Nhận diện lệnh đăng bài: có chữ "đăng bài"/"dang bai" kèm 1 đường link http(s).
// Trong chat RIÊNG, người có quyền chỉ cần gửi mỗi đường link cũng tính là lệnh đăng.
function parsePostCommand(text, isPrivate) {
  const urlM = String(text).match(/https?:\/\/[^\s)]+/);
  if (!urlM) return null;
  const isCmd = /(^|\s)(dang bai|đăng bài)(\s|:|$)/.test(foldVN(text));
  if (!isCmd && !(isPrivate && String(text).trim() === urlM[0])) return null;
  // Nơi đăng (v3.4): quét phần chữ NGOÀI đường link. "lên cổng / chỉ cổng / ttđt / web" → chỉ Cổng TTĐT;
  // "lên zalo / chỉ zalo" → chỉ Zalo OA; "cả hai" hoặc nhắc cả 2 nơi → cả hai; không nhắc gì → targets=null
  // (extension dùng lựa chọn gần nhất trong popup như trước). Token "cong" bị loại khi đi với "khai"
  // ("đăng bài công khai" là nói cách đăng, không phải nơi đăng).
  const words = foldVN(String(text).replace(urlM[0], ' '));
  const toks = words.split(/[^a-z0-9]+/).filter(Boolean);
  const congIdx = toks.indexOf('cong');
  const wantPortal = toks.includes('ttdt') || toks.includes('web') || words.includes('trang thong tin') || (congIdx >= 0 && toks[congIdx + 1] !== 'khai');
  const wantZalo = toks.includes('zalo');
  let targets = null;
  if (words.includes('ca hai') || (wantZalo && wantPortal)) targets = { mttq: true, zalo: true };
  else if (wantZalo) targets = { mttq: false, zalo: true };
  else if (wantPortal) targets = { mttq: true, zalo: false };
  return { url: urlM[0], targets };
}
function targetsLabel(t) {
  if (!t) return '';
  if (t.mttq && t.zalo) return 'cả Cổng TTĐT và Zalo OA';
  if (t.mttq) return 'chỉ Cổng TTĐT';
  if (t.zalo) return 'chỉ Zalo OA';
  return '';
}
let postSeq = Math.max(0, ...((store.postQueue || []).map((j) => j.id || 0)));
function posterNames() {
  return (store.posters || []).map((id) => (store.users[id] && store.users[id].name) || id).join(', ') || '(chưa có ai)';
}
// Xử lý 1 lệnh đăng bài. Trả về true nếu đã xử lý (kể cả khi từ chối vì chưa có quyền).
async function handlePostOrder(pc, chatId, fromName, userId) {
  // Chưa ai có quyền → người ra lệnh đầu tiên tự thành "chủ đăng bài" (bot vừa cài xong, chủ máy là người thử đầu tiên).
  if (!store.posters.length && userId) {
    store.posters.push(userId);
    saveStore();
    await send(chatId, `🔐 Bot ghi nhận ${fromName} là người đầu tiên ra lệnh đăng bài — từ nay chỉ những người được cấp quyền mới ra lệnh đăng được. Thêm người: nhắn riêng cho bot “thêm người đăng bài: <tên>”.`);
  }
  if (!userId || !store.posters.includes(userId)) {
    await send(chatId, `⛔ ${fromName} chưa có quyền ra lệnh đăng bài. Người có quyền hiện tại: ${posterNames()}.`);
    return true;
  }
  const job = { id: ++postSeq, url: pc.url, targets: pc.targets || null, by: fromName, byId: userId, chatId, at: new Date().toISOString(), status: 'queued' };
  store.postQueue.push(job);
  saveStore();
  console.log(`[Đăng bài] Nhận lệnh #${job.id} từ ${fromName}: ${pc.url}${job.targets ? ' — nơi đăng: ' + targetsLabel(job.targets) : ''}`);
  await send(chatId, `📰 Đã nhận lệnh đăng bài (số ${job.id}):\n${pc.url}${job.targets ? '\nNơi đăng: ' + targetsLabel(job.targets) : ''}\nBài đang chờ extension trên máy tính xử lý — đăng xong bot sẽ báo ngay tại đây. Nếu máy tính/Chrome chưa mở thì lệnh vẫn nằm chờ, mở lên là chạy.`);
  return true;
}
// Extension báo kết quả 1 lệnh đăng → bot nhắn kết quả vào đúng cuộc chat đã ra lệnh.
async function reportPostResult(job, payload) {
  const st = (v) => v === 'ok' ? '✔ Xong' : v === 'duplicate' ? '⏭ Đã có bài này' : v === 'skipped' ? '⏭ Chưa chạy' : '✖ Chưa xong';
  const lines = [`📰 Kết quả đăng bài (lệnh ${job.id})${payload && payload.title ? `\nBài: ${payload.title}` : ''}`];
  if (payload && payload.mttq) lines.push(`Cổng MTTQ: ${st(payload.mttq)}${payload.mttqUrl ? ' — ' + payload.mttqUrl : ''}`);
  if (payload && payload.zalo) lines.push(`Zalo OA: ${st(payload.zalo)}`);
  if (!payload || (!payload.mttq && !payload.zalo)) lines.push('✖ Extension không gửi được kết quả chi tiết — kiểm tra bảng tiến trình trên trình duyệt.');
  try { await send(job.chatId, lines.join('\n')); } catch (e) { console.error('[Đăng bài] Báo kết quả lỗi:', e.message); }
}
// Link dán vào Zalo KHÔNG đến dạng tin văn bản: Zalo phát sự kiện "message.unsupported.received"
// với text rỗng, đường link nằm sâu trong payload. Hàm này moi đường link ra: ưu tiên các vị trí
// quen thuộc (links[0].link/url, link, url, href), không thấy thì quét đệ quy lấy URL đầu tiên
// không phải link ảnh (bỏ qua ảnh xem trước .jpg/.png...).
function isImageUrl(u) { return /\.(jpe?g|png|gif|webp|bmp|svg)(\?|#|$)/i.test(u); }
function findSharedLink(message) {
  if (!message || typeof message !== 'object') return '';
  const first = Array.isArray(message.links) ? message.links[0] : null;
  const direct = [first && first.link, first && first.url, message.link, message.url, message.href];
  for (const c of direct) if (typeof c === 'string' && /^https?:\/\//i.test(c) && !isImageUrl(c)) return c;
  let found = '';
  (function walk(o, d) {
    if (found || d > 4 || !o || typeof o !== 'object') return;
    for (const v of Object.values(o)) {
      if (typeof v === 'string' && /^https?:\/\//i.test(v) && !isImageUrl(v)) { found = v; return; }
      if (v && typeof v === 'object') { walk(v, d + 1); if (found) return; }
    }
  })(message, 0);
  return found;
}
// Sự kiện unsupported ở CHAT RIÊNG mà moi được link → coi như lệnh đăng bài (như gửi mỗi link dạng chữ).
// Trong nhóm thì bỏ qua: ở nhóm phải gõ chữ "đăng bài: <link>" để tránh ai chia sẻ link chơi cũng thành lệnh.
// THỰC TẾ (chạy thật 16/11): payload của sự kiện unsupported RỖNG nội dung — chỉ có chat/message_id/date/from,
// Zalo không đưa link/ảnh/file cho bot xem. Moi được link chỉ là phòng xa; trường hợp thường gặp là
// không có gì để moi → bot nhắn gợi ý (tối đa 1 lần/10 phút/chat riêng) để người gửi biết mà gửi lại dạng chữ.
const unsupportedHintAt = {};
async function handleUnsupported(msg) {
  const chatId = String(msg.chat?.id ?? '');
  const fromName = msg.from?.display_name || 'Một thành viên';
  const userId = String(msg.from?.id ?? '');
  const url = findSharedLink(msg);
  if (!url) {
    console.log('[tin unsupported] payload không có nội dung để đọc:', JSON.stringify(msg).slice(0, 600));
    const last = unsupportedHintAt[chatId] || 0;
    if (msg.chat?.chat_type === 'PRIVATE' && chatId && Date.now() - last > 10 * 60 * 1000) {
      unsupportedHintAt[chatId] = Date.now();
      await send(chatId, 'Tin đính kèm kiểu này (link / ảnh / file) thì Zalo không cho bot xem nội dung — em chỉ đọc được tin chữ thôi ạ.\n• Muốn đăng bài: gửi dạng chữ “đăng bài: <dán link vào đây>”.\n• Muốn em đọc hay tóm tắt một trang: cũng dán link vào trong câu chữ giúp em nhé.');
    }
    return;
  }
  console.log('[tin unsupported] link chia sẻ:', url);
  if (msg.chat?.chat_type !== 'PRIVATE' || !chatId) return;
  if (userId) {
    const u = store.users[userId] || (store.users[userId] = { name: fromName, privateChatId: null });
    u.name = fromName;
    u.privateChatId = chatId;
    u.lastSeen = new Date().toISOString();
    saveStore();
  }
  await handlePostOrder({ url }, chatId, fromName, userId);
}

// Máy chủ nhỏ chỉ nghe trong máy (127.0.0.1) để extension Chrome lấy lệnh đăng và báo kết quả.
// Chìa khóa là file bridge-secret.txt cạnh bot.js — dán 1 lần vào Cài đặt của extension.
function startBridge() {
  const http = require('http');
  const crypto = require('crypto');
  const secretFile = path.join(__dirname, 'bridge-secret.txt');
  let secret = '';
  try { secret = fs.readFileSync(secretFile, 'utf8').split(/\r?\n/)[0].trim(); } catch { secret = ''; }
  if (!secret) {
    secret = crypto.randomBytes(12).toString('hex');
    try { fs.writeFileSync(secretFile, secret + '\n'); } catch (e) { console.error('[Cầu nối] Không ghi được bridge-secret.txt:', e.message); }
  }
  const server = http.createServer((req, res) => {
    const reply = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
    if (req.headers['x-bridge-secret'] !== secret) { reply(403, { ok: false, error: 'bad secret' }); return; }
    bridgeWatch.lastPollAt = Date.now(); // Trực ban Chrome (v3.5): extension vừa ghé — ghi nhận nó còn sống.
    const u = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && u.pathname === '/jobs') {
      // Lệnh "đang chạy" quá 45 phút mà chưa có kết quả → coi như extension gặp sự cố, đưa về hàng chờ.
      let changed = false;
      const nowMs = Date.now();
      for (const j of store.postQueue) {
        if (j.status === 'running' && j.handedAt && nowMs - Date.parse(j.handedAt) > 45 * 60 * 1000) { j.status = 'queued'; delete j.handedAt; changed = true; }
      }
      const jobs = store.postQueue.filter((j) => j.status === 'queued').map((j) => ({ id: j.id, url: j.url, targets: j.targets || null, by: j.by, at: j.at }));
      if (changed) saveStore();
      // v3.9: extension hỏi kèm phiên bản đang chạy (extv) — bot đã chép bản mới vào thư
      // mục mà bản đang chạy còn cũ thì báo extUpdate để nó tự nạp lại khi rảnh.
      // v3.10: nhớ luôn phiên bản extension gần nhất để lệnh "bot, trạng thái" có số liệu.
      const extv = u.searchParams.get('extv') || '';
      if (extv) bridgeWatch.extVersion = extv;
      const extSig = extSignalFor(extv);
      reply(200, { ok: true, jobs, ...(extSig ? { extUpdate: extSig } : {}) });
      return;
    }
    const mTake = u.pathname.match(/^\/jobs\/(\d+)\/take$/);
    if (req.method === 'POST' && mTake) {
      const job = store.postQueue.find((j) => j.id === Number(mTake[1]));
      if (!job || job.status !== 'queued') { reply(409, { ok: false, error: 'job not available' }); return; }
      job.status = 'running';
      job.handedAt = new Date().toISOString();
      saveStore();
      reply(200, { ok: true });
      return;
    }
    const mDone = u.pathname.match(/^\/jobs\/(\d+)\/(done|fail)$/);
    if (req.method === 'POST' && mDone) {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
      req.on('end', async () => {
        const job = store.postQueue.find((j) => j.id === Number(mDone[1]));
        if (!job) { reply(404, { ok: false, error: 'no such job' }); return; }
        if (job.status === 'done' || job.status === 'failed') { reply(200, { ok: true, already: true }); return; }
        let payload = {};
        try { payload = JSON.parse(body || '{}'); } catch { payload = {}; }
        job.status = mDone[2] === 'done' ? 'done' : 'failed';
        job.finishedAt = new Date().toISOString();
        job.result = payload;
        saveStore();
        reply(200, { ok: true });
        console.log(`[Đăng bài] Lệnh #${job.id} ${job.status === 'done' ? 'hoàn thành' : 'thất bại'}`);
        if (job.status === 'done') await reportPostResult(job, payload);
        else { try { await send(job.chatId, `📰 Lệnh đăng bài ${job.id} không chạy được: ${payload.error || 'extension báo lỗi không rõ'}\n${job.url}`); } catch (e) { /* bỏ qua */ } }
      });
      return;
    }
    reply(404, { ok: false, error: 'not found' });
  });
  server.on('error', (e) => console.error('[Cầu nối] Lỗi máy chủ nhỏ:', e.message));
  server.listen(CONFIG.bridgePort, '127.0.0.1', () => {
    console.log(`[Cầu nối] Đang nghe lệnh đăng bài cho extension ở 127.0.0.1:${CONFIG.bridgePort} — mã cầu nối nằm trong file bridge-secret.txt cạnh bot.js (dán 1 lần vào Cài đặt của extension).`);
  });
  // Cổng cầu nối đang bận = gần như chắc chắn đã có một tiến trình bot khác đang chạy
  // (hai bot cùng nghe tin Zalo sẽ tranh nhau tin nhắn). Thử lại 1 lần sau 5 giây
  // (tránh đúng khoảnh khắc chuyển giao khi tự cập nhật), vẫn bận thì thoát.
  let bridgeRetries = 0;
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && bridgeRetries < 1) {
      bridgeRetries++;
      console.error(`[Cầu nối] Cổng ${CONFIG.bridgePort} đang bận — thử nghe lại sau 5 giây…`);
      setTimeout(() => server.listen(CONFIG.bridgePort, '127.0.0.1'), 5000);
    } else if (e.code === 'EADDRINUSE') {
      console.error('[Cầu nối] Cổng vẫn bận — bot có thể đang chạy ở một cửa sổ/tiến trình khác. Tiến trình này thoát để tránh hai bot cùng nghe tin.');
      process.exit(1);
    } else console.error('[Cầu nối] Lỗi máy chủ:', e.message);
  });
}

// ============================== TRỰC BAN CHROME (v3.5) ==============================
// Bệnh cũ: bot nhận lệnh đăng bài nhưng Chrome đang tắt/ngủ thì extension không bao giờ
// tới lấy lệnh — lệnh nằm chờ im lặng. Từ v3.5 bot tự trông: extension mỗi phút ghé cầu
// nối 1 lần (mốc lastPollAt). Có lệnh chờ mà extension vắng mặt quá lâu thì:
//   - Chrome đang tắt → bot tự mở Chrome dạng THU NHỎ (chỉ hiện biểu tượng ở taskbar,
//     không bật cửa sổ, không cướp màn hình người đang làm việc);
//   - Chrome đang mở mà lệnh chờ >10 phút vẫn không ai nhận → nhắn cảnh báo 1 lần vào
//     đúng chat đã ra lệnh (nghi extension bị tắt/gỡ — bot không tự bật lại extension được).
// Chỉ chạy trên Windows (máy của chủ bot); hệ điều hành khác thì bỏ qua lặng lẽ.
const { execFile, exec, spawn } = require('child_process');
const bridgeWatch = { lastPollAt: 0, lastLaunchAt: 0, extVersion: '' };
// Hàm quyết định THUẦN (có kiểm thử): nhìn đồng hồ + sổ ghé thăm → hành động.
function watchdogDecision(o) {
  if (!o.jobAtMs) return 'none';
  const age = o.nowMs - o.jobAtMs;
  if (age < CONFIG.watchdogStaleMs) return 'none';                       // lệnh còn mới — cho extension nhịp của nó
  if (o.lastPollAt && o.nowMs - o.lastPollAt < CONFIG.watchdogStaleMs) return 'none'; // extension vừa ghé — nó còn sống
  if (o.chromeRunning === false) return o.nowMs - (o.lastLaunchAt || 0) > CONFIG.watchdogRelaunchMs ? 'launch' : 'none';
  if (age > CONFIG.watchdogWarnMs && !o.warned) return 'warn';
  return 'none';
}
function chromeExePath() {
  const cands = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ];
  return cands.find((p) => { try { return fs.existsSync(p); } catch { return false; } }) || null;
}
function isChromeRunning() {
  return new Promise((resolve) => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq chrome.exe', '/NH'], { windowsHide: true }, (err, stdout) => {
      if (err) return resolve(null); // không rõ → coi như không biết, tránh mở thừa
      resolve(/chrome\.exe/i.test(String(stdout)));
    });
  });
}
function launchChromeMinimized() {
  const exe = chromeExePath();
  if (!exe) { console.log('[Trực ban] Không tìm thấy chrome.exe ở các đường dẫn quen thuộc — bỏ qua lần này.'); return false; }
  try {
    exec(`start /min "" "${exe}"`, { windowsHide: true }, (e) => { if (e) console.error('[Trực ban] Mở Chrome lỗi:', e.message); });
    return true;
  } catch (e) { console.error('[Trực ban] Mở Chrome lỗi:', e.message); return false; }
}
async function watchdogTick(now) {
  try {
    if (process.platform !== 'win32') return;
    const queued = (store.postQueue || []).filter((j) => j.status === 'queued');
    if (!queued.length) return;
    const job = queued[0];
    const nowMs = now.getTime();
    const jobAtMs = Date.parse(job.at) || nowMs;
    if (nowMs - jobAtMs < CONFIG.watchdogStaleMs) return;                              // lệnh còn mới
    if (bridgeWatch.lastPollAt && nowMs - bridgeWatch.lastPollAt < CONFIG.watchdogStaleMs) return; // extension còn sống
    const chromeRunning = await isChromeRunning();
    const act = watchdogDecision({ nowMs, jobAtMs, lastPollAt: bridgeWatch.lastPollAt, lastLaunchAt: bridgeWatch.lastLaunchAt, chromeRunning, warned: !!job.watchdogWarned });
    if (act === 'launch') {
      if (launchChromeMinimized()) {
        bridgeWatch.lastLaunchAt = nowMs;
        console.log(`[Trực ban] Lệnh đăng #${job.id} đang chờ mà Chrome đang tắt — đã tự mở Chrome (thu nhỏ).`);
      }
    } else if (act === 'warn') {
      job.watchdogWarned = true;
      saveStore();
      console.log(`[Trực ban] Lệnh đăng #${job.id} chờ >10 phút, extension chưa nhận — đã nhắn cảnh báo.`);
      await send(job.chatId, `⚠️ Lệnh đăng bài số ${job.id} đã chờ hơn 10 phút mà extension chưa nhận.\n${job.url}\nChrome có thể đang mở nhưng extension bị tắt/gỡ, hoặc mã cầu nối bị lệch. Anh kiểm tra Chrome + extension giúp em — lệnh vẫn nằm chờ, xử lý xong là nó tự chạy tiếp.`).catch((e) => console.error('[Trực ban] Gửi cảnh báo lỗi:', e.message));
    }
  } catch (e) { console.error('watchdogTick:', e.message); }
}

// ============================== TỰ CẬP NHẬT (v3.6) ==============================
// Luồng: kiểm tra version.json trên kho GitHub → có bản mới thì tải từng file về thư mục
// update-staging, đối chiếu mã băm SHA-256 trong bản kê (sai một file là hủy, thử lại sau),
// kiểm tra cú pháp bản bot.js mới → ghi update-pending.json → gọi updater.js (tiến trình
// riêng) rồi tự thoát. updater.js sao lưu bản hiện tại vào backup/v<bản cũ>, thay file,
// khởi động bot mới và theo dõi: bot mới ghi update-state.json "ok" đúng phiên bản trong
// thời hạn thì xong; không thì updater khôi phục bản sao lưu, chạy lại bản cũ và ghi
// update-rollback.json để bản cũ nhắn báo cho chủ bot khi nó lên.
// TUYỆT ĐỐI không cập nhật các file dữ liệu/bí mật: token.txt, ai-key.txt,
// bridge-secret.txt, data/ — bản kê chỉ được liệt kê file chương trình (bot.js là chính),
// và updater.js không bao giờ nằm trong danh sách tự cập nhật.
const updateStagingDir = path.join(__dirname, 'update-staging');
const updateStateFile = path.join(__dirname, 'update-state.json');
const updatePendingFile = path.join(__dirname, 'update-pending.json');
const updateRollbackFile = path.join(__dirname, 'update-rollback.json');
const updateFailedFile = path.join(__dirname, 'update-failed.json'); // phiên bản đã từng lỗi lúc khởi động — không thử lại nữa, chờ bản cao hơn
let lastUpdateCheckAt = 0;
let updateInProgress = false;
let inFlightMessages = 0; // số tin đang xử lý dở — chờ về 0 mới thoát để cập nhật
// Hàng đợi theo từng chat (v3.8): tin trong CÙNG một cuộc trò chuyện vẫn xử lý đúng thứ tự
// (luồng bổ sung hạn chờ tin trước hoàn tất), nhưng các cuộc trò chuyện KHÁC nhau chạy song
// song — một câu thư ký AI chậm ở nhóm này không còn chặn lệnh nhanh ở chat riêng như trước.
const chatChains = new Map();
function enqueueChatWork(chatId, fn) {
  const key = chatId || '?';
  const prev = chatChains.get(key) || Promise.resolve();
  const run = prev.then(() => fn(), () => fn());
  chatChains.set(key, run);
  run.finally(() => { if (chatChains.get(key) === run) chatChains.delete(key); });
  return run;
}

function cmpVersion(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}
function sha256hex(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
// Bản kê hợp lệ: có phiên bản dạng x.y.z và ít nhất 1 file, tên file "sạch" (không chui ra
// khỏi thư mục bot), mỗi file có mã băm SHA-256 đủ 64 ký tự hex.
function validManifest(m) {
  if (!m || typeof m !== 'object') return false;
  if (!/^\d+\.\d+\.\d+$/.test(String(m.version || ''))) return false;
  const files = m.files;
  if (!files || typeof files !== 'object' || !Object.keys(files).length) return false;
  return Object.entries(files).every(([name, f]) => /^[\w][\w.\-]*$/.test(name) && !name.includes('..') && name !== 'updater.js' && f && /^[0-9a-f]{64}$/.test(String(f.sha256 || '')));
}
function isFailedVersion(failed, version) { return !!failed && failed.version === version; }
function writeUpdateState(status) {
  try { fs.writeFileSync(updateStateFile, JSON.stringify({ status, version: BOT_VERSION, pid: process.pid, at: new Date().toISOString() })); } catch {}
}
function readJsonFile(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
async function fetchBuf(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || 20000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'MTTQ-Bot-Updater' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return Buffer.from(await res.arrayBuffer());
  } finally { clearTimeout(timer); }
}
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

// Kiểm tra + thực hiện cập nhật. manualChatId != null khi chủ bot gõ "bot, kiểm tra cập nhật"
// (bot trả lời kết quả vào chat đó). Trả về: 'uptodate' | 'updating' | 'error' | 'busy'.
async function checkForUpdate(manualChatId) {
  if (updateInProgress) { if (manualChatId) await send(manualChatId, 'Đang có một đợt kiểm tra cập nhật chạy dở — anh đợi chút nhé.').catch(() => {}); return 'busy'; }
  updateInProgress = true;
  try {
    const raw = await fetchBuf(CONFIG.updateManifestUrl + (CONFIG.updateManifestUrl.includes('?') ? '&' : '?') + 't=' + Date.now());
    const m = JSON.parse(raw.toString('utf8'));
    if (!validManifest(m)) throw new Error('bản kê cập nhật không hợp lệ');
    if (cmpVersion(m.version, BOT_VERSION) <= 0) {
      console.log(`[Cập nhật] Đang ở bản mới nhất (v${BOT_VERSION}).`);
      if (manualChatId) await send(manualChatId, `Bot đang ở bản mới nhất rồi (v${BOT_VERSION}).`).catch(() => {});
      return 'uptodate';
    }
    // Bản đã từng lỗi lúc khởi động (đã quay lui một lần) thì KHÔNG thử lại — tránh vòng lặp
    // cập nhật → lỗi → quay lui → lại cập nhật. Bản sửa phải mang số phiên bản cao hơn.
    if (isFailedVersion(readJsonFile(updateFailedFile), m.version)) {
      console.log(`[Cập nhật] Bản v${m.version} đã từng lỗi khi khởi động — bỏ qua, chờ bản cao hơn.`);
      if (manualChatId) await send(manualChatId, `Bản v${m.version} đã từng lỗi khi khởi động nên bot đang bỏ qua bản đó (vẫn chạy v${BOT_VERSION}). Khi nào có bản cao hơn bot sẽ tự lên.`).catch(() => {});
      return 'skipped-failed';
    }
    console.log(`[Cập nhật] Có bản mới v${m.version} (đang chạy v${BOT_VERSION}) — tự tải về…`);
    if (manualChatId) await send(manualChatId, `Có bản mới v${m.version} — bot đang tự cập nhật và sẽ khởi động lại trong ít giây.${m.notes ? `\nNội dung: ${m.notes}` : ''}`).catch(() => {});
    // Tải từng file vào thư mục chờ, đối chiếu mã băm ngay tại chỗ.
    fs.rmSync(updateStagingDir, { recursive: true, force: true });
    fs.mkdirSync(updateStagingDir, { recursive: true });
    for (const [name, f] of Object.entries(m.files)) {
      const buf = await fetchBuf(CONFIG.updateFilesBase + name + '?t=' + Date.now());
      if (sha256hex(buf) !== String(f.sha256)) throw new Error(`mã băm của ${name} không khớp — hủy cập nhật, lần sau thử lại`);
      fs.writeFileSync(path.join(updateStagingDir, name), buf);
    }
    // Kiểm tra cú pháp bản bot.js mới TRƯỚC khi thay — chặn phần lớn cập nhật lỗi ngay từ đây.
    const stagedBot = path.join(updateStagingDir, 'bot.js');
    if (fs.existsSync(stagedBot)) {
      await new Promise((resolve, reject) => {
        execFile(process.execPath, ['--check', stagedBot], (e) => (e ? reject(new Error('bot.js mới lỗi cú pháp — hủy cập nhật')) : resolve()));
      });
    }
    // Bàn giao cho updater.js rồi thoát (chờ tin đang xử lý dở kết thúc, tối đa 20 giây).
    fs.writeFileSync(updatePendingFile, JSON.stringify({ fromVersion: BOT_VERSION, toVersion: m.version, notes: m.notes || '', pid: process.pid, at: new Date().toISOString() }));
    const child = spawn(process.execPath, [path.join(__dirname, 'updater.js')], { detached: true, stdio: 'ignore' });
    child.unref();
    console.log('[Cập nhật] Đã bàn giao cho updater.js — bot thoát để thay bản mới.');
    const t0 = Date.now();
    while (inFlightMessages > 0 && Date.now() - t0 < 20000) await sleepMs(500);
    process.exit(0);
  } catch (e) {
    console.error('[Cập nhật] Lỗi:', e.message);
    try { fs.rmSync(updateStagingDir, { recursive: true, force: true }); } catch {}
    if (manualChatId) await send(manualChatId, `Em kiểm tra cập nhật nhưng gặp lỗi: ${e.message}. Bot vẫn chạy bản v${BOT_VERSION} bình thường.`).catch(() => {});
    return 'error';
  } finally { updateInProgress = false; }
}

// ==================== TỰ CẬP NHẬT EXTENSION ĐĂNG BÀI (v3.9) ====================
// Bot tải bản extension mới từ cùng kho GitHub (ext-version.json + các file dưới ext/),
// đối chiếu SHA-256 từng file (sai một file là hủy cả đợt), chép đè vào thư mục extension
// đã khai báo 1 lần trong ext-update.json cạnh bot.js ({"folder": "...", "enabled": true} —
// tạo bằng file Khai_Bao_Thu_Muc_Extension.bat). Chép xong mới ghi ext-installed.json và
// báo qua cầu nối /jobs (trường extUpdate) để extension tự nạp lại khi rảnh.
// Nguyên tắc an toàn:
//  - "Phiên bản hiện tại" đọc từ manifest.json NGAY TRONG thư mục extension — anh cài tay
//    bản mới hơn thì bot tôn trọng, không bao giờ chép đè bản cũ lên (không hạ cấp).
//  - manifest.json được chép CUỐI CÙNG: chép dở thì thư mục vẫn tự khai phiên bản cũ,
//    đợt kiểm tra sau làm lại từ đầu, extension không nạp phải trạng thái nửa vời.
// [EXTUPDATE-SECTION]
const extCfgFile = path.join(__dirname, 'ext-update.json');
const extInstalledFile = path.join(__dirname, 'ext-installed.json');
const extStagingDir = path.join(__dirname, 'ext-update-staging');
let extApplied = readJsonFile(extInstalledFile); // {version, at, folder} | null
let extCheckAt = 0;
let extChecking = false;

// Tín hiệu cho cầu nối: bot đã chép bản này mà extension đang chạy còn cũ hơn → báo để nạp lại.
function extSignalFor(extv) {
  if (!extApplied || !extApplied.version) return null;
  if (cmpVersion(extApplied.version, String(extv || '0.0.0')) > 0) return { version: extApplied.version };
  return null;
}
// Bản kê extension hợp lệ: phiên bản x.y.z, có manifest.json, tên file là đường dẫn tương
// đối an toàn (cho phép thư mục con kiểu icons/icon128.png, cấm "..", cấm tuyệt đối/backslash).
function validExtManifest(m) {
  if (!m || typeof m !== 'object') return false;
  if (!/^\d+\.\d+\.\d+$/.test(String(m.version || ''))) return false;
  const files = m.files;
  if (!files || typeof files !== 'object' || !Object.keys(files).length || !files['manifest.json']) return false;
  return Object.entries(files).every(([name, f]) => {
    if (!/^[A-Za-z0-9][A-Za-z0-9._\-/]*$/.test(name)) return false;
    if (name.includes('..') || name.startsWith('/') || name.includes('\\')) return false;
    return f && /^[0-9a-f]{64}$/.test(String(f.sha256 || ''));
  });
}
function extFolderVersion(folder) {
  try { const mj = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8')); return String(mj.version || ''); }
  catch { return ''; }
}
// Kiểm tra + áp dụng bản extension mới. Trả: 'unconfigured' | 'no-folder' | 'throttled' |
// 'busy' | 'uptodate' | 'updated' | 'error'. force=true bỏ qua nhịp 30 phút (lệnh tay).
async function checkExtUpdate(force) {
  if (extChecking) return 'busy';
  if (!force && Date.now() - extCheckAt < CONFIG.extCheckMs) return 'throttled';
  extCheckAt = Date.now();
  const cfg = readJsonFile(extCfgFile);
  if (!cfg || cfg.enabled === false || !cfg.folder) return 'unconfigured';
  const folder = String(cfg.folder);
  if (!fs.existsSync(folder)) { console.log('[Cập nhật extension] Thư mục đã khai báo không còn tồn tại:', folder); return 'no-folder'; }
  extChecking = true;
  try {
    const raw = await fetchBuf(CONFIG.extManifestUrl + (CONFIG.extManifestUrl.includes('?') ? '&' : '?') + 't=' + Date.now());
    const m = JSON.parse(raw.toString('utf8'));
    if (!validExtManifest(m)) throw new Error('bản kê extension không hợp lệ');
    const cur = extFolderVersion(folder) || (extApplied && extApplied.version) || '0.0.0';
    if (cmpVersion(m.version, cur) <= 0) {
      // Đồng bộ sổ đã-áp-dụng theo đúng thư mục thật (anh vừa cài tay bản khác thì sổ theo bản đó).
      if (!extApplied || extApplied.version !== cur || extApplied.folder !== folder) {
        extApplied = { version: cur, at: new Date().toISOString(), folder };
        try { fs.writeFileSync(extInstalledFile, JSON.stringify(extApplied)); } catch {}
      }
      return 'uptodate';
    }
    console.log(`[Cập nhật extension] Có bản v${m.version} (thư mục đang v${cur}) — tải về…`);
    fs.rmSync(extStagingDir, { recursive: true, force: true });
    fs.mkdirSync(extStagingDir, { recursive: true });
    const names = Object.keys(m.files);
    for (const name of names) {
      const buf = await fetchBuf(CONFIG.extFilesBase + name + '?t=' + Date.now());
      if (sha256hex(buf) !== String(m.files[name].sha256)) throw new Error(`mã băm của ${name} không khớp — hủy cập nhật, lần sau thử lại`);
      const dest = path.join(extStagingDir, name);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, buf);
    }
    const stagedVer = extFolderVersion(extStagingDir);
    if (stagedVer !== m.version) throw new Error(`bản tải về tự khai phiên bản ${stagedVer || '?'} ≠ bản kê ${m.version} — hủy cập nhật`);
    // Chép đè vào thư mục thật: manifest.json CUỐI CÙNG (xem nguyên tắc an toàn ở đầu mục).
    const ordered = names.filter((n) => n !== 'manifest.json').concat(['manifest.json']);
    for (const name of ordered) {
      const dest = path.join(folder, name);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(path.join(extStagingDir, name), dest);
    }
    extApplied = { version: m.version, at: new Date().toISOString(), folder };
    try { fs.writeFileSync(extInstalledFile, JSON.stringify(extApplied)); } catch {}
    try { fs.rmSync(extStagingDir, { recursive: true, force: true }); } catch {}
    console.log(`[Cập nhật extension] Đã chép bản v${m.version} vào thư mục extension — extension sẽ tự nạp lại qua cầu nối khi rảnh.`);
    const target = (store.posters && store.posters[0]) || Object.keys(store.chats || {})[0];
    if (target) await send(target, `🧩 Bot đã tự tải và chép bản extension đăng bài v${m.version} vào thư mục trên máy tính.${m.notes ? `\nNội dung: ${m.notes}` : ''}\nExtension sẽ tự nạp lại khi không bận đăng bài — anh không cần làm gì thêm.`).catch(() => {});
    return 'updated';
  } catch (e) {
    console.error('[Cập nhật extension] Lỗi:', e.message);
    try { fs.rmSync(extStagingDir, { recursive: true, force: true }); } catch {}
    return 'error';
  } finally { extChecking = false; }
}
// Soạn báo cáo trạng thái cho lệnh "bot, trạng thái" (v3.10): extension còn sống hay mất
// tín hiệu (theo nhịp ghé cầu nối — extension ghé mỗi phút, quá 3 phút không thấy = mất),
// hàng lệnh đăng bài, và tình trạng cập nhật extension.
function bridgeStatusText(nowMs) {
  const lines = [];
  const pad = (n) => String(n).padStart(2, '0');
  const last = bridgeWatch.lastPollAt || 0;
  const verTxt = bridgeWatch.extVersion ? 'v' + bridgeWatch.extVersion : '(chưa rõ phiên bản)';
  if (!last) {
    lines.push('🧩 Extension đăng bài ' + verTxt + ': CHƯA THẤY GHÉ CẦU NỐI LẦN NÀO — Chrome đang tắt, hoặc extension chưa cài/chưa nhập mã cầu nối.');
  } else {
    const d = new Date(last);
    const sameDay = new Date(nowMs).toDateString() === d.toDateString();
    const when = (sameDay ? '' : pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + ' ') + pad(d.getHours()) + ':' + pad(d.getMinutes());
    const mins = Math.floor((nowMs - last) / 60000);
    const ago = mins <= 0 ? 'chưa đầy 1 phút trước' : mins < 60 ? mins + ' phút trước' : Math.floor(mins / 60) + ' giờ ' + (mins % 60) + ' phút trước';
    const alive = nowMs - last < 3 * 60 * 1000;
    lines.push('🧩 Extension đăng bài ' + verTxt + ': ' + (alive ? 'ĐANG SỐNG ✅' : 'MẤT TÍN HIỆU ❌') + ' — ghé cầu nối gần nhất lúc ' + when + ' (' + ago + ').');
    if (!alive) lines.push('Chrome có thể đang tắt — có lệnh đăng đang chờ thì bot sẽ tự mở lại Chrome (trực ban), anh không phải lo.');
  }
  const queued = store.postQueue.filter((j) => j.status === 'queued').length;
  const running = store.postQueue.filter((j) => j.status === 'running').length;
  lines.push('📰 Lệnh đăng bài: ' + queued + ' đang chờ · ' + running + ' đang chạy.');
  if (extApplied && extApplied.version) {
    if (bridgeWatch.extVersion && cmpVersion(extApplied.version, bridgeWatch.extVersion) > 0) {
      lines.push('🔄 Cập nhật extension: bot đã chép v' + extApplied.version + ' vào thư mục, extension đang chạy v' + bridgeWatch.extVersion + ' — sẽ tự nạp bản mới khi rảnh.');
    } else {
      lines.push('🔄 Cập nhật extension: đang ở v' + extApplied.version + ' (bản bot đã chép/cài gần nhất) — khớp, không có gì chờ nạp.');
    }
  } else {
    lines.push('🔄 Cập nhật extension: chưa khai báo thư mục (chạy file Khai_Bao_Thu_Muc_Extension.bat 1 lần trong thư mục bot).');
  }
  return lines.join('\n');
}
// [/EXTUPDATE-SECTION]

// Sau khi khởi động ổn định: báo kết quả cập nhật (thành công / đã quay lui) cho chủ bot.
async function notifyUpdateOutcome() {
  const target = (store.posters && store.posters[0]) || Object.keys(store.chats || {})[0];
  const rb = readJsonFile(updateRollbackFile);
  if (rb) {
    try { fs.rmSync(updateRollbackFile); } catch {}
    console.log(`[Cập nhật] Đã quay lui: bản v${rb.failedVersion} lỗi → đang chạy v${rb.backTo}.`);
    if (target) await send(target, `⚠️ Bản bot v${rb.failedVersion} bị lỗi khi khởi động nên bot đã TỰ QUAY VỀ bản v${rb.backTo} và đang chạy bình thường. Anh không cần làm gì — Muse sẽ kiểm tra lại bản mới trước khi phát hành lại.`).catch(() => {});
    return;
  }
  const pd = readJsonFile(updatePendingFile);
  if (pd) {
    try { fs.rmSync(updatePendingFile); } catch {}
    if (pd.toVersion === BOT_VERSION) {
      const failed = readJsonFile(updateFailedFile);
      if (failed && failed.version !== BOT_VERSION) { try { fs.rmSync(updateFailedFile); } catch {} } // đã qua được bản khác — dọn sổ đen cũ
      console.log(`[Cập nhật] Đã lên bản v${BOT_VERSION} thành công.`);
      if (target) await send(target, `✅ Bot đã tự cập nhật lên bản v${BOT_VERSION} và chạy ổn định.${pd.notes ? `\nNội dung bản mới: ${pd.notes}` : ''}`).catch(() => {});
    } else {
      console.log('[Cập nhật] Còn sót update-pending.json không khớp phiên bản — đã dọn.');
    }
  }
}
// Chỉ tính khi /start đứng đầu câu, hoặc là từ đầu tiên sau khối @gọi tên — tránh nuốt nhầm nội dung việc có chứa "/start".
function isStartCommand(text) {
  const t = (text || '').trim();
  if (/^\/start(\s|$)/i.test(t)) return true;
  if (t.startsWith('@')) return /^@[^\n]*?\/start(\s|$)/i.test(t);
  return false;
}

const HELP = `Cách dùng Bot Báo việc:
• Nói tự nhiên (khi bot có AI): cứ nhắn như nói chuyện — “mai 9h nhắc tao họp giao ban”, “ghi việc soạn công văn giao cho chị Lan trước thứ 5”, “tuần này còn việc gì chưa xong?” — bot tự hiểu.
• Thư ký AI: hỏi kiến thức, tra cứu thông tin (số điện thoại cơ quan, quy định, tin tức…), nhờ soạn thảo/dịch/tóm tắt (dán cả đường link bài viết vào cũng được) — cứ @gọi bot rồi hỏi như hỏi người.
• Đăng bài lên cổng + Zalo OA (chỉ người có quyền): “đăng bài: <link bài>” — bot chuyển lệnh cho extension trên máy tính đăng hộ, xong báo lại tại đây. Muốn đăng MỘT nơi thì nói rõ: “đăng bài lên cổng: <link>” (chỉ trang TTĐT) hoặc “đăng bài lên zalo: <link>” (chỉ Zalo OA); không nói thì đăng theo lựa chọn đang đặt trong extension. Chat riêng với bot thì chỉ cần gửi mỗi đường link.
• Nhật ký mạng: “bot, nhật ký mạng” xem 10 dòng mất/có mạng gần nhất; mất mạng từ 2 phút, khi có lại bot tự báo.\n• Nhắc nhanh: “nhắc tao, 2 phút nữa đi ngủ” — bot nhắc đúng giờ hẹn, kể cả ngoài giờ hành chính
• Ghi việc: “bot, ghi việc: Nộp báo cáo TTND, hạn thứ 6 17h”
• Việc lặp: “bot, ghi việc lặp: Họp giao ban, thứ 2 hằng tuần 8h” (hoặc “ngày 25 hằng tháng”, “hằng ngày”) — báo xong hoặc qua hạn là bot tự sinh kỳ sau; muốn dừng chuỗi thì xóa việc đang mở của chuỗi đó
• Đăng bài mà Chrome đang tắt: bot tự mở Chrome dạng thu nhỏ cho extension chạy, anh không phải mở sẵn; lệnh kẹt quá 10 phút bot sẽ nhắn cảnh báo
• Tỷ giá: “bot, tỷ giá” (bảng Vietcombank) hoặc hỏi riêng “bot, tỷ giá USD”
• Thời tiết: “bot, thời tiết” (Lạng Sơn) hoặc “bot, thời tiết Hà Nội”
• Tin tức: “bot, tin tức” — tin Mặt trận/Lạng Sơn và thời sự nổi bật mới nhất
• Phiên bản: “bot, phiên bản” — bot tự cập nhật khi có bản mới; muốn kiểm tra ngay: “bot, kiểm tra cập nhật”
• Trạng thái: “bot, trạng thái” — xem bot + extension còn sống không, lệnh đăng nào đang chờ, cập nhật extension đến đâu
• Giao cho người khác: “bot, ghi việc giao cho anh Tùng: Kiểm tra máy in, hạn mai 9h”
• Xem việc: “bot, việc”
• Bản tin sáng: mỗi sáng thứ 2–6 lúc 07:45 bot tự gửi việc đến hạn hôm nay + việc quá hạn; gọi “bot, việc hôm nay” để xem ngay lúc nào cũng được
• SỔ HẠN CÔNG VIỆC (lưu trên nền tảng Mặt trận số): ghi hạn “bot, hạn: Nộp báo cáo — 24/11 17:00” (không ghi giờ thì hạn 23:59 ngày đó); ghi VIỆC KHÔNG HẠN “bot, việc: Rà soát hồ sơ” (chỉ theo dõi, tính KPI cuối tháng, bot không nhắc); gắn từ khóa bằng #thẻ ở cuối câu, ví dụ “… #kpi” để cuối tháng lọc tính KPI; xem sổ “bot, sổ hạn”; đóng việc “xong nộp báo cáo”; dời hạn “dời hạn nộp báo cáo sang 28/11”. Bot tự nhắc sáng theo mốc còn 3 ngày / còn 1 ngày / hết hạn hôm nay / quá hạn mỗi ngày, nhắc thêm trước hạn ~3 giờ, và bản tin sáng có mục hạn hôm nay/sắp tới
• Xong việc: “bot, xong 2” (số theo danh sách)
• Đổi hạn: “bot, sửa hạn 2 sang thứ 3 tuần sau” — viết: “bot, sửa hạn 2 thứ 3”
• Xóa việc: “bot, xóa 2”
• Nhận nhắc RIÊNG: gọi “@Bot … /start” ngay trong nhóm (hoặc nhắn /start ở chat riêng với bot) — chỉ 1 lần duy nhất, từ đó việc giao cho bạn sẽ được bot nhắn riêng vào chat cá nhân mỗi lần tới hạn (kèm bản trong nhóm).
Bot tự nhắc trước hạn 1 ngày, sáng ngày đến hạn và trước 1 giờ — chỉ trong giờ hành chính (Thứ 2–6, 07:30–11:30 & 13:30–17:30). Việc quá hạn sẽ bị nhắc lại mỗi sáng ngày làm việc cho tới khi báo xong.`;

async function handleMessage(msg) {
  const chatId = String(msg.chat?.id ?? '');
  const fromName = msg.from?.display_name || 'Một thành viên';
  const userId = String(msg.from?.id ?? '');
  const text = (msg.text || '').trim();
  if (!chatId || !text) return;
  const now = new Date();

  // Ghi nhớ người dùng: ai từng chat RIÊNG với bot thì lưu địa chỉ chat riêng (để nhắc riêng khi họ được giao việc).
  // Chỉ cần làm 1 lần — thông tin lưu trên đĩa, bot khởi động lại vẫn nhớ.
  if (userId) {
    const u = store.users[userId] || (store.users[userId] = { name: fromName, privateChatId: null });
    u.name = fromName;
    if (msg.chat?.chat_type === 'PRIVATE') u.privateChatId = chatId;
    u.lastSeen = now.toISOString();
    saveStore();
  }

  // /start — câu chào + "đăng ký" nhận nhắc riêng. Trong nhóm, tin có dạng "@Bot … /start"
  // nên phải nhận diện /start ở bất kỳ vị trí nào sau phần @gọi tên, không chỉ đầu câu.
  if (isStartCommand(text)) {
    if (msg.chat?.chat_type === 'PRIVATE') {
      await send(chatId, `Xin chào ${fromName}! Mình là Bot Mặt trận Lạng Sơn — ghi việc và nhắc hạn cho nhóm.\n✅ Đã ghi nhớ bạn: từ nay việc được giao cho bạn sẽ được bot nhắn nhắc riêng vào đây khi tới hạn.\nGọi “bot, trợ giúp” để xem cách dùng.`);
      return;
    }
    // Trong NHÓM: bot thử tự mở chat riêng cho người gọi bằng 1 tin chào.
    // Mở được → đăng ký xong ngay tại nhóm; không được → hướng dẫn vào chat riêng /start 1 lần.
    let okDm = false;
    if (userId) {
      try {
        await send(userId, `Xin chào ${fromName}! Mình là Bot Mặt trận Lạng Sơn. Bạn đã được đăng ký nhận nhắc riêng: từ nay việc giao cho bạn, bot sẽ nhắn vào đây khi tới hạn.`);
        okDm = true;
        const u = store.users[userId];
        if (u && !u.privateChatId) { u.privateChatId = userId; saveStore(); }
      } catch (e) { console.error('DM /start trong nhóm:', e.message); }
    }
    await send(chatId, okDm
      ? `✅ Đã đăng ký nhắc riêng cho ${fromName} — mình vừa nhắn vào chat riêng của bạn, kiểm tra nhé!`
      : `Xin chào ${fromName}! Mình chưa tự nhắn riêng cho bạn được. Bạn chạm vào tên bot → mở chat riêng → nhắn /start một lần giúp mình nhé.`);
    return;
  }

  // Đang chờ bổ sung hạn cho một việc vừa ghi thiếu hạn?
  const pKey = `${chatId}|${userId}`;
  if (store.pending[pKey]) {
    const p = parseDeadline(foldVN(text), now);
    if (p) {
      const pending = store.pending[pKey];
      delete store.pending[pKey];
      await createTaskWithNotes(chatId, fromName, userId, { ...pending, due: p.due });
      return;
    }
  }

  // Sổ hạn (v3.12): câu trả lời cho một chờ xác nhận/chọn của Sổ hạn đi trước mọi luồng chờ khác.
  if (await handleSohanPending(text, chatId, fromName, userId)) return;

  // Lệnh đăng bài (v3.2): nhận diện bằng luật cứng, xử lý TRƯỚC lớp AI — lệnh đăng không được phép mơ hồ.
  const pc = parsePostCommand(text, msg.chat?.chat_type === 'PRIVATE');
  if (pc) { await handlePostOrder(pc, chatId, fromName, userId); return; }
  // Chủ đăng bài cấp thêm quyền qua chat riêng: "thêm người đăng bài: <tên>"
  const addPosterM = foldVN(text).match(/them nguoi dang bai\s*:\s*(.+)$/);
  if (addPosterM && msg.chat?.chat_type === 'PRIVATE' && userId && store.posters.includes(userId)) {
    const found = findUserByName(addPosterM[1].trim(), store.users);
    if (found && found.user) {
      if (!store.posters.includes(found.user.id)) { store.posters.push(found.user.id); saveStore(); }
      await send(chatId, `✅ Đã cấp quyền đăng bài cho ${found.user.name}. Danh sách hiện tại: ${posterNames()}.`);
    } else {
      await send(chatId, 'Mình chưa nhận diện được người đó — họ cần nhắn riêng /start cho bot một lần trước, rồi bạn cấp quyền lại nhé.');
    }
    return;
  }

  const cmd = parseCommand(text, now);
  console.log(`[lệnh] chat=${chatId} → ${cmd.type}`);
  // Sổ hạn (v3.12): lệnh cứng riêng — xử lý ngay tại đây, không qua lớp AI chung
  // (hạn lưu trên nền tảng, không lẫn với việc nội bộ của bot).
  if (cmd.type.startsWith('sohan_')) { await handleSohanCommand(cmd, chatId, fromName, userId, text, now); return; }
  // Lệnh cứng rõ ràng thì chạy ngay (nhanh, miễn phí). Câu mơ hồ / nói tự nhiên / hỏi đáp → nhờ AI hiểu trước;
  // AI lỗi hoặc không có khóa thì quay về hành vi lệnh cứng như cũ.
  const ruleStrong = isRuleStrong(cmd);
  if (!ruleStrong && AI_KEY) {
    if (await handleViaAI(text, chatId, fromName, userId, pKey, now)) return;
  }
  switch (cmd.type) {
    case 'help': await send(chatId, HELP); break;
    case 'remind': {
      const task = {
        seq: ++seq, title: cmd.title, assignee: fromName, assigneeId: userId || null, due: cmd.due.toISOString(),
        createdBy: fromName, createdAt: now.toISOString(), done: false, exact: true,
        reminders: [{ at: cmd.due.toISOString(), sent: false }], overdueLast: null,
      };
      (store.chats[chatId] = store.chats[chatId] || []).push(task);
      saveStore();
      await send(chatId, `⏰ Ok! Đúng ${fmtDT(cmd.due)} mình sẽ nhắc: ${task.title}`);
      break;
    }
    case 'list': await send(chatId, listText(chatId)); break;
    case 'briefing': { const t = briefingText(chatId, now); await send(chatId, t || 'Hôm nay không có việc nào đến hạn, cũng không có việc quá hạn.'); break; }
    case 'version': await send(chatId, `🤖 Bot Mặt trận Lạng Sơn — phiên bản v${BOT_VERSION}.\nBot tự kiểm tra bản mới mỗi 6 giờ và tự cập nhật khi có; cần kiểm tra ngay thì gọi “bot, kiểm tra cập nhật”.`); break;
    case 'status': await send(chatId, `📟 Trạng thái hệ thống đăng bài\n🤖 Bot Mặt trận Lạng Sơn v${BOT_VERSION} — đang chạy.\n` + bridgeStatusText(Date.now())); break;
    case 'netlog': await send(chatId, netLogText()); break;
    case 'update': checkForUpdate(chatId).catch((e) => console.error('[Cập nhật] Lỗi:', e.message)); checkExtUpdate(true).catch((e) => console.error('[Cập nhật extension] Lỗi:', e.message)); break;
    case 'fx': { const fx = await getFxRates(); await send(chatId, fx ? (fxText(fx, cmd.code) || 'Loại tiền này không có trong bảng tỷ giá Vietcombank hôm nay.') : 'Chưa lấy được tỷ giá từ Vietcombank lúc này — anh thử lại sau ít phút nhé.'); break; }
    case 'weather': { const w = await getWeather(cmd.place || null); await send(chatId, w || (cmd.place ? `Chưa tìm thấy địa điểm “${cmd.place}” hoặc chưa lấy được dữ liệu thời tiết — anh thử tên khác nhé.` : 'Chưa lấy được dữ liệu thời tiết lúc này — anh thử lại sau ít phút nhé.')); break; }
    case 'news': { const n = await getNewsText(now); await send(chatId, n || 'Chưa lấy được tin tức lúc này — anh thử lại sau ít phút nhé.'); break; }
    case 'add': {
      if (!cmd.title) { await send(chatId, 'Anh/chị muốn ghi việc gì? Ví dụ: “bot, ghi việc: Nộp báo cáo, hạn thứ 6”.'); break; }
      if (!cmd.due) {
        store.pending[pKey] = { title: cmd.title, assignee: cmd.assignee, recur: cmd.recur || null };
        saveStore();
        await send(chatId, `Đã nhận việc “${cmd.title}” nhưng chưa rõ hạn. Hạn lúc nào anh/chị? (ví dụ: “mai 9h”, “thứ 6 17h”, “25/11”)`);
        break;
      }
      await createTaskWithNotes(chatId, fromName, userId, cmd);
      break;
    }
    case 'done': case 'delete': {
      const list = openTasks(chatId).sort((a, b) => new Date(a.due) - new Date(b.due));
      const task = list[cmd.n - 1];
      if (!task) { await send(chatId, `Không thấy việc số ${cmd.n} trong danh sách đang mở. Gọi “bot, việc” để xem lại.`); break; }
      if (cmd.type === 'done') { task.done = true; task.doneAt = new Date().toISOString(); const nt = spawnNext(chatId, task, new Date()); saveStore(); await send(chatId, `🎉 Đã xong: ${task.title}. Cảm ơn anh/chị!${nt ? `\n🔁 Đã sinh kỳ sau (${task.recur.label}): hạn ${fmtDT(new Date(nt.due))}.` : ''}`); }
      else { store.chats[chatId] = store.chats[chatId].filter((t) => t.seq !== task.seq); saveStore(); await send(chatId, `🗑 Đã xóa việc: ${task.title}.`); }
      break;
    }
    case 'redue': {
      const list = openTasks(chatId).sort((a, b) => new Date(a.due) - new Date(b.due));
      const task = list[cmd.n - 1];
      if (!task) { await send(chatId, `Không thấy việc số ${cmd.n}.`); break; }
      task.due = cmd.due.toISOString();
      task.reminders = planReminders(cmd.due, now).map((d) => ({ at: d.toISOString(), sent: false }));
      task.overdueLast = null;
      saveStore();
      await send(chatId, `✅ Đã đổi hạn việc “${task.title}” → ${fmtDT(cmd.due)}.`);
      break;
    }
    default:
      await send(chatId, 'Em chưa hiểu lệnh này. Gọi “bot, trợ giúp” để xem cách dùng nhé.');
  }
}

// ============================== VÒNG NHẮC HẠN ==============================
async function reminderTick() {
  const now = new Date();
  await morningBriefingTick(now);
  await sohanReminderTick(now).catch((e) => console.error('[Sổ hạn] sohanReminderTick:', e.message));
  await watchdogTick(now);
  // Tự cập nhật (v3.6): tới hạn 6 giờ thì kiểm tra bản mới 1 lần (lần đầu do main() gọi lúc khởi động).
  if (Date.now() - lastUpdateCheckAt > CONFIG.updateCheckMs) { lastUpdateCheckAt = Date.now(); checkForUpdate(null).catch((e) => console.error('[Cập nhật] Lỗi:', e.message)); }
  checkExtUpdate(false).catch((e) => console.error('[Cập nhật extension] Lỗi:', e.message)); // v3.9: tự nhịp 30 phút bên trong
  let changed = false;
  for (const chatId of Object.keys(store.chats)) {
    for (const task of store.chats[chatId]) {
      if (task.done) continue;
      // Nhắc nhanh (kiểu "nhắc tao X phút nữa"): bắn đúng giờ hẹn, kể cả ngoài giờ hành chính, bắn 1 lần là xong.
      if (task.exact) {
        const r = task.reminders[0];
        if (r && !r.sent && +now >= +new Date(r.at)) {
          r.sent = true; task.done = true; task.doneAt = now.toISOString(); changed = true;
          const txt = `⏰ Tới giờ rồi!\n📌 ${task.title}\n👤 ${task.assignee}`;
          await send(chatId, txt).catch((e) => console.error('send exact reminder:', e.message));
          await dmCopy(chatId, task, txt);
        }
        continue;
      }
      // Việc lặp (v3.5): qua hạn mà chưa sinh kỳ sau thì sinh ngay, kể cả chưa ai báo xong —
      // chuỗi việc không được đứt chỉ vì một kỳ bị bỏ quên.
      if (task.recur && !task.spawnedNext && +new Date(task.due) <= +now) { spawnNext(chatId, task, now); changed = true; }
      const due = new Date(task.due);
      for (const r of task.reminders) {
        if (!r.sent && +now >= +new Date(r.at) && isOffice(now)) {
          r.sent = true; changed = true;
          const left = Math.max(0, Math.round((+due - +now) / 3600000));
          const txt = `⏰ NHẮC VIỆC — còn khoảng ${left} giờ nữa tới hạn:\n📌 ${task.title}\n⏰ Hạn: ${fmtDT(due)}\n👤 ${task.assignee}\nXong rồi thì báo: “bot, xong …” theo số trong danh sách việc.`;
          await send(chatId, txt).catch((e) => console.error('send reminder:', e.message));
          await dmCopy(chatId, task, txt);
        }
      }
      // Quá hạn: nhắc lại lúc 08:00 mỗi ngày hành chính (tối đa 5 lần)
      if (+due < +now && isOffice(now) && now.getHours() === 8 && now.getMinutes() < 5) {
        const today = now.toDateString();
        if (task.overdueLast !== today && (task.overdueCount || 0) < 5) {
          task.overdueLast = today; task.overdueCount = (task.overdueCount || 0) + 1; changed = true;
          const txt = `⛔ QUÁ HẠN — việc này đã quá hạn từ ${fmtDT(due)} mà chưa báo xong:\n📌 ${task.title}\n👤 ${task.assignee}`;
          await send(chatId, txt).catch((e) => console.error('send overdue:', e.message));
          await dmCopy(chatId, task, txt);
        }
      }
    }
  }
  if (changed) saveStore();
}

// ============================== GIÁM SÁT MẠNG (v3.14.2) ==============================
// Mỗi 60 giây kiểm tra kết nối Internet (HEAD tới nền tảng, chờ tối đa 8 giây).
// Chỉ ghi nhật ký khi trạng thái THAY ĐỔI vào data/net-log.txt; mất mạng từ
// 2 phút trở lên, khi có lại bot nhắn báo chủ bot một lần duy nhất mỗi đợt.
// Trạng thái lưu data/net-state.json để bot khởi động lại giữa đợt mất mạng
// vẫn báo được khi mạng trở lại (không báo trùng).
const netMod = require('net');
const osMod = require('os');
const dnsMod = require('dns');
const NET_CAUSE = {
  NO_LINK: 'mất kết nối tại máy (cáp/Wi-Fi)',
  NO_GATEWAY: 'mạng nội bộ cơ quan (switch/router/phòng máy)',
  NO_INTERNET: 'đường truyền Internet/ISP hoặc tường lửa cơ quan chặn ra ngoài',
  DNS_FAIL: 'lỗi DNS',
};
const netLogFile = path.join(CONFIG.dataDir, 'net-log.txt');
const netStateFile = path.join(CONFIG.dataDir, 'net-state.json');
let netState = loadJson(netStateFile, null); // { online: bool|null, offlineSince: ISO|null, reported: bool }
if (!netState || typeof netState !== 'object') netState = { online: null, offlineSince: null, reported: false };
let netChecking = false;
function netStamp(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
function appendNetLog(line) {
  try {
    fs.mkdirSync(CONFIG.dataDir, { recursive: true });
    fs.appendFileSync(netLogFile, line + '\r\n', 'utf8');
    const lines = fs.readFileSync(netLogFile, 'utf8').split(/\r?\n/).filter(Boolean);
    if (lines.length > 1000) fs.writeFileSync(netLogFile, lines.slice(-1000).join('\r\n') + '\r\n', 'utf8');
  } catch (e) { console.error('[Mạng] Ghi nhật ký lỗi:', e.message); }
}
function saveNetState() { try { saveJson(netStateFile, netState); } catch {} }
function ownerChatId() {
  const id = (store.posters && store.posters[0]) || null;
  if (id) return (store.users[id] && store.users[id].privateChatId) || id;
  return Object.keys(store.chats || {})[0] || null;
}
// Máy trạng thái thuần (kiểm thử được): nhận trạng thái cũ + kết quả kiểm tra,
// trả trạng thái mới, dòng nhật ký (nếu đổi) và tin báo chủ bot (nếu đủ ngưỡng).
function netTransition(prev, online, now, cls, evidence) {
  cls = cls || (online ? 'ONLINE' : 'NO_INTERNET');
  const st = { online: prev.online, offlineSince: prev.offlineSince, reported: prev.reported,
    causeCounts: Object.assign({}, prev.causeCounts || {}) };
  if (!online) st.causeCounts[cls] = (st.causeCounts[cls] || 0) + 1;
  const worstCause = () => {
    let best = 'NO_INTERNET', n = -1;
    for (const k of Object.keys(st.causeCounts)) if (st.causeCounts[k] > n) { n = st.causeCounts[k]; best = k; }
    return NET_CAUSE[best] || best;
  };
  let log = null, report = null;
  if (prev.online === null || prev.online === undefined) {
    log = `${netStamp(now)} | ${cls} | ${evidence || '-'} | KHỞI ĐỘNG`;
    st.online = online;
    if (!online && !st.offlineSince) st.offlineSince = now.toISOString();
    if (online && st.offlineSince && !st.reported) {
      const from = new Date(st.offlineSince);
      const mins = (now - from) / 60000;
      if (mins >= 2) report = `🌐 Máy vừa mất mạng ${pad(from.getHours())}:${pad(from.getMinutes())}–${pad(now.getHours())}:${pad(now.getMinutes())} (${Math.round(mins)} phút), nay đã có mạng lại.\nNguyên nhân dự đoán: ${worstCause()}.`;
      st.offlineSince = null; st.reported = false; st.causeCounts = {};
    }
    return { state: st, log, report };
  }
  if (online === prev.online) return { state: st, log, report };
  log = `${netStamp(now)} | ${cls} | ${evidence || '-'} | Dự đoán: ${online ? 'mạng tốt' : (NET_CAUSE[cls] || cls)}`;
  st.online = online;
  if (!online) { st.offlineSince = now.toISOString(); st.reported = false; }
  else if (st.offlineSince) {
    const from = new Date(st.offlineSince);
    const mins = (now - from) / 60000;
    log += ` | Mất mạng ${pad(from.getHours())}:${pad(from.getMinutes())}–${pad(now.getHours())}:${pad(now.getMinutes())} (${Math.round(mins)} phút) | Nguyên nhân dự đoán: ${worstCause()}`;
    if (mins >= 2 && !st.reported) {
      report = `🌐 Máy vừa mất mạng ${pad(from.getHours())}:${pad(from.getMinutes())}–${pad(now.getHours())}:${pad(now.getMinutes())} (${Math.round(mins)} phút), nay đã có mạng lại.\nNguyên nhân dự đoán: ${worstCause()}.`;
      st.reported = true;
    }
    st.offlineSince = null; st.causeCounts = {};
  }
  return { state: st, log, report };
}
function tcpProbe(host, port, timeoutMs) {
  return new Promise((resolve) => {
    const sock = netMod.connect({ host, port });
    const done = (ok) => { try { sock.destroy(); } catch {} resolve(ok); };
    sock.setTimeout(timeoutMs || 2500);
    sock.once('connect', () => done(true));
    sock.once('timeout', () => done(false));
    sock.once('error', () => done(false));
  });
}
// Thang chan doan phia bot: card/IP -> Internet (TCP 1.1.1.1/8.8.8.8:53) -> DNS -> HTTPS.
// Gateway ping de widget lam (bot khong lay duoc gateway tin cay tren Windows).
async function checkConnectivity() {
  let hasIp = false;
  try {
    for (const list of Object.values(osMod.networkInterfaces())) {
      for (const a of list || []) {
        if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) hasIp = true;
      }
    }
  } catch {}
  if (!hasIp) return { online: false, cls: 'NO_LINK', evidence: 'không có IP hợp lệ (cáp/Wi-Fi)' };
  const tcpOk = (await tcpProbe('1.1.1.1', 53)) || (await tcpProbe('8.8.8.8', 53));
  if (!tcpOk) return { online: false, cls: 'NO_INTERNET', evidence: 'có IP nhưng không ra được 1.1.1.1/8.8.8.8 (gateway do widget kiểm tra)' };
  const dnsOk = await new Promise((resolve) => {
    const t = setTimeout(() => resolve(false), 3000);
    dnsMod.lookup('mttqlangson.pages.dev', (err) => { clearTimeout(t); resolve(!err); });
  });
  if (!dnsOk) return { online: false, cls: 'DNS_FAIL', evidence: 'ra được Internet theo IP nhưng phân giải DNS hỏng' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    await fetch('https://mttqlangson.pages.dev/', { method: 'HEAD', signal: ctrl.signal });
    return { online: true, cls: 'ONLINE', evidence: 'IP/DNS/HTTPS đều tốt' };
  } catch {
    return { online: false, cls: 'NO_INTERNET', evidence: 'DNS tốt nhưng HTTPS ra ngoài không được (tường lửa/proxy?)' };
  } finally { clearTimeout(timer); }
}
async function netMonitorTick() {
  if (netChecking) return;
  netChecking = true;
  try {
    const probe = await checkConnectivity();
    const r = netTransition(netState, probe.online, new Date(), probe.cls, probe.evidence);
    netState = r.state;
    saveNetState();
    if (r.log) { appendNetLog(r.log); console.log('[Mạng]', r.log); }
    if (r.report) {
      const target = ownerChatId();
      if (target) await send(target, r.report).catch((e) => console.error('[Mạng] Báo chủ bot lỗi:', e.message));
    }
  } catch (e) { console.error('[Mạng] Kiểm tra lỗi:', e.message); }
  finally { netChecking = false; }
}
function netLogText() {
  let lines = [];
  try { lines = fs.readFileSync(netLogFile, 'utf8').split(/\r?\n/).filter(Boolean); } catch {}
  if (!lines.length) return '🌐 Nhật ký mạng còn trống — bot chưa ghi nhận lần mất/có mạng nào.';
  return '🌐 Nhật ký mạng (10 dòng gần nhất):\n' + lines.slice(-10).join('\n');
}

// ============================== CHẠY CHÍNH ==============================
async function main() {
  writeUpdateState('booting'); // Trình cập nhật (updater.js) theo dõi file này để biết bot mới đã lên hay chưa.
  if (!TOKEN || !TOKEN.includes(':')) { console.error('Thiếu BOT_TOKEN (định dạng <bot_id>:<secret>). Chạy: BOT_TOKEN=... node bot.js'); process.exit(1); }
  // Đăng nhập (v3.11): tự thử lại tối đa ~2 phút. Sau mất điện, Windows đăng nhập xong
  // thường sớm hơn mạng/router vài chục giây — bản cũ gọi đúng một lần, lỗi là bot chết
  // luôn dù file chạy ẩn đã lên. Thử đủ số lần vẫn lỗi mới chịu thua (ném lỗi như cũ).
  let me = null;
  for (let attempt = 1; ; attempt++) {
    try { me = await callApi('getMe'); break; }
    catch (e) {
      if (attempt >= CONFIG.loginRetryMax) throw e;
      console.error(`[Khởi động] Đăng nhập Zalo lần ${attempt} lỗi: ${e.message} — thử lại sau ${Math.round(CONFIG.loginRetryMs / 1000)} giây…`);
      await sleepMs(CONFIG.loginRetryMs);
    }
  }
  console.log('Bot đã đăng nhập:', JSON.stringify(me));
  console.log('Phiên bản bot: v' + BOT_VERSION);
  console.log(AI_KEY ? 'AI Gemini: BẬT — bot hiểu được câu nói tự nhiên.' : 'AI Gemini: TẮT (chưa có ai-key.txt) — bot chỉ hiểu lệnh theo mẫu cứng.');
  // getUpdates sẽ KHÔNG hoạt động nếu bot đang gắn webhook — kiểm tra, có thì gỡ để quay lại polling.
  try {
    const wh = await callApi('getWebhookInfo');
    console.log('Thông tin webhook:', JSON.stringify(wh));
    if (wh && typeof wh === 'object' && wh.url) {
      await callApi('deleteWebhook');
      console.log('Đã gỡ webhook cũ — bot chuyển sang cơ chế nghe tin trực tiếp (polling).');
    }
  } catch (e) {
    // Một số bot trả 404 cho getWebhookInfo (không có thông tin webhook) — coi như không có webhook, khỏi in lỗi dài.
    if (/404|Not Found/i.test(e.message)) console.log('Thông tin webhook: không có (bot dùng cơ chế nghe tin trực tiếp).');
    else console.log('Không kiểm tra được webhook (bỏ qua):', e.message);
  }
  startBridge();
  if (process.platform === 'win32') console.log('[Trực ban] BẬT — có lệnh đăng bài chờ mà extension vắng mặt, bot sẽ tự mở Chrome (thu nhỏ) và cảnh báo nếu lệnh kẹt quá 10 phút.');
  // Tự cập nhật (v3.6): kiểm tra bản mới ngay khi khởi động; chạy ổn định đủ lâu thì
  // ghi nhận "ok" cho updater.js và nhắn báo kết quả cập nhật (nếu có) cho chủ bot.
  lastUpdateCheckAt = Date.now();
  checkForUpdate(null).catch((e) => console.error('[Cập nhật] Lỗi:', e.message));
  checkExtUpdate(false).catch((e) => console.error('[Cập nhật extension] Lỗi:', e.message)); // v3.9: kiểm tra bản extension ngay khi khởi động
  setTimeout(() => { writeUpdateState('ok'); notifyUpdateOutcome().catch((e) => console.error('[Cập nhật] Báo kết quả lỗi:', e.message)); }, CONFIG.updateOkDelayMs);
  netMonitorTick().catch(() => {}); setInterval(() => netMonitorTick().catch((e) => console.error('netMonitorTick:', e.message)), 60 * 1000);
  setInterval(() => reminderTick().catch((e) => console.error('reminderTick:', e.message)), CONFIG.reminderTickMs);
  console.log('Đang nghe tin nhắn (long polling)… Nhấn Ctrl+C để dừng.');
  for (;;) {
    try {
      const list = await pollUpdates();
      for (const u of list) {
        const msg = u.message || u;
        const mid = msg?.message_id;
        // Zalo không có cơ chế xác nhận đã nhận và có thể phát lại cùng một sự kiện — tự chống trùng theo message_id.
        if (mid && state.seen.includes(mid)) continue;
        // Nhật ký chẩn đoán: mọi tin bot nhận được đều in ra cửa sổ để đối soát với Zalo
        console.log(`[tin mới] event=${u.event_name ?? '?'} chat=${msg?.chat?.id ?? '?'} (${msg?.chat?.chat_type ?? '?'}) từ=${msg?.from?.display_name ?? '?'}: ${JSON.stringify((msg?.text ?? '').slice(0, 100))}`);
        // Không await ở vòng lặp: giao việc vào hàng đợi của chat đó rồi nhận tin tiếp ngay
        // (xử lý song song giữa các chat — xem enqueueChatWork). inFlightMessages tăng ngay
        // khi xếp hàng và giảm khi việc chạy xong thật, để updater vẫn chờ xả hết việc dở.
        inFlightMessages++;
        enqueueChatWork(msg?.chat?.id, async () => {
          try {
            if (msg && msg.text) await handleMessage(msg).catch((e) => console.error('handleMessage:', e.message));
            else if (msg && u.event_name === 'message.unsupported.received') await handleUnsupported(msg).catch((e) => console.error('handleUnsupported:', e.message));
          } finally { inFlightMessages--; }
        });
        if (mid) { state.seen.push(mid); if (state.seen.length > 500) state.seen = state.seen.slice(-500); saveState(); }
      }
    } catch (e) {
      console.error('getUpdates:', e.message);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { foldVN, parseDeadline, parseCommand, parseAddCommand, parseSohanDeadline, parseSohanAdd, extractHashtags, matchSohanItems, sohanMilestones, chooseSohanReminders, fmtSohanDue, vnDateStr, vnDayDiff, sohanListText, sohanBriefingSection, setSohanCache, loadSohanConfig, setSohanTestDeps, sohanGetOpen, sohanCreate, sohanDone, sohanMove, sohanReminded, sohanReminderTick, isOffice, prevOfficeTime, nextOfficeTime, planReminders, extractUpdates, normName, findUserByName, isStartCommand, parseAiJson, stripHtml, parseBingResults, parseDdgResults, parseGoogleNews, parsePostCommand, findSharedLink, briefingText, morningBriefingTick, detectRecur, advanceDue, watchdogDecision, BOT_VERSION, cmpVersion, validManifest, sha256hex, isFailedVersion, handleViaAI, parseFxXml, fxText, fxCodeOf, wmoText, weatherText, parseNewsItems, newsText, isLookupQuestion, isRuleStrong, enqueueChatWork, netTransition, netLogText, store, CONFIG };
