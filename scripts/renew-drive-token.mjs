// Cấp lại DRIVE_REFRESH_TOKEN khi token cũ hết hạn / bị thu hồi (Google trả "invalid_grant").
// Làm trọn gói trong 1 lệnh: mở link đăng nhập → nhận token mới → ghi .env.local → đẩy lên Vercel
// (production + preview) → deploy production. Chỉ bước đăng nhập Google là thủ công.
//
//   node --env-file=.env.local scripts/renew-drive-token.mjs            # lấy token + đẩy Vercel + deploy
//   node --env-file=.env.local scripts/renew-drive-token.mjs --no-deploy   # chỉ lấy token + ghi .env.local
//
// Redirect URI http://localhost:5555/callback phải có trong Google Cloud → OAuth client (đã cấu hình sẵn).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { google } from "googleapis";

const ROOT = process.cwd();
const ENV_FILE = path.join(ROOT, ".env.local");
const REDIRECT = "http://localhost:5555/callback";
const DEPLOY = !process.argv.includes("--no-deploy");

const CID = process.env.GOOGLE_CLIENT_ID;
const CSECRET = process.env.GOOGLE_CLIENT_SECRET;
if (!CID || !CSECRET) {
  console.error("✗ Thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET — chạy kèm: node --env-file=.env.local …");
  process.exit(1);
}

// Ghi lại DRIVE_REFRESH_TOKEN trong .env.local, giữ nguyên các dòng khác.
function writeEnvLocal(token) {
  if (!fs.existsSync(ENV_FILE)) throw new Error(".env.local không tồn tại");
  const lines = fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/);
  let found = false;
  const out = lines.map((l) => {
    if (/^DRIVE_REFRESH_TOKEN=/.test(l)) { found = true; return `DRIVE_REFRESH_TOKEN=${token}`; }
    return l;
  });
  if (!found) out.push(`DRIVE_REFRESH_TOKEN=${token}`);
  fs.writeFileSync(ENV_FILE, out.join("\n"), "utf8");
}

// Đẩy 1 biến lên Vercel: xóa bản cũ rồi thêm bản mới (giá trị qua stdin, không lộ trên dòng lệnh).
function pushVercelEnv(name, value) {
  for (const target of ["production", "preview"]) {
    try { execSync(`vercel env rm ${name} ${target} --yes`, { stdio: "ignore", shell: true }); } catch { /* chưa có thì bỏ qua */ }
    execSync(`vercel env add ${name} ${target}`, { input: value, stdio: ["pipe", "ignore", "ignore"], shell: true });
    console.log(`  ✓ Vercel ${name} [${target}]`);
  }
}

const oauth2 = new google.auth.OAuth2(CID, CSECRET, REDIRECT);
const url = oauth2.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  scope: ["https://www.googleapis.com/auth/drive"],
});

console.log("\n👉 Mở link sau trong trình duyệt, ĐĂNG NHẬP BẰNG TÀI KHOẢN thtungdl@gmail.com:\n\n" + url + "\n");

const server = http.createServer(async (req, res) => {
  if (!req.url.startsWith("/callback")) { res.end("…"); return; }
  const u = new URL(req.url, REDIRECT);
  const err = u.searchParams.get("error");
  if (err) {
    res.end("Lỗi: " + err + " — quay lại terminal.");
    console.error("✗ Google trả lỗi: " + err);
    process.exit(1);
  }
  try {
    const { tokens } = await oauth2.getToken(u.searchParams.get("code"));
    if (!tokens.refresh_token) throw new Error("Google không trả refresh_token (thử lại, link đã có prompt=consent)");
    res.end("Xong! Quay lại terminal.");
    server.close();

    writeEnvLocal(tokens.refresh_token);
    console.log("\n✓ Đã ghi DRIVE_REFRESH_TOKEN mới vào .env.local");

    if (DEPLOY) {
      console.log("\n→ Đẩy lên Vercel…");
      pushVercelEnv("DRIVE_REFRESH_TOKEN", tokens.refresh_token);
      console.log("\n→ Deploy production…");
      execSync("vercel --prod --yes", { stdio: "inherit", shell: true });
      console.log("\n✅ Hoàn tất. Mở https://nafosted-web.vercel.app → tab Báo cáo tuần để kiểm tra.");
    } else {
      console.log("\n(Bỏ qua Vercel do --no-deploy.)");
    }
    process.exit(0);
  } catch (e) {
    res.end("Lỗi: " + (e?.message || e));
    console.error("\n✗ " + (e?.message || e));
    process.exit(1);
  }
}).listen(5555, () => console.log("Đang chờ callback ở " + REDIRECT + " …"));
