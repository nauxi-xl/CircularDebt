# Tóm tắt cập nhật CircularDebt

## Tính năng mới
- **Mã nhóm gọn & Trang chủ đa nhóm (`groupCode.ts`, `App.tsx`, `GroupQrModal.tsx`):** hỗ trợ tự đặt mã nhóm (`4–32` ký tự `a-z0-9-`) hoặc tự sinh mã 8 ký tự Base32 không nhầm lẫn (`ABCD-EFGH`), tương thích ngược 100% link 64-hex cũ; trang chủ 3 khối gồm **Vào nhóm có sẵn** (nhận mã hoặc dán link), **Nhóm gần đây** và **Tạo nhóm mới**.
- **Nhập nhanh nâng cao 100% client (`quickParse.ts`, `money.ts`, `TxForm.tsx`):** biểu thức toán `+ - * / ( )` (`45k*3 + 20k`, `300k/2`), ngày tự nhiên tiếng Việt (`hôm nay/hôm qua/hôm kia`, `dd/mm`, `dd/mm/yyyy`), chia lẻ (`An 120k Bình 80k`) & chia tỷ lệ (`An x2 Bình x1`, `2 phần`), gợi ý `@tên` / `#loại`, chip preview tương tác, và chế độ dán nhiều dòng (`Nhiều giao dịch` / `Nhiều món`).
- **Bảo mật thực dụng (`supabase/schema.sql`, `api.ts`, `Manage.tsx`, `GroupPage.tsx`):** đổi mã thu hồi link (`edit` & `view`) tức thì, cùng tùy chọn **Mã PIN bảo vệ quyền ghi** (bcrypt hash+salt ở DB RPC, chỉ khóa ghi/sửa/xóa/quản lý, mở khóa theo phiên trong `sessionStorage`).
- **Tối giản UI (`VietQrCard.tsx`, `Overview.tsx`, `DebtDetail.tsx`):** gỡ cụm nút chép nhanh trên `VietQrCard`, gom thao tác phụ ở đồ thị vào menu gọn `Thao tác`, bấm trực tiếp thẻ mũi tên để xem chi tiết.
- **Thẻ đòi nợ cá nhân kèm VietQR động (`paymentCardPng.ts`, `VietQrCard`):** xuất ảnh PNG riêng cho từng mũi tên nợ (liệt kê các khoản cấu thành + mã VietQR điền sẵn số tiền & nội dung CK trên nền trắng dễ quét) để gửi thẳng Zalo/Messenger.
- **Đồ thị nâng cao & Cắt vòng nợ (`nettingActions.ts`, `DebtGraph`, `NettingPanel`, `Overview`):** thêm chế độ **`Soi mình`** (lọc mạng lưới hình sao xoay quanh `Tôi`), **`Phát từng bước`** chạy animation dọc các vòng nợ & bước bắc cầu, nút **`Chốt xóa vòng 0đ`** triệt tiêu vòng nợ mà không làm đổi số dư ròng, và nút **`Tất toán nhiều khoản`** chốt hàng loạt.
- **VietQR động thuần client (`vietqr.ts`, `VietQrCard`):** tự giải mã EMVCo từ ảnh QR thành viên đã tải hoặc nhập tay Ngân hàng & STK, tự điền đúng số tiền & nội dung chuyển khoản (cập nhật live khi gõ số tiền trả 1 phần), kèm nút gạt `VietQR động / Ảnh QR gốc`.
- **Chia bill theo món (`itemized.ts`, `TxForm`):** nhập từng món + chọn chip người ăn, thêm `VAT / Phí ship (+)` và `Giảm giá / Voucher (−)`, hỗ trợ gạt `Phí/giảm theo tỷ lệ món | Chia đều`, lưu cột `itemized` (JSONB) để xem & sửa lại nguyên vẹn.
- **Nhập nhanh 1 dòng (`quickParse.ts`) & Nhân bản (`History`):** gõ câu tự nhiên (`"An trả lẩu 450k cho An Bình Chi"`, `"lẩu 300k trừ Minh"`) để điền nhanh hoặc lưu ngay; thêm nút `Nhân bản` ở Lịch sử tạo giao dịch mới với ngày hôm nay.
- **PWA & Xuất ảnh tổng kết PNG (`summaryPng.ts`, `sw.js`):** cài đặt ra màn hình chính, cache xem ngoại tuyến (hiện banner và khóa ghi khi mất mạng), và nút `Xuất ảnh` tạo thẻ PNG tổng kết + đồ thị nợ theo đúng theme sáng/tối.
- **3 chế độ xem nợ:** `Từng khoản gốc` | `Bù trừ từng cặp` (giữ nợ vòng) | `Tối giản toàn nhóm` (bắc cầu ít lượt chuyển nhất).
- **Giải thích bù trừ 3 tầng (`NettingPanel`):** đối chiếu `Nợ gốc → Bù trừ 2 chiều → Tối giản`, tách rõ từng vòng nợ và bước bắc cầu; bấm/rê chuột để highlight đúng cạnh trên đồ thị SVG.
- **Bảng Chi tiết khớp 100% (`DebtDetail`):** tách `+ Nợ trực tiếp`, `− Đã trả / Nợ ngược chiều`, `± Điều chỉnh bù trừ`, dòng tổng kết khớp mũi tên, xem nhanh & nhảy sang sửa giao dịch gốc.
- **An toàn trả nợ:** hiện công nợ hiện tại + nút điền nhanh, cảnh báo đỏ khi nhập ngược chiều (có nút đổi chiều), cảnh báo hổ phách khi trả dư (chọn cắt về đúng số nợ hoặc xác nhận đảo chiều nợ), cờ `Trả theo bù trừ`.
- **Tự động cắt ảnh QR (`QrCropModal`):** nhận diện khung QR bằng `jsqr` kèm viền trắng an toàn (~10%), gạt `Đã cắt QR / Ảnh gốc`, kéo chỉnh khung tay; hỗ trợ phóng to toàn màn hình & tải QR về máy.
- **Link chỉ xem (`/#/v/<viewSecret>`):** RPC `get_group_readonly` riêng, khóa hoàn toàn thao tác ghi/sửa/xóa ở cả UI lẫn DB; kèm modal **QR nhóm** (`qrcode` local) cho cả link chỉnh sửa và chỉ xem.
- **Tiện ích & Cá nhân hóa:** chọn `Tôi là ai` (gợi ý người trả, ghim số dư, lưu dấu vết `updated_by_name`), ô tiền hỗ trợ `150k`/`1.5tr`/`45k + 30k`, nút `Lưu & thêm tiếp`, `Chép tổng kết` cho Zalo/Messenger.
- **Quản lý & Khôi phục:** đổi tên nhóm, đổi tên thành viên, xác nhận trước khi xóa thành viên/loại chi, **Nhập JSON** có xem trước (`Gộp thêm` / `Ghi đè` nguyên tử).
- **Thống kê & Lọc nâng cao:** bộ lọc theo thành viên, loại giao dịch, loại chi (`Chưa phân loại`); dải KPI, stacked bar tỷ trọng và bấm loại chi xem danh sách giao dịch liên quan.

## Chỉnh sửa & Cải tiến
- **UI/UX (`DESIGN.md`, `styles.css`):** giao diện sáng/tối phong cách Linear/Wise, icon Lucide, avatar 2 ký tự phân màu, Bottom Navigation Bar trên mobile, đồ thị phân màu nợ đi (đỏ) vs nợ về (xanh), pinch-to-zoom & `Vừa khung`.
- **Database & Bảo mật nhẹ (`supabase/schema.sql`):** nâng cấp idempotent (chạy lại an toàn trên DB cũ), giới hạn độ dài chuỗi/trần số tiền/số bản ghi, băm secret khi lưu `localStorage`.
- **Kiểm thử:** mở rộng unit test lên 10 file / 37 test (`debts`, `money`, `filter`, `importJson`, `shareSummary`, `avatar`, `graphLayout`).
