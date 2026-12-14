# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite, React, TypeScript (đã chốt trong kế hoạch triển khai `docs/superpowers/plans/2026-12-14-circular-debt.md`). Dữ liệu ở Supabase, hosting Cloudflare Pages.

## Users

Một nhóm bạn bè. Họ ghi chi tiêu chung, khoản cho mượn và khoản trả lại, dùng chung qua một link, không có tài khoản. Chủ yếu dùng trên điện thoại để ghi ngay tại chỗ; ngồi máy tính khi tổng kết để xem đồ thị nợ và thống kê.

## Product Purpose

Giúp cả nhóm thấy rõ mỗi người đã tiêu bao nhiêu và ai còn nợ ai bao nhiêu. Thành công là không ai phải hỏi "mình còn nợ bạn đó bao nhiêu nhỉ" và con số hiển thị luôn đúng.

## Positioning

Đồ thị nợ phản ánh đúng ai nợ ai thật, không rút gọn qua người thứ ba, nên nợ vòng A→B→C→A vẫn thấy nguyên. Người dùng tự chọn gộp, bù trừ hay xem từng khoản.

## Operating Context

Ghi nhanh khi vừa chi xong (điện thoại, một tay), xem lại và đối chiếu khi tổng kết (máy tính). Tiền là số nguyên VNĐ. Giao diện tiếng Việt.

## Capabilities and Constraints

Ba loại giao dịch: chi chung, cho mượn, trả nợ. Loại chi do người dùng tự nhập, tối đa hai cấp, mặc định trống. Đồ thị SVG tương tác: kéo thả nút, bấm để làm nổi bật, số tiền trên mũi tên, hai công tắc "Chi tiết mũi tên" và "Bù trừ" (công tắc bù trừ chỉ hiện khi bật chi tiết), bảng chi tiết các khoản. Có màn Tổng quan, Thêm, Lịch sử, Thống kê, Loại và thành viên. Không đăng nhập, không nhiều loại tiền, không ảnh hóa đơn, không thông báo.

## Evidence on Hand

Chưa có dữ liệu thật, logo hay nội dung mẫu. Thiết kế và kế hoạch ở `docs/superpowers/`. Không bịa số liệu hay lời chứng thực.

## Product Principles

- Con số đúng và dễ đọc đứng trên mọi thứ khác.
- Ghi một khoản chi phải nhanh, làm được bằng một tay trên điện thoại.
- Đồ thị cho thấy sự thật của khoản nợ, không làm đẹp bằng cách giấu bớt.
- Xóa hay sửa dữ liệu của cả nhóm luôn phải có xác nhận.
