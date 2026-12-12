// /manuscript: bản thảo JEP (tab Manuscript + tab Slides), chỉ người đã đăng nhập.
// Nội dung đọc từ Drive, không nằm trong repo công khai.
import { canView, loadManuscript, message, page, shell } from "../../lib/manuscript";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await canView())) return message("Không có quyền xem", "Bản thảo chỉ mở cho thành viên được chủ nhiệm cấp quyền.", 403);
  const r = await loadManuscript();
  if (!r) return message("Chưa có bản thảo", "Chưa tìm thấy file bản thảo trên Drive (thư mục 4. Quản lý tiến độ).", 404);
  if (r.error) return message("Lỗi đọc Drive", "Không đọc được bản thảo từ Drive: " + r.error.replace(/[<>&]/g, ""), 502);
  return page(shell(r.html));
}
