// /manuscript/ms và /manuscript/slides: từng phần bản thảo đã giải base64, chỉ người đã đăng nhập.
import { PARTS, canView, extractPart, loadManuscript, message, page } from "../../../lib/manuscript";

export const dynamic = "force-dynamic";

export async function GET(_req, { params }) {
  const part = params?.part;
  if (!PARTS.includes(part)) return message("Không tìm thấy", "Phần bản thảo không tồn tại.", 404);
  if (!(await canView())) return message("Không có quyền xem", "Bản thảo chỉ mở cho thành viên được chủ nhiệm cấp quyền.", 403);
  const r = await loadManuscript();
  if (!r) return message("Chưa có bản thảo", "Chưa tìm thấy file bản thảo trên Drive.", 404);
  if (r.error) return message("Lỗi đọc Drive", "Không đọc được bản thảo từ Drive: " + r.error.replace(/[<>&]/g, ""), 502);
  const html = extractPart(r.html, part);
  if (!html) return message("Thiếu phần", `File bản thảo không có phần "${part}".`, 404);
  return page(html);
}
