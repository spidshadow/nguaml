// Giao diện bản tin. Mọi nội dung chèn vào DOM đều qua textContent để tránh XSS.
const $ = (s) => document.querySelector(s);
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
const card = (title, ...kids) => h("section", { class: "card" }, h("h2", {}, title), ...kids);

function idbGet(key) {
  return new Promise((res) => {
    const r = indexedDB.open("ngua-ml", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => {
      const g = r.result.transaction("kv").objectStore("kv").get(key);
      g.onsuccess = () => res(g.result || null);
      g.onerror = () => res(null);
    };
    r.onerror = () => res(null);
  });
}

function renderQuote(q) {
  const media = q.image
    ? h("img", { class: "quote-img", src: q.image, alt: "Ngựa ml", loading: "lazy" })
    : h("div", { class: "quote-fallback", "aria-hidden": "true" }, "🐴");
  return h("section", { class: "card quote-card" },
    h("div", { class: "quote-body" }, h("p", { class: "quote-text" }, q.text)),
    media,
    q.image_prompt ? h("div", { class: "quote-body" },
      h("details", { class: "prompt" }, h("summary", {}, "Prompt ảnh hôm nay"), h("p", {}, q.image_prompt))) : null);
}

function renderOnThisDay(o) {
  if (!o || !o.items || !o.items.length) return document.createDocumentFragment(); // ngày không có mục thì ẩn thẻ
  return card("Ngày này năm xưa · " + o.date_label,
    o.items.slice(0, 3).map((e) => h("div", { class: "item" },
      h("span", { class: "year" }, String(e.year)),
      h("span", { class: "title" }, e.title),
      h("div", { class: "sub" }, (e.detail ? e.detail + " " : "") + "(" + e.years_ago + " năm trước)"),
      typeof e.url === "string" && e.url.startsWith("https://")
        ? h("a", { class: "map-link", href: e.url, target: "_blank", rel: "noopener noreferrer" }, "Xem bài gốc") : null)));
}

function renderPrivate(p, briefDate) {
  if (!p) return card("Công việc sắp tới", h("p", { class: "private-empty" },
    "Chưa có dữ liệu. Vào Cài đặt & khoá thông báo, nhập mật khẩu lịch riêng một lần để app tự tải lịch."));
  const stale = p.date && p.date !== briefDate;
  const rows = [];
  p.meetings?.forEach((m) => rows.push(h("div", { class: "item" },
    h("span", { class: "time" }, m.time), h("span", { class: "title" }, m.title),
    m.place ? h("div", { class: "sub" }, "📍 " + m.place) : null,
    typeof m.url === "string" && m.url.startsWith("https://")
      ? h("a", { class: "map-link", href: m.url, target: "_blank", rel: "noopener noreferrer" }, "Mở bản đồ") : null,
    h("div", { class: "sub" }, m.source))));
  p.emails?.forEach((m) => rows.push(h("div", { class: "item" },
    h("span", { class: "tag" }, "Email"), h("span", { class: "title" }, m.subject), h("div", { class: "sub" }, m.from + " · " + m.source))));
  p.tasks?.forEach((t) => rows.push(h("div", { class: "item" },
    h("span", { class: "tag" }, "Task"), h("span", { class: "title" }, t.title), h("div", { class: "sub" }, "Hạn " + t.due + " · " + t.source))));
  return card("Công việc sắp tới",
    p.badPass ? h("div", { class: "warn" }, "Mật khẩu lịch riêng trên máy này không đúng. Vào Cài đặt & khoá thông báo để nhập lại.") : null,
    stale && !p.badPass ? h("div", { class: "warn" }, "Lịch này của ngày " + p.date.split("-").reverse().join("/") +
      ". Vào Cài đặt & khoá thông báo, nhập mật khẩu lịch riêng để app tự tải lịch mới.") : null,
    rows.length ? rows : h("p", { class: "private-empty" }, "Không có họp, email quan trọng hay task sắp tới."));
}

const CAT_ICON = { lol: "⚔️", the_thao: "⚽", manga_anime: "🎌", giai_tri: "🎬", thoi_su: "📰" };

// Khung màu theo chủ đề, dùng khi tin không có ảnh hoặc ảnh lỗi
function newsPlaceholder(catId) {
  return h("div", { class: "news-ph cat-" + catId, "aria-hidden": "true" }, CAT_ICON[catId] || "📰");
}

function newsThumb(n, catId, cls) {
  const wrap = h("div", { class: "news-media " + cls });
  const ph = newsPlaceholder(catId);
  if (typeof n.image === "string" && n.image.startsWith("https://")) {
    const img = h("img", { src: n.image, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" });
    img.addEventListener("error", () => wrap.replaceChildren(ph));
    wrap.append(img);
  } else wrap.append(ph);
  return wrap;
}

function newsItem(n, catId, hero) {
  const safeUrl = typeof n.url === "string" && n.url.startsWith("http") ? n.url : null;
  const body = h("div", { class: "news-body" },
    h("div", { class: "news-title" }, n.title),
    h("div", { class: "sub" }, n.summary || ""),
    n.source ? h("div", { class: "news-src" }, n.source) : null);
  const attrs = { class: "news-item" + (hero ? " hero" : "") };
  if (safeUrl) Object.assign(attrs, { href: safeUrl, target: "_blank", rel: "noopener noreferrer" });
  return h(safeUrl ? "a" : "div", attrs, newsThumb(n, catId, hero ? "hero-media" : "thumb-media"), body);
}

function renderNews(cats) {
  const saved = localStorage.getItem("tab");
  let current = cats.some((c) => c.id === saved) ? saved : cats[0]?.id;
  const panel = h("div", { class: "news-panel" });
  const chips = h("div", { class: "chips", role: "tablist" });
  function paint() {
    chips.replaceChildren(...cats.map((c) => h("button", {
      class: "chip" + (c.id === current ? " active" : ""), role: "tab", "aria-selected": String(c.id === current),
      onclick: () => { current = c.id; localStorage.setItem("tab", c.id); paint(); },
    }, (CAT_ICON[c.id] ? CAT_ICON[c.id] + " " : "") + c.name)));
    const c = cats.find((x) => x.id === current);
    panel.replaceChildren(...(c.items.length
      ? c.items.map((n, i) => newsItem(n, c.id, i === 0))
      : [h("p", { class: "private-empty" }, c.failed ? "Hôm nay chưa lấy được tin mục này." : "Chưa có tin phù hợp.")]));
  }
  paint();
  return h("section", { class: "card" }, h("h2", {}, "Tin sáng"), chips, panel);
}

// Lịch thi đấu: gom LCP + bóng đá (sau thêm TFT bằng một mục nữa trong mảng parts)
function footballRows(f) {
  const ms = f.matches || [];
  return ms.length
    ? ms.map((m) => h("div", { class: "item" },
        h("span", { class: "time" }, m.time),
        m.note ? h("span", { class: "tag" }, "Báo trước") : null,
        m.hot ? h("span", { class: "tag" }, "Đại chiến") : null,
        h("span", { class: "title" }, m.match),
        h("div", { class: "sub" }, [m.competition, m.note, m.postponed ? "Đã hoãn" : ""].filter(Boolean).join(" · "))))
    : [h("p", { class: "private-empty" }, f.failed
        ? "Hôm nay chưa lấy được lịch bóng đá."
        : "Từ giờ tới 8h sáng mai không có trận của Barca, Chelsea, MU hay đại chiến nào.")];
}

function renderMatches(d) {
  const lcp = d.schedule || [];
  const parts = [
    h("h3", { class: "sub-head" }, "LCP"),
    ...(lcp.length
      ? lcp.map((s) => h("div", { class: "item" }, h("span", { class: "time" }, s.time),
          h("span", { class: "title" }, s.match), s.stage ? h("div", { class: "sub" }, s.stage) : null))
      : [h("p", { class: "private-empty" }, "Hôm nay không có trận LCP trong lịch.")]),
  ];
  if (d.football) parts.push(h("h3", { class: "sub-head" }, "Bóng đá"), ...footballRows(d.football));
  return card("Lịch thi đấu", parts);
}

function render(d, priv) {
  $("#date").textContent = d.date_label;
  const app = $("#app");
  app.replaceChildren(
    renderQuote(d.quote),
    renderPrivate(priv, d.date),
    renderMatches(d),
    renderNews(d.categories || []),
    renderOnThisDay(d.on_this_day)
  );
  $("#updated").textContent = "Cập nhật: " + new Date(d.generated_at).toLocaleString("vi-VN");
}

// ---- Push ----
function b64urlToUint8(s) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
async function enablePush() {
  const btn = $("#btn-push");
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window))
      throw new Error("Trình duyệt chưa hỗ trợ push. Trên iPhone: Chia sẻ > Thêm vào MH chính, rồi mở app từ icon.");
    const key = (window.APP_CONFIG || {}).VAPID_PUBLIC_KEY || localStorage.getItem("vapid_pub");
    if (!key) throw new Error("Chưa có VAPID_PUBLIC_KEY. Vào Cài đặt để tạo khoá.");
    if ((await Notification.requestPermission()) !== "granted") throw new Error("Bạn chưa cho phép thông báo.");
    const reg = await navigator.serviceWorker.ready;
    // Luôn tạo đăng ký mới: đăng ký cũ có thể đã hết hạn phía dịch vụ push (lỗi 410).
    const old = await reg.pushManager.getSubscription();
    if (old) await old.unsubscribe().catch(() => {});
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToUint8(key) });
    localStorage.setItem("push_sub", JSON.stringify(sub));
    btn.textContent = "Đã bật. Chép mã mới ở Cài đặt vào GitHub";
  } catch (e) {
    alert(e.message);
  }
}

// Chỉ báo "Đã bật" khi trình duyệt còn giữ đúng đăng ký đã lưu; đăng ký hết hạn thì cho bật lại.
async function checkPush() {
  const btn = $("#btn-push");
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    const saved = localStorage.getItem("push_sub");
    if (sub && saved && JSON.parse(saved).endpoint === sub.endpoint && Notification.permission === "granted") {
      btn.textContent = "Đã bật. Không nhận được thì bấm để tạo mã mới";
    } else {
      if (saved) localStorage.removeItem("push_sub");
      btn.textContent = saved ? "Bật lại thông báo 8h sáng" : "Bật thông báo 8h sáng";
      btn.disabled = false;
    }
  } catch (e) { console.warn(e); }
}

// Lịch riêng mã hoá: app tự tải brief/private.enc.json, giải mã bằng mật khẩu đã lưu trên máy (Cài đặt)
const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function decryptPrivate(enc, pass) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: b64d(enc.salt), iterations: enc.iter },
    base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64d(enc.iv) }, key, b64d(enc.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function loadEncPrivate() {
  const pass = localStorage.getItem("priv_pass");
  if (!pass || !window.crypto?.subtle) return null;
  try {
    const r = await fetch("brief/private.enc.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return null;
    return await decryptPrivate(await r.json(), pass);
  } catch (e) { return { badPass: true }; }
}

async function init() {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(console.warn);
  $("#btn-push").addEventListener("click", enablePush);
  checkPush();
  try {
    const r = await fetch("brief/today.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const [brief, pushed, enc] = await Promise.all([r.json(), idbGet("private"), loadEncPrivate()]);
    let priv = pushed;
    if (enc && !enc.badPass && (!priv || (enc.date || "") >= (priv.date || ""))) priv = enc;
    if (priv && enc?.badPass) priv = { ...priv, badPass: true };
    else if (!priv && enc?.badPass) priv = { badPass: true, meetings: [] };
    render(brief, priv);
  } catch (e) {
    $("#app").replaceChildren(card("Chưa có bản tin", h("p", { class: "private-empty" },
      "Chưa tải được bản tin hôm nay. Thử mở lại khi có mạng, hoặc chạy workflow trên GitHub lần đầu.")));
  }
}
init();
