# CircularDebt: thiết kế

## Mục đích

Nhóm bạn bè cần một chỗ chung để ghi chi tiêu, khoản cho mượn và khoản trả lại. Từ đó thấy ai đã tiêu bao nhiêu và ai còn nợ ai bao nhiêu. Dùng chung qua một link, không cần tài khoản.

## Mục tiêu

- Ghi 3 loại giao dịch: chi chung (một người trả, chia cho nhiều người), cho mượn, trả nợ.
- Thống kê chi tiêu theo từng người và theo loại chi.
- Đồ thị nợ: nút là thành viên, mũi tên A→B nghĩa là "A đang nợ B x VNĐ". Đồ thị phản ánh đúng ai nợ ai thật sự, **không rút gọn qua người thứ ba** (nợ vòng A→B→C→A vẫn hiện nguyên các mũi tên).
- Dùng VNĐ, giao diện tiếng Việt, dùng được trên điện thoại.

## Không làm (non-goals)

Đăng nhập và phân quyền, nhiều loại tiền, ảnh hóa đơn, thông báo, tích hợp thanh toán, nhiều nhóm trên một màn hình quản lý.

## Điều không được xảy ra (anti-goals)

- Số dư hiển thị sai (lệch vài đồng do làm tròn). Mọi con số là số nguyên VNĐ và tổng số dư của nhóm luôn bằng 0.
- Người ngoài đoán được link nhóm. Link chứa mã ngẫu nhiên dài.
- Một người bấm nhầm là mất dữ liệu của cả nhóm.

## Ràng buộc

- CSDL: Supabase. Hosting: Cloudflare Pages (chỉ chứa file tĩnh). Cả hai do người dùng chọn.
- Không có server tự viết. Mọi tính toán nợ chạy trong trình duyệt.

## Các hướng đã cân nhắc

- **A. Server tự viết (Node và SQLite):** toàn quyền kiểm soát nhưng người dùng phải vận hành server. Không chọn.
- **B. Giao diện tĩnh và Supabase:** ít code nhất, không phải vận hành server. **Đã chọn**, người dùng chốt cùng Cloudflare Pages làm hosting.
- **C. Lưu trong trình duyệt:** mỗi người thấy một bản khác nhau, không đáp ứng "dùng chung". Loại.

## Thiết kế

**Truy cập.** Mỗi nhóm có một mã bí mật ngẫu nhiên (ít nhất 128 bit) nằm trong link, ví dụ `/g/<mã>`. Ai có mã thì xem và sửa được toàn bộ nhóm. Trang chủ chỉ có nút "Tạo nhóm mới".

**Dữ liệu.** Chỉ cần mô hình thống nhất cho cả ba loại giao dịch:
- `groups`: id, mã bí mật, tên.
- `members`: id, group, tên.
- `categories`: id, group, tên, loại cha (rỗng nếu là loại cha; chỉ 2 cấp).
- `transactions`: id, group, loại (`expense` | `loan` | `repayment`), người trả, tổng tiền (số nguyên VNĐ), loại chi (tham chiếu `categories`, chỉ với `expense`), ghi chú, ngày.
- `shares`: transaction, thành viên, số tiền phải chịu. Tổng `shares` bằng tổng tiền của giao dịch.

Cho mượn: A trả tiền, một share cho B. Trả nợ: B là người trả, một share cho A. Nhờ vậy số dư mỗi người = tổng đã trả − tổng phải chịu, tính theo một cách duy nhất.

**Bảo mật.** Trình duyệt chỉ giữ khóa public (anon) của Supabase. Bảng không cho truy cập trực tiếp. Mọi đọc ghi đi qua các hàm RPC trong Supabase, mỗi hàm nhận mã bí mật của nhóm và chỉ làm việc trong nhóm đó. Hàm kiểm tra tổng `shares` bằng tổng tiền.

**Tính nợ.** Một hàm thuần: nhận danh sách giao dịch, trả về nợ theo từng cặp người. Với mỗi giao dịch, mỗi người có phần phải chịu (và không phải người trả) nợ người trả đúng phần đó. Trả nợ và cho mượn cũng đi qua cùng quy tắc nên tự trừ vào nhau. Cộng dồn theo cặp có thứ tự (A nợ B). Nhiều khoản cùng chiều A→B gộp thành một mũi tên có tổng số tiền. Nếu cả A→B và B→A cùng tồn tại thì bù trừ trong riêng cặp đó, còn lại một mũi tên theo chiều nợ lớn hơn (chênh lệch). Hàm cũng trả được dạng không gộp: mỗi khoản nợ là một mục riêng; khi bù trừ bật, các khoản chiều nhỏ hơn trừ dần vào khoản cũ nhất của chiều lớn hơn, và tổng các mũi tên của cặp luôn bằng số chênh lệch. Hàm giữ kèm danh sách giao dịch tạo nên từng mũi tên để hiện ở bảng chi tiết. Không thực hiện bù trừ qua người thứ ba. Chia đều thì phần dư dồn cho người trả để tổng vẫn đúng.

**Màn hình.**
1. Tổng quan: danh sách thành viên với số dư, đồ thị nợ.
2. Thêm giao dịch: chọn loại, người trả, số tiền, chia đều hoặc nhập từng người.
3. Lịch sử: danh sách giao dịch, sửa, xóa (có hỏi xác nhận).
4. Thống kê: chi tiêu theo người và theo loại chi, có lọc theo tháng. Xem theo loại cha, bấm vào để xem chi tiết các loại con.
5. Quản lý loại chi: thêm, đổi tên, chọn loại cha. Khi thêm giao dịch có thể gõ loại mới ngay tại chỗ.

**Vận hành.** Build tĩnh đưa lên Cloudflare Pages. URL và anon key của Supabase đặt qua biến môi trường lúc build. Có file SQL tạo bảng và hàm RPC trong repo.

## Quyết định của mình (người dùng chưa nói, có thể đổi)

- Loại chi do người dùng tự nhập, có loại cha (ví dụ "Ăn uống" là cha của "Cà phê", "Ăn tối"). Nhóm mới tạo có danh sách loại trống, không có loại mặc định; người dùng thêm loại cha và loại con tùy ý. Giao dịch chưa gán loại vẫn hợp lệ và được gom vào "Chưa phân loại" trong thống kê. Mình giới hạn 2 cấp (cha và con) cho dễ dùng và dễ thống kê. Không xóa được loại đã có giao dịch.
- Không xóa được thành viên đã có giao dịch.
- Link lộ thì ai cũng sửa được, mình chấp nhận theo lựa chọn "một link chung". Không có chức năng đổi mã.
- Đồ thị vẽ bằng SVG, bố trí ban đầu theo vòng tròn vì nhóm bạn ít người. Đồ thị tương tác (xem mục bên dưới).

## Đồ thị tương tác

- Kéo thả nút để sắp xếp lại vị trí (chỉ lưu trên máy người xem, không lưu vào nhóm).
- Số tiền luôn hiển thị ngay trên mũi tên. Mũi tên A→B nghĩa là A đang nợ B số tiền đó.
- Hai công tắc hiển thị (lưu trên máy người xem):
  - **Chi tiết mũi tên** (mặc định tắt): tắt thì mỗi cặp người chỉ có một mũi tên gộp, đã bù trừ theo chiều nợ lớn hơn với số chênh lệch (xem "Tính nợ"). Bật thì không gộp: mỗi khoản nợ (mỗi giao dịch) là một mũi tên riêng có số tiền riêng, các mũi tên cùng cặp vẽ cong lệch nhau để không chồng lên nhau.
  - **Bù trừ**: chỉ hiện khi "Chi tiết mũi tên" đang bật (khi tắt chi tiết, công tắc này ẩn và đồ thị luôn bù trừ). Mặc định bật khi hiện. Bật thì các khoản ngược chiều trừ dần vào khoản của chiều nợ lớn hơn, khoản cũ nhất trừ trước. Khoản bị trừ hết thì biến mất, khoản bị trừ một phần thì mũi tên hiện số còn lại (số gốc xem ở bảng chi tiết). Tắt thì mỗi khoản giữ nguyên số tiền gốc, kể cả khoản ngược chiều. Cách trừ từ khoản cũ nhất là quyết định của mình.
- Bấm vào một nút: làm nổi bật các mũi tên vào và ra của người đó, mờ phần còn lại.
- Chi tiết từng khoản chỉ hiện ở bảng chi tiết (không hiện trên đồ thị). Bảng liệt kê các giao dịch tạo nên từng mũi tên của người được chọn. Bấm vào một mũi tên cũng mở bảng chi tiết của riêng mũi tên đó.
- Độ dày mũi tên theo số tiền.

## Để người làm quyết định

Framework giao diện, thư viện biểu đồ thống kê, cách đặt tên bảng, kiểu giao diện cụ thể, cách làm mới dữ liệu (tải lại hay realtime), và việc tự viết tương tác SVG hay dùng thư viện đồ thị nhỏ (miễn là kéo thả, bấm chọn, rê chuột chạy tốt trên điện thoại).

## Kiểm thử

Hàm tính nợ có test đơn vị: nhiều khoản cùng chiều gộp thành một mũi tên, hai chiều trong một cặp được bù trừ, dạng không gộp cho đúng số mũi tên theo số khoản nợ, dạng không gộp có bù trừ trừ từ khoản cũ nhất và tổng khớp với số chênh lệch, dạng không gộp không bù trừ giữ nguyên số gốc, nợ vòng A→B→C→A giữ nguyên ba mũi tên, trả nợ trừ đúng vào nợ cũ, chia đều có phần dư.
