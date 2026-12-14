# CircularDebt

Web app cho nhóm bạn ghi chi tiêu, cho mượn, trả nợ qua một link chung (không cần tài khoản), có thống kê và đồ thị nợ tương tác.

## Chạy thử

1. Tạo dự án trên [Supabase](https://supabase.com), mở SQL editor và chạy `supabase/schema.sql`.
2. Lấy Project URL và anon key (Project Settings → API), rồi `cp .env.example .env` và điền hai biến `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
3. `npm install`, `npm run dev`, `npm test`.

## Triển khai lên Cloudflare Pages

Kết nối repo vào Cloudflare Pages với lệnh build `npm run build`, thư mục output `dist`, và đặt hai biến môi trường `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## Lưu ý

- Link nhóm dạng `/#/g/<mã>`. Ai có link đều xem và sửa được nhóm, không có chức năng đổi mã.
- Bảng trong Supabase bị khóa, trình duyệt chỉ gọi các hàm RPC nhận mã bí mật của nhóm.
