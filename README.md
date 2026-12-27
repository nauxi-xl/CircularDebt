# CircularDebt

Web app cho nhóm bạn ghi chi tiêu, cho mượn, trả nợ qua một link chung (không cần tài khoản), có thống kê, đồ thị nợ tương tác 3 chế độ và giải thích bù trừ 3 tầng.

## Chạy thử

1. Tạo dự án trên [Supabase](https://supabase.com), mở SQL editor và chạy `supabase/schema.sql` (hỗ trợ chạy lại an toàn trên DB cũ mà không mất dữ liệu).
2. Lấy Project URL và anon key (Project Settings → API), rồi `cp .env.example .env` và điền hai biến `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. `npm install`, `npm run dev`, `npm test`.

## Triển khai lên Cloudflare Pages

Kết nối repo vào Cloudflare Pages với lệnh build `npm run build`, thư mục output `dist`, và đặt hai biến môi trường `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## Lưu ý

- Link chỉnh sửa nhóm dạng `/#/g/<mã>`. Ai có link này đều xem và sửa được nhóm.
- Link chỉ xem nhóm dạng `/#/v/<mã-xem>` (lấy trong nút **QR nhóm** hoặc tab **Loại & thành viên**): chỉ xem đồ thị, số dư, thống kê và quét QR trả nợ, bị khóa hoàn toàn các thao tác ghi/sửa/xóa ở cả UI lẫn DB RPC.
- Bảng trong Supabase bị khóa RLS, trình duyệt chỉ gọi các hàm RPC nhận mã bí mật của nhóm.
