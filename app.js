/* ================================================================
   VOCA TRAIN ♥ — học từ vựng lặp lại ngắt quãng, đồng bộ Google Sheet
   ================================================================ */
const KEY = "vocatrain-v2";
const DAY = 86400000;
const DEFAULTS = { owner: "haein", retention: 0.9, suggest: "on", apiUrl: "", newLimit: 20, mode: "type-word", voice: "auto" };

const DEMO = {
  "Tiếng Hàn công sở (mẫu)": [
    ["Từ", "Nghĩa", "Ví dụ"],
    ["회의", "cuộc họp", "오늘 오후에 회의가 있어요."],
    ["보고서", "báo cáo", "보고서를 내일까지 제출하세요."],
    ["출근하다", "đi làm", "저는 9시에 출근해요."],
  ],
  "Tiếng Anh ứng dụng (mẫu)": [
    ["Từ", "Nghĩa", "Ví dụ"],
    ["deadline", "hạn chót", "The deadline is next Friday."],
    ["borrow", "mượn", "Can I borrow your pen?"],
  ],
};

/* ---------------- Lưu trữ trong máy ---------------- */
let db = load();
function blank() {
  return { settings: { ...DEFAULTS }, decks: {}, progress: {}, logServer: {}, pendingP: {}, pendingL: {}, lastSync: 0 };
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (!d) return blank();
    const b = blank();
    return { ...b, ...d, settings: { ...b.settings, ...(d.settings || {}) } };
  } catch { return blank(); }
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)); }

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pad = n => String(n).padStart(2, "0");
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // ngày theo giờ máy
const todayKey = () => dkey(new Date());
function startOfToday() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }

/* ---------------- Đọc bộ thẻ ---------------- */
function hash(s) {
  let h = 5381; s = s.trim().toLowerCase();
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const cardId = (deck, front) => hash(deck) + "-" + hash(front);

const COLS = {
  front: /^(từ|tu|từ vựng|word|vocab|front|mặt trước|단어)/,
  back: /^(nghĩa|nghia|meaning|back|mặt sau|definition|뜻)/,
  example: /^(ví dụ|vi du|example|câu ví dụ|예문)/,
  script: /^(câu nghe|cau nghe|lời nghe|loi nghe|lời thoại|loi thoai|lời audio|loi audio|transcript|script|대사)/,
  note: /^(ghi chú|ghi chu|note|phiên âm|phien am)/,
  image: /^(hình|hinh|ảnh|anh|image|picture|img)/,
  audio: /^(âm thanh|am thanh|audio|sound|phát âm|phat am)/,
};
function mapColumns(first) {
  // Chuẩn hóa tiêu đề: bộ gõ tiếng Việt có thể tạo chữ có dấu theo 2 kiểu mã khác nhau
  const head = first.map(c => String(c).normalize("NFC").trim().toLowerCase().replace(/\s+/g, " "));
  const plain = h => h.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const col = {}; let found = 0;
  for (const k in COLS) { col[k] = head.findIndex(h => COLS[k].test(h) || COLS[k].test(plain(h))); if (col[k] >= 0) found++; }
  if (col.front >= 0 && found >= 2) { col.header = true; return col; }
  return { front: 0, back: 1, example: 2, note: 3, image: 4, audio: 5, script: 6, header: false };
}
function mediaUrl(url, kind) {
  if (!url) return "";
  const m = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*id=)([a-zA-Z0-9_-]+)/);
  if (!m) return url;
  return kind === "image"
    ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w1000`
    : "drive:" + m[1];   // âm thanh trên Drive: tải qua Apps Script (xem loadAudio)
}
// key: mã cố định của tab (không đổi khi đổi tên tab)
function buildDeck(name, rows, key) {
  key = String(key ?? name);
  if (!rows.length) return { key, cards: {}, order: [] };
  const col = mapColumns(rows[0]);
  const get = (r, k) => col[k] >= 0 ? String(r[col[k]] ?? "").trim() : "";
  const cards = {}, order = [];
  for (const r of col.header ? rows.slice(1) : rows) {
    const front = get(r, "front");
    if (!front) continue;
    const id = cardId(key, front);
    if (cards[id]) continue;
    cards[id] = { front, back: get(r, "back"), example: get(r, "example"), note: get(r, "note"), script: get(r, "script"),
                  image: mediaUrl(get(r, "image"), "image"), audio: mediaUrl(get(r, "audio"), "audio") };
    order.push(id);
  }
  return { key, cards, order };
}
function useDemo() {
  db.decks = {};
  for (const n in DEMO) db.decks[n] = buildDeck(n, DEMO[n]);
}

/* ---------------- Đồng bộ với Google Sheet ---------------- */
let syncing = false, pushTimer = null;
function setDot(state) {
  const d = $("syncDot");
  d.textContent = { ok: "☁", busy: "⟳", off: "☁", err: "⚠" }[state];
  d.style.color = { ok: "var(--mint-3)", busy: "var(--ink-2)", off: "var(--ink-2)", err: "var(--red)" }[state];
  d.title = { ok: "Đã đồng bộ", busy: "Đang đồng bộ…", off: "Chưa kết nối Google Sheet", err: "Lỗi đồng bộ, sẽ thử lại" }[state];
}

async function pull() {
  const res = await fetch(db.settings.apiUrl + "?t=" + Date.now());
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "Lỗi máy chủ");
  const decks = {};
  for (const d of data.decks) decks[d.name] = buildDeck(d.name, d.rows, d.id);
  db.decks = decks;
  for (const p of data.progress) {
    const local = db.progress[p.id];
    for (const k of ["due", "updated", "ease", "interval", "reps", "lapses", "S", "D", "step", "last"])
      if (p[k] !== "" && p[k] !== undefined) p[k] = +p[k]; else delete p[k];
    if (!p.state) delete p.state;
    if (!local || p.updated > local.updated) { db.progress[p.id] = p; delete db.pendingP[p.id]; }
  }
  db.logServer = {};
  for (const l of data.log) {
    const k = String(l.date).slice(0, 10) + "|" + l.deck;
    const o = db.logServer[k] || (db.logServer[k] = { new: 0, reviews: 0 });
    o.new += +l.new || 0; o.reviews += +l.reviews || 0;
  }
}

async function push(keepalive) {
  const ids = Object.keys(db.pendingP), logKeys = Object.keys(db.pendingL);
  if (!ids.length && !logKeys.length) return;
  const sentP = ids.map(id => ({ id, ...db.progress[id] })).filter(p => p.deck);
  const sentL = logKeys.map(k => { const [date, deck] = k.split("|"); return { date, deck, ...db.pendingL[k] }; });
  const inflightL = db.pendingL;
  db.pendingP = {}; db.pendingL = {}; save();
  try {
    const res = await fetch(db.settings.apiUrl, { method: "POST", body: JSON.stringify({ progress: sentP, log: sentL }), keepalive });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);
    for (const k in inflightL) addLog(db.logServer, k, inflightL[k]);
    save();
  } catch (e) {
    // Gửi lỗi: giữ lại để lần sau gửi tiếp
    ids.forEach(id => db.pendingP[id] = 1);
    for (const k in inflightL) addLog(db.pendingL, k, inflightL[k]);
    save();
    throw e;
  }
}
function addLog(target, k, v) {
  const o = target[k] || (target[k] = { new: 0, reviews: 0 });
  o.new += v.new || 0; o.reviews += v.reviews || 0;
}

async function syncAll(manual) {
  if (!db.settings.apiUrl) { setDot("off"); if (manual) go("settings"); return; }
  if (syncing) return;
  syncing = true; setDot("busy");
  try {
    await push();
    await pull();
    db.lastSync = Date.now(); save();
    setDot("ok");
    if (manual) flash("Đã đồng bộ với Google Sheet ♥", "info");
  } catch (e) {
    setDot("err");
    if (manual || !Object.keys(db.decks).length)
      flash("Không kết nối được Google Sheet. Kiểm tra lại link trong ⚙ Cài đặt và mạng internet. (" + esc(e.message) + ")", "err");
  }
  syncing = false;
  refresh();
}
function schedulePush() {
  if (!db.settings.apiUrl) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => push().then(() => setDot("ok"), () => setDot("err")), 2500);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (db.settings.apiUrl) push(true).catch(() => {}); }
  else if (Date.now() - db.lastSync > 60000) syncAll(false);
});

/* ---------------- Nhật ký học ---------------- */
function logGet(date, deck) {
  const k = date + "|" + deck, a = db.logServer[k] || {}, b = db.pendingL[k] || {};
  return { new: (a.new || 0) + (b.new || 0), reviews: (a.reviews || 0) + (b.reviews || 0) };
}
function dayTotals() { // { "2026-11-29": {new, reviews} } gộp mọi bộ thẻ
  const out = {};
  for (const src of [db.logServer, db.pendingL]) for (const k in src) {
    const date = k.split("|")[0];
    addLog(out, date, src[k]);
  }
  return out;
}

/* ---------------- Lặp lại ngắt quãng: thuật toán FSRS-5 ----------------
   FSRS (Free Spaced Repetition Scheduler) là thuật toán Anki dùng mặc định từ 2023.
   Mỗi thẻ có:
   - S (stability, độ bền): số ngày để xác suất còn nhớ giảm xuống 90%.
   - D (difficulty, độ khó): từ 1 (dễ) đến 10 (khó).
   - R (retrievability): xác suất bạn còn nhớ vào lúc ôn.
   Lịch ôn được xếp để lúc ôn, xác suất còn nhớ đúng bằng "tỉ lệ nhớ mục tiêu" (mặc định 90%).
   Tham số mặc định lấy từ FSRS-5 (open-spaced-repetition). */
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
           1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5, FACTOR = 19 / 81;
const MIN = 60000;
const LEARN_STEPS = [1 * MIN, 10 * MIN];   // từ mới: gặp lại sau 1 phút, rồi 10 phút, rồi mới sang ngày sau
const RELEARN_STEPS = [10 * MIN];          // từ bị quên: gặp lại sau 10 phút
const MAX_IVL = 36500;

const clampD = d => Math.min(10, Math.max(1, d));
const retrievability = (t, s) => Math.pow(1 + FACTOR * t / s, DECAY);
const initS = g => Math.max(W[g - 1], 0.1);
const initD = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);
function nextD(d, g) {
  const dp = d + (-W[6] * (g - 3)) * (10 - d) / 9;          // càng khó càng tăng chậm lại
  return clampD(W[7] * initD(4) + (1 - W[7]) * dp);        // kéo dần về mức trung bình
}
function recallS(d, s, r, g) {
  const hard = g === 2 ? W[15] : 1, easy = g === 4 ? W[16] : 1;
  return s * (1 + Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp((1 - r) * W[10]) - 1) * hard * easy);
}
function forgetS(d, s, r) {
  const sf = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp((1 - r) * W[14]);
  return Math.min(sf, s);
}
const shortTermS = (s, g) => s * Math.exp(W[17] * (g - 3 + W[18]));

function ivlFor(s, seed) {
  const ret = db.settings.retention || 0.9;
  let ivl = s / FACTOR * (Math.pow(ret, 1 / DECAY) - 1);
  ivl = Math.min(MAX_IVL, Math.max(1, Math.round(ivl)));
  if (ivl >= 3 && seed !== undefined) {                     // xê dịch ±5% để các từ không dồn cùng ngày
    const x = Math.sin(seed) * 10000, frac = x - Math.floor(x);
    const range = Math.max(1, Math.round(ivl * 0.05));
    ivl += Math.round((frac * 2 - 1) * range);
  }
  return Math.max(1, ivl);
}

// Đổi tiến độ cũ (SM-2) sang FSRS mà không mất gì
function migrate(p) {
  if (!p || p.state) return p;
  const q = { ...p };
  if (p.interval > 0) {
    q.state = "review"; q.S = Math.max(p.interval, 0.5);
    q.D = clampD(11 - ((p.ease || 2.5) - 1) / 0.2 * 1.2 + 2);
    q.last = (p.due || Date.now()) - p.interval * DAY;
  } else {
    q.state = "learning"; q.step = 0; q.S = initS(1); q.D = initD(1); q.last = Date.now();
  }
  return q;
}

// Tính lịch mới sau khi chấm điểm. g: 1 Quên, 2 Khó, 3 Nhớ, 4 Dễ
function schedule(p0, g, id) {
  const now = Date.now();
  const p = p0 ? { ...migrate(p0) } : { state: "new", reps: 0, lapses: 0 };
  const seed = id ? hashNum(id + ":" + (p.reps || 0)) : undefined;
  const graduate = (extra = 0) => {
    p.state = "review"; p.step = 0;
    p.interval = ivlFor(p.S, seed) + extra;
    p.due = startOfToday() + p.interval * DAY;
  };
  const stepDue = (steps) => {
    p.interval = 0;
    p.due = now + steps[Math.min(p.step, steps.length - 1)];
  };

  if (p.state === "new") {
    p.S = initS(g); p.D = initD(g); p.step = 0; p.state = "learning";
    if (g === 4) graduate();
    else if (g === 3) { p.step = 1; stepDue(LEARN_STEPS); }
    else if (g === 2) { p.interval = 0; p.due = now + (LEARN_STEPS[0] + LEARN_STEPS[1]) / 2; }
    else stepDue(LEARN_STEPS);
  } else if (p.state === "learning" || p.state === "relearning") {
    const steps = p.state === "learning" ? LEARN_STEPS : RELEARN_STEPS;
    p.S = shortTermS(p.S, g); p.D = nextD(p.D, g);
    if (g === 1) { p.step = 0; stepDue(steps); }
    else if (g === 2) { p.interval = 0; p.due = now + steps[Math.min(p.step, steps.length - 1)] * 1.5; }
    else if (g === 3) { p.step++; if (p.step >= steps.length) graduate(); else stepDue(steps); }
    else graduate(p.state === "learning" ? 1 : 0);
  } else { // review
    const t = Math.max(0, (now - (p.last || now)) / DAY);
    const r = retrievability(t, p.S);
    p.D = nextD(p.D, g);
    if (g === 1) {
      p.S = forgetS(p.D, p.S, r); p.lapses = (p.lapses || 0) + 1;
      p.state = "relearning"; p.step = 0; stepDue(RELEARN_STEPS);
    } else {
      const sH = recallS(p.D, p.S, r, 2), sG = recallS(p.D, p.S, r, 3), sE = recallS(p.D, p.S, r, 4);
      p.S = g === 2 ? sH : g === 3 ? sG : sE;
      let iH = ivlFor(sH, seed), iG = ivlFor(sG, seed), iE = ivlFor(sE, seed);
      iH = Math.min(iH, iG); iG = Math.max(iG, iH + 1); iE = Math.max(iE, iG + 1);  // Khó < Nhớ < Dễ
      p.interval = g === 2 ? iH : g === 3 ? iG : iE;
      p.due = startOfToday() + p.interval * DAY;
    }
  }
  p.S = Math.round(p.S * 1000) / 1000; p.D = Math.round(p.D * 1000) / 1000;
  p.reps = (p.reps || 0) + 1; p.last = now;
  return p;
}
function hashNum(s) { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return h; }

function fmtNext(p) {
  const ms = p.due - Date.now();
  if (p.interval === 0 || ms < DAY / 2) {
    const m = Math.max(1, Math.round(ms / MIN));
    return m < 60 ? m + " phút" : Math.round(m / 60) + " giờ";
  }
  const d = p.interval;
  if (d < 30) return d + " ngày";
  if (d < 365) return Math.round(d / 30) + " tháng";
  return (d / 365).toFixed(1) + " năm";
}
function deckQueue(name) {
  const deck = db.decks[name]; if (!deck) return { ready: [], waiting: [], newIds: [], due: 0 };
  const now = Date.now(), end = startOfToday() + DAY;
  const ready = [], waiting = [], fresh = [];
  for (const id of deck.order) {
    const p = db.progress[id];
    if (!p) fresh.push(id);
    else if (p.due <= now) ready.push(id);
    else if (p.due < end) waiting.push(id);
  }
  ready.sort((a, b) => db.progress[a].due - db.progress[b].due);
  waiting.sort((a, b) => db.progress[a].due - db.progress[b].due);
  const left = Math.max(0, db.settings.newLimit - logGet(todayKey(), deck.key).new);
  return { ready, waiting, newIds: fresh.slice(0, left), due: ready.length + waiting.length };
}

/* ---------------- Điều hướng ---------------- */
let view = "home", deckName = null;
function go(v, deck) {
  view = v; if (deck !== undefined) deckName = deck;
  ["home", "study", "settings"].forEach(x => $("v-" + x).classList.toggle("hidden", x !== v));
  if (v === "settings") fillSettings();
  if (v === "study") { current = null; sessionDone = 0; autoplayOK = true; }
  location.hash = v === "study" ? "study/" + encodeURIComponent(deckName) : v === "settings" ? "settings" : "";
  window.scrollTo(0, 0);
  refresh();
}
function refresh() {
  if (view === "home") renderHome();
  if (view === "study") renderStudy();
}
function flash(html, kind) {
  $("status").innerHTML = html ? `<div class="msg ${kind || ""}">${html}</div>` : "";
  if (kind === "info") setTimeout(() => { $("status").innerHTML = ""; }, 3000);
}

/* ---------------- Trang chủ ---------------- */
let calMonth = new Date(); calMonth.setDate(1);
function moveMonth(n) { calMonth.setMonth(calMonth.getMonth() + n); renderCalendar(); }

function studiedDays() {
  const t = dayTotals(), s = new Set();
  for (const d in t) if (t[d].new + t[d].reviews > 0) s.add(d);
  return s;
}
function streaks(days) {
  let cur = 0; const d = new Date();
  if (!days.has(dkey(d))) d.setDate(d.getDate() - 1); // chưa học hôm nay vẫn giữ chuỗi
  while (days.has(dkey(d))) { cur++; d.setDate(d.getDate() - 1); }
  let best = 0, run = 0, prev = null;
  [...days].sort().forEach(k => {
    const t = new Date(k + "T00:00:00").getTime();
    run = prev !== null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  });
  return { cur, best };
}

function renderHome() {
  $("ownerName").textContent = $("logoName").textContent = db.settings.owner || "haein";
  const days = studiedDays(), s = streaks(days), today = days.has(todayKey());
  const h = new Date().getHours();
  $("greet").textContent = today ? "Hôm nay bạn học rồi, giỏi quá! ♥"
    : h < 11 ? "Chào buổi sáng! Học vài từ nhé ✦" : h < 18 ? "Chiều rồi, học chút nha ✦" : "Tối nay học vài từ thôi cũng được ♥";
  $("streak").innerHTML = s.cur ? `<span class="h">♥</span>chuỗi ${s.cur} ngày liên tiếp` : `<span class="h">♡</span>bắt đầu chuỗi ngày học mới`;
  renderCalendar();
  renderDecks();
  renderStats();
  if (!db.settings.apiUrl && !$("status").innerHTML)
    flash('Đang xem dữ liệu mẫu. Vào <a href="#" onclick="go(\'settings\');return false">⚙ Cài đặt</a> để kết nối Google Sheet của bạn.', "info-keep");
}

function renderCalendar() {
  const days = studiedDays(), y = calMonth.getFullYear(), m = calMonth.getMonth();
  $("calTitle").textContent = `Tháng ${m + 1} / ${y}`;
  const first = (new Date(y, m, 1).getDay() + 6) % 7; // thứ 2 đứng đầu
  const n = new Date(y, m + 1, 0).getDate(), tk = todayKey(), now = Date.now();
  let html = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(d => `<div class="dow">${d}</div>`).join("");
  for (let i = 0; i < first; i++) html += '<div class="day empty"></div>';
  for (let d = 1; d <= n; d++) {
    const k = `${y}-${pad(m + 1)}-${pad(d)}`;
    const cls = ["day", days.has(k) && "done", k === tk && "today", new Date(y, m, d).getTime() > now && "future"].filter(Boolean).join(" ");
    html += `<div class="${cls}" title="${days.has(k) ? "Có học ♥" : ""}">${d}</div>`;
  }
  $("cal").innerHTML = html;
}

/* Chọn cách học ngay trên trang chủ */
const MODES = [
  ["type-word", "✎ Gõ từ", "Nhìn nghĩa / hình rồi gõ từ vựng."],
  ["type-meaning", "✎ Gõ nghĩa", "Nhìn từ rồi gõ nghĩa."],
  ["listen", "🎧 Nghe", "Nghe file âm thanh trong Sheet rồi gõ lại. Thẻ chưa có file âm thanh sẽ chuyển sang gõ từ."],
  ["flip", "↻ Lật thẻ", "Nhìn từ, tự nhớ trong đầu rồi lật thẻ."],
];
function renderModes() {
  $("modes").innerHTML = MODES.map(([k, label]) =>
    `<button class="${k === db.settings.mode ? "on" : ""}" role="radio" aria-checked="${k === db.settings.mode}" onclick="setMode('${k}')">${label}</button>`).join("");
  $("modeHint").textContent = (MODES.find(m => m[0] === db.settings.mode) || MODES[0])[2];
}
function setMode(k) { db.settings.mode = k; save(); renderModes(); renderDecks(); }

function renderDecks() {
  renderModes();
  const names = Object.keys(db.decks);
  if (!names.length) {
    $("decks").innerHTML = '<div class="hint">Chưa có bộ thẻ nào. Mỗi trang tính (tab) trong Google Sheet sẽ là một bộ thẻ.</div>';
    return;
  }
  $("decks").innerHTML = names.map(n => {
    const q = deckQueue(n), total = db.decks[n].order.length;
    const todo = q.due + q.newIds.length;
    return `<div class="deck">
      <h3>${esc(n)}</h3>
      <div class="badges"><span class="badge due">ôn ${q.due}</span><span class="badge new">mới ${q.newIds.length}</span><span class="badge">${total} từ</span>${db.settings.mode === "listen" ? `<span class="badge">🎧 ${db.decks[n].order.filter(id => db.decks[n].cards[id].audio).length}</span>` : ""}</div>
      <button class="btn ${todo ? "pink" : ""} block" onclick='go("study", ${JSON.stringify(n).replace(/'/g, "&#39;")})'>${todo ? "▶ PLAY" : "✓ Xong hôm nay"}</button>
    </div>`;
  }).join("");
}

/* ---------------- Thống kê ---------------- */
let statMode = "day";
function buckets(mode) {
  const out = [], now = new Date(); now.setHours(0, 0, 0, 0);
  if (mode === "day") {
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now); d.setDate(d.getDate() - i);
      out.push({ keys: [dkey(d)], label: String(d.getDate()), long: d.toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "numeric" }) });
    }
  } else if (mode === "week") {
    const mon = new Date(now); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7);
    for (let i = 11; i >= 0; i--) {
      const s = new Date(mon); s.setDate(s.getDate() - 7 * i);
      const keys = []; for (let j = 0; j < 7; j++) { const d = new Date(s); d.setDate(d.getDate() + j); keys.push(dkey(d)); }
      const e = new Date(s); e.setDate(e.getDate() + 6);
      out.push({ keys, label: s.getDate() + "/" + (s.getMonth() + 1), long: `Tuần ${s.getDate()}/${s.getMonth() + 1} – ${e.getDate()}/${e.getMonth() + 1}` });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const n = new Date(s.getFullYear(), s.getMonth() + 1, 0).getDate(), keys = [];
      for (let d = 1; d <= n; d++) keys.push(`${s.getFullYear()}-${pad(s.getMonth() + 1)}-${pad(d)}`);
      out.push({ keys, label: "T" + (s.getMonth() + 1), long: `Tháng ${s.getMonth() + 1}/${s.getFullYear()}` });
    }
  }
  const t = dayTotals();
  for (const b of out) { b.new = 0; b.reviews = 0; for (const k of b.keys) if (t[k]) { b.new += t[k].new; b.reviews += t[k].reviews; } b.total = b.new + b.reviews; }
  return out;
}
function niceMax(v) {
  if (v <= 5) return 5;
  const p = Math.pow(10, Math.floor(Math.log10(v))), f = v / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}
function renderStats() {
  const b = buckets(statMode), last = b[b.length - 1];
  const cur = { day: "Hôm nay", week: "Tuần này", month: "Tháng này" }[statMode];
  const max = niceMax(Math.max(...b.map(x => x.total), 1));
  let learned = 0, mastered = 0, due = 0;
  for (const n in db.decks) for (const id of db.decks[n].order) {
    const p = db.progress[id]; if (!p) continue;
    learned++; if (p.interval >= 21) mastered++; if (p.due < startOfToday() + DAY) due++;
  }
  const days = studiedDays(), s = streaks(days);

  let html = `<div class="seg">${[["day", "Ngày"], ["week", "Tuần"], ["month", "Tháng"]].map(([k, l]) =>
    `<button class="${k === statMode ? "on" : ""}" onclick="statMode='${k}';renderStats()">${l}</button>`).join("")}</div>
  <div class="tiles">
    <div class="tile"><b>${last.new}</b><span>từ mới ${cur.toLowerCase()}</span></div>
    <div class="tile"><b>${last.reviews}</b><span>lượt ôn ${cur.toLowerCase()}</span></div>
    <div class="tile"><b>${learned}</b><span>từ đã học (tổng)</span></div>
    <div class="tile"><b>${mastered}</b><span>từ đã thuộc*</span></div>
    <div class="tile"><b>${days.size}</b><span>ngày có học</span></div>
    <div class="tile"><b>${s.best}</b><span>chuỗi dài nhất</span></div>
  </div>
  <div class="chart">
    <p class="chart-title">Số từ đã học mỗi ${{ day: "ngày", week: "tuần", month: "tháng" }[statMode]} (từ mới + lượt ôn)</p>
    <div class="plot" id="plot">
      ${[1, 0.5].map(f => `<div class="grid" style="bottom:${f * 100}%"><span>${Math.round(max * f)}</span></div>`).join("")}
      ${b.map((x, i) => `<div class="col ${x.total ? "" : "zero"}" data-i="${i}"><i style="height:${x.total / max * 100}%"></i></div>`).join("")}
    </div>
    <div class="xlabels">${b.map((x, i) => `<span>${statMode === "week" && i % 2 ? "" : x.label}</span>`).join("")}</div>
  </div>
  <table>
    <thead><tr><th>Bộ thẻ</th><th class="n">Tổng</th><th class="n">Đã học</th><th class="n">Đã thuộc*</th><th class="n">Cần ôn</th></tr></thead>
    <tbody>${Object.keys(db.decks).map(n => {
      const ids = db.decks[n].order; let l = 0, ms = 0;
      ids.forEach(id => { const p = db.progress[id]; if (p) { l++; if (p.interval >= 21) ms++; } });
      return `<tr><td>${esc(n)}</td><td class="n">${ids.length}</td><td class="n">${l}</td><td class="n">${ms}</td><td class="n">${deckQueue(n).due}</td></tr>`;
    }).join("")}</tbody>
  </table>
  <p class="hint">* Đã thuộc: từ có lịch ôn cách nhau từ 21 ngày trở lên.</p>`;
  $("stats").innerHTML = html;

  // Chú thích khi rê chuột / chạm vào cột
  const plot = $("plot");
  let tip = null;
  const show = e => {
    const col = e.target.closest(".col"); if (!col) return hide();
    const x = b[+col.dataset.i];
    if (!tip) { tip = document.createElement("div"); tip.className = "tip"; plot.appendChild(tip); }
    tip.innerHTML = `<b>${esc(x.long)}</b><br>${x.total} từ · mới ${x.new} · ôn ${x.reviews}`;
    const bar = col.querySelector("i").getBoundingClientRect(), pr = plot.getBoundingClientRect();
    let left = bar.left - pr.left + bar.width / 2;
    left = Math.min(Math.max(left, 90), pr.width - 90);
    tip.style.left = left + "px"; tip.style.top = (bar.top - pr.top - 8) + "px";
  };
  const hide = () => { if (tip) { tip.remove(); tip = null; } };
  plot.addEventListener("mousemove", show);
  plot.addEventListener("click", show);
  plot.addEventListener("mouseleave", hide);
}

/* ---------------- Học ---------------- */
let current = null, revealed = false, typed = null, suggested = 3, sessionDone = 0, autoplayOK = false;

function pickNext() {
  const q = deckQueue(deckName);
  return q.ready[0] || q.newIds[0] || q.waiting[0] || null;
}
function modeOf(c) {
  const m = db.settings.mode;
  if (m === "type-word" && !c.back && !c.image) return "type-meaning";
  if (m === "type-meaning" && !c.back) return "flip";
  if (m === "listen" && !c.audio) return "type-word"; // chế độ nghe chỉ dùng file âm thanh của bạn; thẻ chưa có file thì gõ từ
  return m;
}

const norm = s => s.toLowerCase().replace(/\s+/g, " ").replace(/^[\s.,!?;:]+|[\s.,!?;:]+$/g, "");
const noMarks = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
function lcs(a, b) {
  a = [...a]; b = [...b];
  const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ t: "ok", c: a[i] }); i++; j++; }
    else if (d[i + 1][j] >= d[i][j + 1]) out.push({ t: "bad", c: a[i++] });
    else out.push({ t: "miss", c: b[j++] });
  }
  while (i < n) out.push({ t: "bad", c: a[i++] });
  while (j < m) out.push({ t: "miss", c: b[j++] });
  return out;
}
// Độ giống nhau giữa 2 chuỗi (0 → 1), dựa trên số lần sửa ký tự (Levenshtein)
function similar(a, b) {
  a = [...a]; b = [...b];
  if (!a.length || !b.length) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}
const words = s => noMarks(s).split(/[\s.,!?;:"'()~…-]+/).filter(Boolean);

/* Chấm gợi ý: hiểu ý chứ không bắt từng chữ.
   - Không gõ gì (nhớ trong đầu): không gợi ý, bạn tự chọn.
   - Đúng hết, hoặc chỉ sai dấu / hoa thường → Nhớ
   - Sai chính tả nhẹ (giống ≥ 80%) → Nhớ
   - Bỏ bớt vài từ phụ nhưng có đủ ý chính (≥ 60% số từ) → Nhớ
   - Gần đúng (giống ≥ 55%, hoặc có ≥ 35% số từ) → Khó
   - Còn lại → Quên */
// Đáp án của từng chế độ. Chế độ nghe: cả câu trong audio (cột Câu nghe → nếu trống thì Ví dụ → nếu trống thì Từ)
function answerOf(c, mode) {
  if (mode === "type-meaning") return c.back;
  if (mode === "listen") return c.script || c.example || c.front;
  return c.front;
}
// Tiếng đệm trong audio (ờ, ừm, uh…) và chú thích trong [ ] không tính khi chấm
const FILLERS = new Set(["음", "으음", "음음", "어", "엄", "아", "흠", "uh", "um", "umm", "uhm", "hmm", "er", "erm", "ah", "à", "ờ", "ừ", "ừm"]);
const dropFillers = s => s.replace(/\[[^\]]*\]/g, " ").split(/\s+/).filter(w => !FILLERS.has(w.toLowerCase().replace(/[.,!?…~]+$/, ""))).join(" ");

function check(input, answer, multi, listen) {
  if (listen) { input = dropFillers(input); answer = dropFillers(answer); }
  let options = multi ? answer.split(/[,;/]|\n/) : [answer];
  // phần trong ngoặc là tùy chọn: "(cái) bàn" chấp nhận cả "bàn"
  options = options.flatMap(o => { const n = norm(o), bare = norm(o.replace(/\([^)]*\)/g, " ")); return n === bare ? [n] : [n, bare]; }).filter(Boolean);
  if (!options.length) options = [norm(answer)];
  const t = norm(input);
  if (!t) return { grade: 0, label: "Bạn tự chấm nhé ♡", best: options[0] };

  let best = { grade: 1, label: "Chưa đúng rồi ♡", best: options[0], score: -1 };
  const consider = (grade, label, o, score) => {
    if (grade > best.grade || (grade === best.grade && score > best.score)) best = { grade, label, best: o, score };
  };
  for (const o of options) {
    const bare = x => x.replace(/['’]/g, "").replace(/[.,!?;:"()~…\-]/g, " ").replace(/\s+/g, " ").trim();
    if (t === o || bare(t) === bare(o)) return { grade: 3, label: "✦ CHÍNH XÁC! ✦", best: o };   // chỉ khác dấu câu vẫn là chính xác
    if (bare(t).replace(/ /g, "") === bare(o).replace(/ /g, "")) { consider(3, "Đúng rồi, chỉ sai khoảng cách chữ", o, 1); continue; }
    const tn = noMarks(t), on = noMarks(o);
    if (tn === on) { consider(3, "Đúng rồi, chỉ sai dấu", o, 1); continue; }
    const r = similar(tn, on);
    // So theo từng từ: bao nhiêu từ của đáp án có trong câu bạn gõ (cho phép sai chính tả nhẹ)
    // bỏ qua từ phụ rất ngắn (a, to, là…) khi đếm, trừ khi cả câu toàn từ ngắn
    const keep = ws => { const k = ws.filter(w => [...w].length > 2 || /[\uac00-\ud7af\u1100-\u11ff]/.test(w)); return k.length ? k : ws; };
    const ow = keep(words(o)), tw = keep(words(t));
    // hai từ được coi là khớp nếu: giống hệt, sai chính tả nhẹ, hoặc chỉ khác đuôi (ví dụ 보고서 / 보고서를)
    const same = (x, w) => x === w || (w.length > 2 && similar(x, w) >= 0.75) ||
      (Math.min(x.length, w.length) >= 4 && (x.startsWith(w) || w.startsWith(x)));
    const hit = ow.filter(w => tw.some(x => same(x, w))).length;
    const extra = tw.filter(x => !ow.some(w => same(x, w))).length;
    const cover = ow.length ? hit / ow.length : 0;
    const clean = tw.length ? 1 - extra / tw.length : 0;
    if (r >= 0.8) consider(3, "Đúng rồi, chỉ sai chính tả nhẹ", o, r);
    else if (ow.length >= 2 && cover >= 0.6 && clean >= 0.6) consider(3, "Đúng ý chính ✦", o, cover);
    else if (r >= 0.55 || (ow.length >= 2 && cover >= 0.35)) consider(2, "Gần đúng", o, Math.max(r, cover));
    else consider(1, "Chưa đúng rồi ♡", o, r);
  }
  return best;
}
const diffHtml = (input, answer) => lcs(norm(input), answer).map(x => `<span class="${x.t}">${esc(x.c)}</span>`).join("");

/* Hình & âm thanh */
const imgHtml = c => c.image ? `<img class="card-img" src="${esc(c.image)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : "";
function voiceFor(text) {
  const v = db.settings.voice;
  if (v !== "auto") return v;
  if (/[가-힯ᄀ-ᇿ]/.test(text)) return "ko-KR";
  if (/[぀-ヿ]/.test(text)) return "ja-JP";
  if (/[一-鿿]/.test(text)) return "zh-CN";
  return "en-US";
}
function speakTTS(text, rate = 1) {
  const lang = voiceFor(text);
  if (!lang || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = rate;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
/* File âm thanh trên Google Drive không phát trực tiếp trong trang web được (Google chặn).
   Vì vậy web nhờ Apps Script (Code.gs) đọc file rồi gửi về, sau đó lưu lại trong máy để lần sau phát ngay. */
const audioCache = new Map();
async function loadAudio(src) {
  if (!src) return null;
  if (!src.startsWith("drive:")) return src;
  if (audioCache.has(src)) return audioCache.get(src);
  const id = src.slice(6);
  const p = (async () => {
    const key = "https://audio.cache/" + id;
    const cache = window.caches ? await caches.open("vocatrain-audio") : null;
    let res = cache && await cache.match(key);
    if (!res) {
      if (!db.settings.apiUrl) return `https://drive.google.com/uc?export=download&id=${id}`;
      const r = await fetch(db.settings.apiUrl + "?audio=" + encodeURIComponent(id));
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "không đọc được file");
      const bytes = Uint8Array.from(atob(j.data), ch => ch.charCodeAt(0));
      res = new Response(new Blob([bytes], { type: j.mime || "audio/mpeg" }));
      if (cache) await cache.put(key, res.clone());
    }
    return URL.createObjectURL(await res.blob());
  })();
  audioCache.set(src, p);
  p.catch(() => audioCache.delete(src));
  return p;
}
function audioError(msg) {
  const e = $("audioErr");
  if (e) e.textContent = "⚠ Không phát được file âm thanh (" + msg + "). Kiểm tra link trong Sheet, và bạn đã cập nhật Code.gs mới chưa.";
}
// Dùng chung 1 trình phát để điện thoại cho phép tự phát
const player = new Audio();
// rate < 1 là phát chậm
async function play(rate = 1) {
  if (!current) return;
  const c = db.decks[deckName].cards[current];
  const listen = modeOf(c) === "listen";
  player.pause();
  if (!c.audio) { if (!listen) speakTTS(c.front, rate); return; }
  const forCard = current;
  try {
    const url = await loadAudio(c.audio);
    if (forCard !== current) return;          // đã sang thẻ khác
    if (player.src !== url) player.src = url;
    player.currentTime = 0; player.playbackRate = rate;
    await player.play();
  } catch (err) {
    if (err && err.name === "NotAllowedError") return; // trình duyệt chưa cho tự phát: bấm 🔊 là nghe được
    if (listen) audioError(err && err.message || "lỗi");
    else speakTTS(c.front, rate);
  }
}
const speakBtn = c => (c.audio || db.settings.voice) ? `<button class="speak" onclick="play()" title="Nghe phát âm">🔊</button>` : "";

function renderStudy() {
  const deck = db.decks[deckName];
  if (!deck) { go("home"); return; }
  $("studyTitle").textContent = (noMarks(deckName.toLowerCase()).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "deck") + ".exe";
  const fresh = !current || !deck.cards[current];
  if (fresh) { current = pickNext(); revealed = false; typed = null; }

  const q = deckQueue(deckName), left = q.due + q.newIds.length;
  const total = sessionDone + left, segs = 12, on = total ? Math.round(sessionDone / total * segs) : segs;
  $("bar").innerHTML = Array.from({ length: segs }, (_, i) => `<i class="${i < on ? "on" : ""}"></i>`).join("");
  $("count").textContent = `${sessionDone}/${total}`;

  const area = $("studyArea");
  if (!current) {
    area.innerHTML = `<div class="done-box"><div class="big">STAGE<br>CLEAR!</div><p>Xong bộ này cho hôm nay rồi ♥<br>Bạn đã học ${sessionDone} từ.</p>
      <button class="btn pink" onclick="go('home')">♥ Về trang chủ</button></div>`;
    return;
  }
  const c = deck.cards[current], p = db.progress[current], mode = modeOf(c);
  let h = `<div class="card"><div class="tag">${p ? "♻ ôn tập" : "✦ từ mới"}</div>`;
  if (mode === "type-word") {
    h += imgHtml(c);
    if (c.back) h += `<div class="prompt">${esc(c.back)}</div>`;
  } else if (mode === "listen") {
    h += `<div class="listen">
      <button class="btn pink play-big" onclick="play()" title="Nghe lại (phím Tab)">🔊<small>nghe lại</small></button>
      <button class="btn play-slow" onclick="play(0.7)" title="Nghe chậm">🐢<small>chậm</small></button>
    </div><div class="hint center" id="audioErr" style="color:var(--red)"></div>`;
  } else h += `<div class="front">${esc(c.front)} ${speakBtn(c)}</div>`;

  if (revealed) {
    h += '<div class="back">';
    if (typed !== null) {
      const multi = mode === "type-meaning", r = check(typed, answerOf(c, mode), multi, mode === "listen");
      h += `<div class="verdict">${r.label}</div>`;
      if (norm(typed)) h += `<div class="cmp">${diffHtml(typed, r.best)}</div>`;
    }
    if (mode === "type-word") h += `<div class="front">${esc(c.front)} ${speakBtn(c)}</div>`;
    else if (mode === "listen") {
      const ans = answerOf(c, mode);
      h += `<div class="meaning">${esc(ans)} ${speakBtn(c)}</div>`;
      if (ans !== c.front) h += `<div class="tag">từ vựng: <b>${esc(c.front)}</b>${c.back ? " · " + esc(c.back) : ""}</div>`;
      else if (c.back) h += `<div class="meaning">${esc(c.back)}</div>`;
      h += imgHtml(c);
    }
    else { h += imgHtml(c); if (c.back) h += `<div class="meaning">${esc(c.back)}</div>`; }
    if (c.example && !(mode === "listen" && answerOf(c, mode) === c.example)) h += `<div class="example">${esc(c.example)}</div>`;
    if (c.note) h += `<div class="note">${esc(c.note)}</div>`;
    h += "</div>";
  }
  h += "</div>";

  if (!revealed) {
    if (mode === "flip") h += '<div class="row"><button class="btn mint" onclick="reveal()">Hiện nghĩa<small>phím cách</small></button></div>';
    else h += `<div class="typein" style="margin-top:12px"><input id="typed" placeholder="${mode === "type-word" ? "gõ từ vựng..." : mode === "listen" ? "nghe rồi gõ lại..." : "gõ nghĩa..."}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></div>
      <div class="row"><button class="btn mint" onclick="reveal()">Kiểm tra<small>Enter</small></button></div>`;
  } else {
    const L = [["again", "Quên"], ["hard", "Khó"], ["good", "Nhớ"], ["easy", "Dễ"]];
    h += '<div class="row">' + L.map(([cls, name], i) =>
      `<button class="btn grade ${cls} ${typed !== null && suggested === i + 1 ? "suggest" : ""}" onclick="answer(${i + 1})">${name}<small>${fmtNext(schedule(p, i + 1, current))}</small></button>`).join("") + "</div>";
    if (typed !== null) h += suggested
      ? '<p class="hint center">Nút có con trỏ chuột là gợi ý. Nhấn Enter để chọn, hoặc bấm nút khác nếu bạn thấy chưa đúng.</p>'
      : '<p class="hint center">Bạn tự chọn mức độ nhớ của mình nhé.</p>';
  }
  const focused = document.activeElement && document.activeElement.id === "typed";
  const keep = focused ? document.activeElement.value : null;
  area.innerHTML = h;
  const inp = $("typed");
  if (inp) {
    if (keep !== null) inp.value = keep;
    inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); reveal(); } });
    if (fresh || focused) inp.focus();
    // Chế độ nghe: phím Tab trong ô gõ = nghe lại
    if (mode === "listen") inp.addEventListener("keydown", e => { if (e.key === "Tab") { e.preventDefault(); play(); } });
  }
  if (fresh && mode !== "type-word" && autoplayOK) play();
}

function reveal() {
  if (!current || revealed) return;
  autoplayOK = true;
  const c = db.decks[deckName].cards[current], mode = modeOf(c), inp = $("typed");
  if (mode !== "flip") {
    typed = inp ? inp.value : "";
    const multi = mode === "type-meaning";
    suggested = db.settings.suggest === "off" ? 0 : check(typed, answerOf(c, mode), multi, mode === "listen").grade;
  } else typed = null;
  revealed = true; renderStudy();
  if (mode === "type-word") play();
}

function answer(grade) {
  if (!current || !revealed) return;
  autoplayOK = true;
  const wasNew = !db.progress[current];
  const p = schedule(db.progress[current], grade, current);
  const dk = db.decks[deckName].key;
  p.deck = dk; p.updated = Date.now();
  db.progress[current] = p;
  db.pendingP[current] = 1;
  addLog(db.pendingL, todayKey() + "|" + dk, wasNew ? { new: 1 } : { reviews: 1 });
  sessionDone++;
  save(); schedulePush();
  current = null; renderStudy();
}

document.addEventListener("keydown", e => {
  if (view !== "study" || ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
  if (e.code === "Space" || e.key === "Enter") {
    e.preventDefault();
    if (!revealed) reveal();
    else if (typed === null) answer(3);
    else if (suggested) answer(suggested);   // không có gợi ý thì phải tự bấm nút
  }
  if (revealed && ["1", "2", "3", "4"].includes(e.key)) answer(+e.key);
});

/* ---------------- Cài đặt & sao lưu ---------------- */
function fillSettings() {
  $("ownerInput").value = db.settings.owner;
  $("apiUrl").value = db.settings.apiUrl; $("newLimit").value = db.settings.newLimit;
  $("retention").value = String(db.settings.retention);
  $("suggest").value = db.settings.suggest; $("voice").value = db.settings.voice;
}
function saveSettings() {
  const url = $("apiUrl").value.trim();
  if (url && !/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(url)) {
    flash("Link chưa đúng. Link đúng bắt đầu bằng https://script.google.com/macros/s/ và kết thúc bằng /exec", "err"); return;
  }
  const changed = url !== db.settings.apiUrl;
  db.settings.apiUrl = url;
  db.settings.owner = $("ownerInput").value.trim() || "haein";
  document.title = db.settings.owner + "'s learning journal ♥";
  db.settings.newLimit = Math.max(0, parseInt($("newLimit").value) || 0);
  db.settings.voice = $("voice").value;
  db.settings.retention = parseFloat($("retention").value) || 0.9;
  db.settings.suggest = $("suggest").value;
  if (changed) { db.decks = {}; if (!url) useDemo(); }
  save(); flash("", ""); go("home");
  if (url) syncAll(true);
}
function exportData() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type: "application/json" }));
  a.download = "voca-train-sao-luu-" + todayKey() + ".json"; a.click();
}
async function importData(e) {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text()); if (!d.progress) throw 0;
    // Đánh dấu toàn bộ tiến độ là cần gửi lên Sheet
    d.pendingP = {}; for (const id in d.progress) { d.progress[id].updated = d.progress[id].updated || Date.now(); d.pendingP[id] = 1; }
    localStorage.setItem(KEY, JSON.stringify(d)); db = load();
    flash("Đã khôi phục từ file sao lưu ♥", "info"); go("home"); syncAll(false);
  } catch { flash("File sao lưu không hợp lệ.", "err"); }
  e.target.value = "";
}

/* ---------------- Khởi động ---------------- */
document.title = (db.settings.owner || "haein") + "'s learning journal ♥";
if (!db.settings.apiUrl && !Object.keys(db.decks).length) useDemo();
const h0 = decodeURIComponent(location.hash.slice(1));
if (h0.startsWith("study/") && db.decks[h0.slice(6)]) go("study", h0.slice(6));
else if (h0 === "settings") go("settings");
else go("home");
syncAll(false);
setInterval(() => { if (view === "home" && !document.hidden) syncAll(false); }, 5 * 60000);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
