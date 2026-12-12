// Phục vụ bản thảo JEP sau đăng nhập. File gốc trên Drive là bản build của
// jep-12-2026/manuscript-src (vỏ 2 tab + 2 khối base64 <script type="text/plain" id="d_ms|d_slides">).
// Server tách 2 khối ra 2 URL riêng (/manuscript/ms, /manuscript/slides):
// mỗi phần < 4,5 MB (giới hạn thân phản hồi của hàm Vercel), trình duyệt không phải giải base64.
import { getServerSession } from "next-auth";
import { authOptions } from "./authOptions";
import { getManuscriptHtml } from "./drive";

export const PARTS = ["ms", "slides"];

const viewers = (process.env.MANUSCRIPT_VIEWERS || "")
  .split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

// Đã đăng nhập (middleware) + nếu đặt MANUSCRIPT_VIEWERS thì chỉ admin và người trong danh sách.
export async function canView() {
  const session = await getServerSession(authOptions);
  const email = (session?.user?.email || "").toLowerCase();
  if (!email) return false;
  if (!viewers.length) return true;
  return !!session.user.isAdmin || viewers.includes(email);
}

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};

export function page(html, status = 200) {
  return new Response(html, { status, headers: HEADERS });
}

export function message(title, text, status) {
  return page(
    `<!DOCTYPE html><html lang="vi"><meta charset="utf-8"><title>${title}</title>` +
    `<body style="font-family:system-ui,Arial;max-width:560px;margin:10vh auto;color:#223771">` +
    `<h2>${title}</h2><p style="color:#5d667d">${text}</p><p><a href="/">Về trang chủ</a></p></body></html>`,
    status
  );
}

export async function loadManuscript() {
  try {
    return await getManuscriptHtml();
  } catch (e) {
    return { error: String(e?.message || e) };
  }
}

export function extractPart(html, part) {
  const re = new RegExp(`<script type="text/plain" id="d_${part}"[^>]*>([\\s\\S]*?)</script>`);
  const m = html.match(re);
  if (!m) return null;
  return Buffer.from(m[1].trim(), "base64").toString("utf8");
}

// Vỏ 2 tab: bỏ 2 khối base64, iframe trỏ thẳng tới /manuscript/<part>.
export function shell(html) {
  let s = html.replace(/<script type="text\/plain" id="d_(ms|slides)"[^>]*>[\s\S]*?<\/script>\s*/g, "");
  s = s.replace(/function blob\(k\)\{[\s\S]*?\}\}?\s*\n?(?=function show)/, "function blob(k){return '/manuscript/'+k;}\n");
  // Tab cấp trang Dashboard | Manuscript, khớp với thanh tab trong /dashboard.
  s = s.replace(/<span class="t">[^<]*<\/span>/,
    '<nav class="pt"><a href="/dashboard">Dashboard</a><a class="on" href="/manuscript" aria-current="page">Manuscript</a></nav><span class="dv"></span>');
  s = s.replace("</style>",
    ".pt{display:inline-flex;gap:2px;padding:2px;border:1px solid #d8dde3;border-radius:8px;background:#fff;margin-right:6px}" +
    ".pt a{padding:4px 12px;border-radius:6px;font-size:13px;font-weight:600;color:#5d667d;text-decoration:none}" +
    ".pt a:hover{background:#e8edf4;color:#223771}.pt a.on{background:#223771;color:#fff}" +
    ".dv{width:1px;height:22px;background:#d8dde3;margin:0 8px}</style>");
  return s;
}
