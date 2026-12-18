# Toán Tư Duy Studio (Lớp 1 – Lớp 5)

Ứng dụng web tĩnh (100% HTML/CSS/JS thuần + Three.js đóng gói sẵn) giúp giáo viên, phụ huynh và học sinh tương tác trực quan các bài toán đếm hình 2D & khối lập phương 3D.

## Xuất bản thành link công khai (miễn phí, ai có link cũng bấm vào dùng ngay)

File nén **`../toan-tu-duy-1-5-web.zip`** đã được đóng gói sẵn toàn bộ mã nguồn web sạch (không cần build, không cần cài Node.js).

### Cách 1: Cloudflare Pages (khuyên dùng – tốc độ nhanh tại Việt Nam, không giới hạn băng thông)
1. Đăng nhập [dash.cloudflare.com](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → chọn tab **Pages** → **Upload assets**.
2. Đặt tên project (ví dụ `toan-tu-duy-1-5`).
3. Kéo thả file `toan-tu-duy-1-5-web.zip` vào → bấm **Deploy site**.
4. Nhận link công khai dạng `https://toan-tu-duy-1-5.pages.dev` và chia sẻ cho mọi người.

### Cách 2: GitHub Pages
1. Tạo repository công khai trên GitHub và đẩy code lên nhánh `main`:
   ```bash
   git remote add origin https://github.com/<ten-tai-khoan>/toan-tu-duy-1-5.git
   git push -u origin main
   ```
2. Vào **Settings → Pages → Build and deployment**: chọn **Deploy from a branch** → `main` / `/ (root)` → **Save**.
3. Nhận link công khai `https://<ten-tai-khoan>.github.io/toan-tu-duy-1-5/`.

### Cách 3: Netlify Drop (không cần Git)
1. Mở [app.netlify.com/drop](https://app.netlify.com/drop).
2. Kéo thả file `toan-tu-duy-1-5-web.zip` (hoặc cả thư mục `toan-tu-duy-1-5`) vào vùng tải lên để nhận link công khai ngay lập tức.

## Chia sẻ trực tiếp từng khối lớp / bài học
Ứng dụng hỗ trợ gắn sẵn trạng thái trên đường dẫn và nút **🔗 Chia sẻ** trên thanh công cụ:
- `?grade=1&module=segments` — Lớp 1 • Đếm đoạn thẳng
- `?grade=3&module=cubes` — Lớp 3 • Đếm hình lập phương 3D
