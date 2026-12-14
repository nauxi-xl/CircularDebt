---
version: 1
slug: "src-screens-overview-tsx"
primary_target: "src/screens/Overview.tsx"
related_targets: []
---

# Surface brief: Tổng quan (đồ thị nợ)

Scope: màn Tổng quan của CircularDebt (src/screens/Overview.tsx), mở rộng sang các màn còn lại sau.
Mode: Operate. Audience: nhóm bạn bè, điện thoại là chính, máy tính khi tổng kết.
Job: xem ai nợ ai bao nhiêu, ghi khoản mới nhanh. Constraints: VNĐ số nguyên, tiếng Việt, không đăng nhập.
Reference bar: Splitwise, Monarch/YNAB, Wise/Revolut, Linear/Notion. Avoid: nhí nhố/game hóa, giọng ngân hàng nghiêm túc, đồ thị rối, form nhập nhiều bước.

## Direction contract

THESIS: Bản chuẩn của app chia tiền, làm đến nơi: dễ đọc số tiền, đồ thị mũi tên sạch, nhập nhanh. Từ chối cả lối "trang trọng như app ngân hàng" lẫn lối nhí nhố.
OWN-WORLD: Nền trắng, chữ gần đen #111827, một màu nhấn xanh lá #16a34a cho trạng thái dương và điều khiển đang bật; đỏ #dc2626 cho nợ. Thẻ bo góc 8px nền #f9fafb, viền mảnh #e5e7eb, phông hệ thống hỗ trợ tiếng Việt, chữ số có độ rộng cố định (tabular-nums).
STORY: Mở link, thấy ngay số dư từng người và ai nợ ai; bấm một người để xem các khoản; bấm "Thêm" để ghi một khoản chi trong vài chạm.
FIRST VIEWPORT: Điện thoại 390px: tiêu đề nhóm, thanh tab, lưới số dư 2 cột, công tắc Chi tiết mũi tên, đồ thị SVG 390x420 với số tiền trên mũi tên, dải gợi ý phía dưới; nút "Thêm" nổi ở góc dưới phải. Máy tính: đồ thị bên trái, bảng chi tiết và số dư bên phải.
FORM: category standard (canon), không theo seed; seed: a333b801bc145f03
FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
