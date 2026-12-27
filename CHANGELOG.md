# Tóm tắt cập nhật CircularDebt

## Tính năng mới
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
