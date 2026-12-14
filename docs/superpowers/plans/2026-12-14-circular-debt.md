# CircularDebt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app cho nhóm bạn ghi chi tiêu, cho mượn, trả nợ qua một link chung, có thống kê và đồ thị nợ tương tác.

**Architecture:** SPA tĩnh (Vite, React, TypeScript) gọi thẳng Supabase bằng khóa anon. Bảng khóa hết, mọi đọc ghi đi qua hàm RPC nhận mã bí mật của nhóm. Mọi tính toán nợ và thống kê là hàm thuần trong `src/lib`, có test bằng Vitest. Đồ thị là SVG tự viết.

**Tech Stack:** Vite, React, TypeScript, Vitest, `@supabase/supabase-js`, Supabase Postgres, Cloudflare Pages. Trước khi viết code dùng thư viện nào, tra tài liệu bản hiện hành bằng Context7 (Supabase `rpc`, Vitest, Vite env, Cloudflare Pages build).

**Spec:** `docs/superpowers/specs/2026-12-14-circular-debt-design.md`

## Global Constraints

- Tiền là số nguyên VNĐ ở mọi nơi (TypeScript `number` an toàn, SQL `bigint`). Không bao giờ dùng số thập phân.
- Tổng `shares` của một giao dịch bằng đúng tổng tiền của giao dịch đó, kiểm tra cả ở client và trong RPC.
- Giao diện tiếng Việt, dùng được trên điện thoại.
- Không có server tự viết. Hosting là file tĩnh trên Cloudflare Pages. URL và anon key đặt qua `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` lúc build.
- Trình duyệt không bao giờ truy cập bảng trực tiếp. Mã bí mật nhóm ít nhất 128 bit.
- Không bù trừ qua người thứ ba: nợ vòng A→B→C→A giữ nguyên ba mũi tên.
- Loại chi tối đa 2 cấp. Nhóm mới có danh sách loại và thành viên trống, không có mặc định.
- Không xóa được thành viên hoặc loại đã có giao dịch.
- Xóa giao dịch luôn hỏi xác nhận.

## Quyết định của người lập kế hoạch (ngoài spec, có thể đổi)

- Link nhóm dạng `/#/g/<mã>` (hash routing). Lý do: mã không đi vào log của server, không cần cấu hình rewrite trên Cloudflare Pages. Spec ghi `/g/<mã>` chỉ là ví dụ.
- "Chi tiêu từng cá nhân" hiện cả hai cột: đã trả (tiền người đó bỏ ra) và đã dùng (phần phải chịu), chỉ tính giao dịch `expense`.
- Chia đều: phần dư dồn cho người trả nếu người trả có trong danh sách chia, nếu không thì dồn cho người đầu danh sách.
- Dữ liệu tải lại sau mỗi thao tác ghi và khi tab được focus lại. Không dùng realtime.
- Vị trí nút đồ thị và trạng thái hai công tắc lưu ở `localStorage`, khóa theo mã nhóm.

## Review Focus

- Nhập tiền kiểu `1.500.000`, `1,500,000`, `1 500 000` phải hiểu đúng; `12.5`, `-5`, `0`, rỗng, chữ bị từ chối với thông báo (Task 2).
- Chia tùy chỉnh mà tổng khác tổng tiền: chặn gửi và nói rõ chênh bao nhiêu; RPC cũng từ chối (Task 5, 7).
- Nhóm mới chưa có thành viên hoặc giao dịch: mọi màn hình hiện trạng thái trống, đồ thị không lỗi (Task 8).
- Link có mã sai hoặc không tồn tại: hiện "Không tìm thấy nhóm", không trang trắng, không lộ gì khác (Task 6).
- Người trả cũng nằm trong danh sách chia: phần của chính họ không tạo mũi tên A→A (Task 3).
- Bấm gửi hai lần liên tiếp không tạo hai giao dịch (Task 7).
- Kéo thả trên cảm ứng không làm cuộn trang (Task 8).
- Tên rất dài và nhiều thành viên (khoảng 12 người) không làm vỡ bố cục đồ thị và danh sách (Task 8).

---

## File Structure

- `src/types.ts`: kiểu dữ liệu dùng chung.
- `src/lib/money.ts`: `parseVnd`, `formatVnd`.
- `src/lib/split.ts`: `splitEqual`.
- `src/lib/debts.ts`: `balances`, `computeArrows`.
- `src/lib/stats.ts`: `filterByMonth`, `spendByMember`, `spendByCategory`.
- `supabase/schema.sql`: bảng, khóa quyền, hàm RPC.
- `src/api.ts`: bọc các lời gọi RPC.
- `src/useGroup.ts`: hook tải và làm mới dữ liệu nhóm.
- `src/App.tsx`: định tuyến hash, trang chủ.
- `src/screens/`: `Overview.tsx`, `TxForm.tsx`, `History.tsx`, `Stats.tsx`, `Manage.tsx`.
- `src/components/DebtGraph.tsx`, `src/components/DebtDetail.tsx`.
- `README.md`: cài đặt Supabase và triển khai Cloudflare Pages.

Mỗi file test nằm cạnh file nguồn (`*.test.ts`).

---

### Task 1: Khung dự án và kiểu dữ liệu

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `.env.example`, `.gitignore`, `src/main.tsx`, `src/App.tsx` (placeholder), `src/types.ts`

**Interfaces:**
- Produces (trong `src/types.ts`, mọi task sau dùng đúng các tên này):

```ts
export type TxKind = 'expense' | 'loan' | 'repayment'
export interface Member { id: string; name: string }
export interface Category { id: string; name: string; parentId: string | null }
export interface Share { memberId: string; amount: number }
export interface Tx {
  id: string; kind: TxKind; payerId: string; amount: number
  categoryId: string | null; note: string
  date: string       // 'YYYY-MM-DD'
  createdAt: string  // ISO, dùng để xếp thứ tự "cũ nhất"
  shares: Share[]
}
export interface GroupData { name: string; members: Member[]; categories: Category[]; transactions: Tx[] }
export interface DebtEntry { txId: string; from: string; to: string; amount: number; original: number; date: string; createdAt: string }
// from nợ to. entries là các khoản tạo nên mũi tên (cho bảng chi tiết).
export interface Arrow { from: string; to: string; amount: number; entries: DebtEntry[] }
```

- [ ] **Step 1:** Tạo dự án Vite React TypeScript trong thư mục gốc, thêm `vitest` và `@supabase/supabase-js`. Script: `dev`, `build`, `test` (`vitest run`).
- [ ] **Step 2:** Viết `src/types.ts` đúng như trên; `.env.example` có `VITE_SUPABASE_URL=` và `VITE_SUPABASE_ANON_KEY=`; `.gitignore` có `node_modules`, `dist`, `.env`.
- [ ] **Step 3:** Chạy `npm run build` và `npm test`. Expected: build thành công; vitest báo "No test files found" (chấp nhận được ở bước này).
- [ ] **Step 4: Commit** `chore: scaffold vite react ts project`

---

### Task 2: Tiền tệ (`parseVnd`, `formatVnd`)

**Files:**
- Create: `src/lib/money.ts`, `src/lib/money.test.ts`

**Interfaces:**
- Produces: `parseVnd(input: string): number | null`, `formatVnd(n: number): string`

- [ ] **Step 1: Viết test lỗi** trong `money.test.ts`:
  - `parseVnd('1.500.000')`, `parseVnd('1,500,000')`, `parseVnd('1 500 000')`, `parseVnd(' 200000 ')` đều bằng đúng `1500000` / `1500000` / `1500000` / `200000`.
  - `parseVnd('12.5')`, `'-5'`, `'0'`, `''`, `'abc'`, `'1.50'` đều trả `null`.
  - `formatVnd(1500000)` sau khi đổi mọi khoảng trắng thành dấu cách thường bằng `'1.500.000 ₫'`; `formatVnd(0)` bằng `'0 ₫'`.
- [ ] **Step 2:** Chạy `npx vitest run src/lib/money.test.ts`. Expected: FAIL (chưa có module).
- [ ] **Step 3:** Cài đặt. `parseVnd`: bỏ khoảng trắng đầu cuối; chỉ chấp nhận chuỗi chữ số thuần, hoặc nhóm 3 chữ số ngăn bằng `.`, `,` hoặc dấu cách; kết quả phải là số nguyên dương. `formatVnd` dùng `Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })`.
- [ ] **Step 4:** Chạy lại. Expected: PASS.
- [ ] **Step 5: Commit** `feat: parse and format VND`

---

### Task 3: Hàm tính nợ (`balances`, `computeArrows`)

**Files:**
- Create: `src/lib/debts.ts`, `src/lib/debts.test.ts`

**Interfaces:**
- Consumes: `Tx`, `Arrow`, `DebtEntry` từ `src/types.ts`.
- Produces:
  - `balances(txs: Tx[]): Record<string, number>` : số dư = tổng đã trả − tổng phải chịu, theo `memberId`.
  - `computeArrows(txs: Tx[], opts: { detail: boolean; netting: boolean }): Arrow[]`

Quy tắc (spec mục "Tính nợ"): mỗi share có `memberId !== payerId` tạo một `DebtEntry` `{from: memberId, to: payerId}`; xếp entries theo `(date, createdAt)` tăng dần. `original` luôn là số gốc.
- `detail: false`: mỗi cặp không thứ tự một `Arrow` theo chiều nợ lớn hơn, `amount` là chênh lệch, `entries` là mọi entry của cả hai chiều; chênh bằng 0 thì không có mũi tên. `netting` bị bỏ qua.
- `detail: true, netting: false`: mỗi entry một `Arrow` (`entries` chỉ có chính nó).
- `detail: true, netting: true`: mỗi cặp, chiều nợ lớn hơn là chiều chính; tổng chiều nhỏ được trừ dần vào entry chính cũ nhất trước; entry còn lại > 0 thành `Arrow` với `amount` là số còn lại; entry chiều nhỏ không tạo mũi tên. Chênh bằng 0 thì không có mũi tên.

Dữ liệu test dùng chung (member `A`, `B`, `C`): `L1` loan payer B, shares `[{A,100}]`, date `2026-01-01`; `L2` loan payer B, shares `[{A,50}]`, date `2026-01-02`; `R1` repayment payer A, shares `[{B,40}]`, date `2026-01-03` (B trả bớt nợ cho A nên entry B→A 40 đối trọng).

- [ ] **Step 1: Viết test lỗi**, mỗi dòng là một test:
  - `balances([L1,L2,R1])` tổng các giá trị bằng 0; `A = -110`, `B = 110`.
  - gộp: `computeArrows([L1,L2],{detail:false,netting:true})` bằng một mũi tên `A→B` 150 với 2 entries.
  - bù trừ cặp: với `[L1,L2,R1]` được một mũi tên `A→B` 110 với 3 entries.
  - chênh bằng 0: loan B→A 100 cộng repayment cùng 100 thì `[]`.
  - chi tiết không bù trừ: `[L1,L2,R1]` cho 3 mũi tên: `A→B 100`, `A→B 50`, `B→A 40`.
  - chi tiết có bù trừ: `[L1,L2,R1]` cho `A→B 60` (entry `original` 100), `A→B 50`; tổng 110.
  - chi tiết có bù trừ, trừ hết một entry: sửa `R1` thành 120, được đúng một mũi tên `A→B` 30 (L1 biến mất, L2 còn 30 với `original` 50).
  - nợ vòng: ba loan `A cho B 10`, `B cho C 10`, `C cho A 10` cho đúng ba mũi tên `B→A 10`, `C→B 10`, `A→C 10` ở `detail:false`.
  - người trả nằm trong chia: expense payer A, amount 90, shares A30 B30 C30 cho `B→A 30`, `C→A 30` và không có mũi tên nào `from === to`.
- [ ] **Step 2:** Chạy `npx vitest run src/lib/debts.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Cài đặt hai hàm theo quy tắc trên. Gom theo khóa cặp đã sắp xếp (`[min,max].join('|')`).
- [ ] **Step 4:** Chạy lại. Expected: PASS, mọi test.
- [ ] **Step 5: Commit** `feat: debt arrows with merge, netting and detail modes`

---

### Task 4: Chia đều và thống kê

**Files:**
- Create: `src/lib/split.ts`, `src/lib/stats.ts`, `src/lib/split.test.ts`, `src/lib/stats.test.ts`

**Interfaces:**
- Consumes: `Tx`, `Category`, `Share`.
- Produces:
  - `splitEqual(amount: number, memberIds: string[], payerId: string): Share[]`
  - `filterByMonth(txs: Tx[], month: string | null): Tx[]` (`month` dạng `'YYYY-MM'`, `null` là tất cả)
  - `spendByMember(txs: Tx[]): { memberId: string; paid: number; used: number }[]` (chỉ `kind === 'expense'`)
  - `spendByCategory(txs: Tx[], categories: Category[]): { id: string | null; name: string; total: number; children: { id: string; name: string; total: number }[] }[]` (chỉ `expense`; tổng cha gồm cả giao dịch gán thẳng cho cha; giao dịch không loại vào `id: null`, `name: 'Chưa phân loại'`; sắp giảm dần theo `total`)

- [ ] **Step 1: Viết test lỗi:**
  - `splitEqual(100,['a','b','c'],'b')` bằng `[{a,33},{b,34},{c,33}]`; `splitEqual(100,['a','b','c'],'x')` bằng `[{a,34},{b,33},{c,33}]`; tổng luôn bằng amount.
  - `filterByMonth` giữ đúng giao dịch có `date` bắt đầu bằng `'2026-01'`; `null` giữ tất cả.
  - `spendByMember`: bỏ qua `loan` và `repayment`; `paid` cộng `amount` theo `payerId`, `used` cộng `shares`.
  - `spendByCategory`: cha "Ăn uống" có hai con "Cà phê" 30 và "Ăn tối" 70 và một giao dịch gán thẳng cha 10 cho `total` 110; giao dịch không loại 5 cho dòng "Chưa phân loại" `total` 5.
- [ ] **Step 2:** Chạy `npx vitest run src/lib`. Expected: FAIL.
- [ ] **Step 3:** Cài đặt các hàm.
- [ ] **Step 4:** Chạy lại. Expected: PASS.
- [ ] **Step 5: Commit** `feat: equal split and spending stats`

---

### Task 5: Supabase: lược đồ, RPC và API client

**Files:**
- Create: `supabase/schema.sql`, `src/api.ts`, `src/useGroup.ts`

**Interfaces:**
- Consumes: kiểu từ `src/types.ts`.
- Produces (`src/api.ts`, tất cả `async`, ném `Error` có thông điệp tiếng Việt khi RPC từ chối):
  - `createGroup(name: string): Promise<string>` (trả mã bí mật)
  - `fetchGroup(secret: string): Promise<GroupData | null>` (`null` khi mã sai)
  - `addMember(secret: string, name: string): Promise<void>`
  - `deleteMember(secret: string, memberId: string): Promise<void>`
  - `addCategory(secret: string, name: string, parentId: string | null): Promise<string>` (trả id mới)
  - `renameCategory(secret: string, id: string, name: string, parentId: string | null): Promise<void>`
  - `deleteCategory(secret: string, id: string): Promise<void>`
  - `saveTx(secret: string, tx: Omit<Tx, 'id' | 'createdAt'> & { id?: string }): Promise<void>` (có `id` thì sửa)
  - `deleteTx(secret: string, id: string): Promise<void>`
- Produces (`src/useGroup.ts`): `useGroup(secret: string): { data: GroupData | null; notFound: boolean; loading: boolean; reload: () => Promise<void> }`, tự `reload` khi cửa sổ được focus lại.

- [ ] **Step 1:** Viết `supabase/schema.sql` với bảng `groups(id, secret unique, name)`, `members`, `categories`, `transactions`, `shares` đúng mục "Dữ liệu" của spec, `amount bigint check (amount > 0)`, khóa ngoại và `on delete restrict` cho thành viên, loại. Bật RLS trên mọi bảng và không tạo policy; `revoke all` trên bảng khỏi `anon`, `authenticated`. Mã bí mật sinh trong `create_group` từ 16 byte ngẫu nhiên, dạng hex.
- [ ] **Step 2:** Viết một hàm `security definer` với `set search_path = ''` cho mỗi hàm API ở trên (`create_group`, `get_group`, `add_member`, `delete_member`, `add_category`, `rename_category`, `delete_category`, `save_transaction`, `delete_transaction`), đều nhận `p_secret` và chỉ tác động tới hàng của nhóm đó, `grant execute ... to anon`. `save_transaction` từ chối khi tổng shares khác `amount`, khi `payer` hoặc thành viên không thuộc nhóm, hoặc khi `kind <> 'expense'` mà có `category_id`. Xóa thành viên hoặc loại đang được dùng phải trả lỗi "đã có giao dịch". Loại con không được làm cha của loại khác (tối đa 2 cấp).
- [ ] **Step 3:** Chạy `schema.sql` trên một dự án Supabase thử (SQL editor). Dùng SQL editor kiểm: gọi `create_group('x')` ra một chuỗi hex 32 ký tự; `select * from groups` bằng vai trò `anon` bị từ chối hoặc rỗng.
- [ ] **Step 4:** Cài đặt `src/api.ts` bằng `supabase.rpc(...)`, đổi snake_case thành camelCase theo `types.ts`. Cài đặt `useGroup.ts`.
- [ ] **Step 5:** Kiểm tay bằng `npm run dev` với `.env` thật: gọi `createGroup` rồi `fetchGroup` từ console của trang cho kết quả đúng; `fetchGroup('sai')` trả `null`.
- [ ] **Step 6: Commit** `feat: supabase schema, rpc and api client`

---

### Task 6: Khung ứng dụng, tạo nhóm, định tuyến

**Files:**
- Modify: `src/App.tsx`, `src/main.tsx`
- Create: `src/screens/Overview.tsx` (placeholder tiêu đề)

**Interfaces:**
- Consumes: `createGroup`, `useGroup`.
- Produces: định tuyến hash `#/g/<mã>` và các tab `Tổng quan | Thêm | Lịch sử | Thống kê | Loại & thành viên` trong trang nhóm; component nhận `{ secret: string; data: GroupData; reload: () => Promise<void> }`.

- [ ] **Step 1:** Trang chủ `#/` có ô tên nhóm và nút "Tạo nhóm mới"; thành công thì chuyển sang `#/g/<mã>` và hiện nhắc "Lưu link này, ai có link đều xem và sửa được".
- [ ] **Step 2:** Trang nhóm: đang tải thì hiện "Đang tải"; `notFound` thì hiện "Không tìm thấy nhóm" kèm nút về trang chủ; có dữ liệu thì hiện thanh tab.
- [ ] **Step 3:** Chạy `npm run dev`. Expected: tạo nhóm chuyển được sang trang nhóm; sửa mã trên URL thành chuỗi bậy hiện "Không tìm thấy nhóm".
- [ ] **Step 4: Commit** `feat: app shell, group creation, hash routing`

---

### Task 7: Thành viên, loại chi, thêm giao dịch, lịch sử

**Files:**
- Create: `src/screens/Manage.tsx`, `src/screens/TxForm.tsx`, `src/screens/History.tsx`
- Modify: `src/App.tsx` (gắn các tab)

**Interfaces:**
- Consumes: `addMember`, `deleteMember`, `addCategory`, `renameCategory`, `deleteCategory`, `saveTx`, `deleteTx`, `parseVnd`, `formatVnd`, `splitEqual`.

- [ ] **Step 1:** `Manage.tsx`: thêm, xóa thành viên; thêm, đổi tên, chọn cha, xóa loại (chỉ cho chọn cha là loại đang không có cha). Lỗi từ API hiện nguyên thông điệp.
- [ ] **Step 2:** `TxForm.tsx`: chọn loại (`Chi chung`, `Cho mượn`, `Trả nợ`), người trả, số tiền (qua `parseVnd`, sai thì báo lỗi dưới ô), ngày (mặc định hôm nay), ghi chú. `Chi chung`: chọn người tham gia và chọn "Chia đều" (dùng `splitEqual`) hoặc "Nhập từng người" (hiện còn lệch bao nhiêu, chặn gửi khi tổng khác tiền); chọn loại chi từ danh sách cha/con, có ô gõ loại mới tại chỗ (gọi `addCategory`), cho phép để trống. `Cho mượn`: chọn người mượn (share duy nhất, bằng toàn bộ tiền). `Trả nợ`: chọn người nhận (share duy nhất, bằng toàn bộ tiền). Người trả và người nhận/mượn không được trùng. Nút gửi bị khóa trong lúc đang gửi. Dùng lại form để sửa khi nhận `tx` ban đầu.
- [ ] **Step 3:** `History.tsx`: danh sách giao dịch mới nhất trước (loại, người trả, số tiền, ghi chú, ngày), nút Sửa mở `TxForm`, nút Xóa hiện hộp xác nhận.
- [ ] **Step 4:** Chạy `npm run dev` và kiểm tay: tạo 3 thành viên; thêm một chi chung chia đều 100.000 cho 3 người (người trả nhận phần dư); nhập tay chia lệch, thấy bị chặn; bấm gửi hai lần nhanh chỉ tạo một giao dịch; xóa thành viên đã có giao dịch bị từ chối với thông báo; xóa giao dịch có hỏi xác nhận.
- [ ] **Step 5: Commit** `feat: members, categories, transaction form and history`

---

### Task 8: Tổng quan và đồ thị nợ tương tác

**Files:**
- Create: `src/components/DebtGraph.tsx`, `src/components/DebtDetail.tsx`
- Modify: `src/screens/Overview.tsx`

**Interfaces:**
- Consumes: `computeArrows`, `balances`, `formatVnd`, `Arrow`, `Member`, `Tx`.
- Produces: `DebtGraph` props `{ members: Member[]; arrows: Arrow[]; selected: string | null; onSelectMember: (id: string | null) => void; onSelectArrow: (a: Arrow) => void; positions: Record<string, {x:number;y:number}>; onMove: (id: string, p: {x:number;y:number}) => void }`; `DebtDetail` props `{ members: Member[]; arrows: Arrow[]; title: string }` hiện bảng các entries (ngày, người nợ, người được nợ, số tiền, số gốc nếu khác).

- [ ] **Step 1:** `Overview.tsx`: danh sách thành viên với số dư từ `balances` (dương xanh "được nợ", âm đỏ "đang nợ"); hai công tắc "Chi tiết mũi tên" và "Bù trừ" lưu `localStorage` khóa theo mã nhóm; công tắc "Bù trừ" chỉ render khi "Chi tiết mũi tên" bật; tính `arrows = computeArrows(txs, { detail, netting })`. Khi nhóm chưa có thành viên hoặc chưa có mũi tên thì hiện trạng thái trống thay vì đồ thị rỗng.
- [ ] **Step 2:** `DebtGraph.tsx`: SVG, nút ban đầu xếp theo vòng tròn, vị trí ghi đè bởi `positions`; mũi tên có đầu mũi tên hướng về người được nợ, số tiền (`formatVnd`) luôn hiện trên mũi tên, độ dày theo số tiền (giới hạn min/max); các mũi tên cùng cặp vẽ cong lệch nhau theo chỉ số để không chồng nhau; kéo thả nút bằng pointer events với `touch-action: none` trên nút và gọi `onMove`; bấm nút gọi `onSelectMember` (bấm lại bỏ chọn) và làm nổi bật mũi tên vào và ra, mờ phần còn lại; bấm mũi tên gọi `onSelectArrow`. Tên dài cắt bằng dấu ba chấm.
- [ ] **Step 3:** `DebtDetail.tsx` hiện bảng entries của người được chọn (mọi mũi tên có người đó) hoặc của riêng mũi tên được chọn; chưa chọn gì thì hiện gợi ý "Bấm vào một người hoặc mũi tên".
- [ ] **Step 4:** Chạy `npm run dev` và kiểm tay với dữ liệu: B cho A mượn 100, 50, A trả B 40. Expected: tắt chi tiết thấy một mũi tên A→B 110; bật chi tiết thấy A→B 60 và A→B 50 (bù trừ bật), tắt bù trừ thấy A→B 100, A→B 50, B→A 40; bảng chi tiết hiện số gốc 100 cho khoản còn 60; kéo thả nút giữ vị trí sau khi tải lại trang; kéo bằng cảm ứng (giả lập thiết bị trong devtools) không cuộn trang; nhóm trống không lỗi; 12 thành viên tên dài vẫn đọc được.
- [ ] **Step 5: Commit** `feat: interactive debt graph with detail panel and toggles`

---

### Task 9: Màn hình thống kê

**Files:**
- Create: `src/screens/Stats.tsx`
- Modify: `src/App.tsx` (nếu chưa gắn tab)

**Interfaces:**
- Consumes: `filterByMonth`, `spendByMember`, `spendByCategory`, `formatVnd`.

- [ ] **Step 1:** Ô chọn tháng (liệt kê các tháng có giao dịch, thêm "Tất cả"). Bảng "Theo người" (đã trả, đã dùng). Danh sách "Theo loại chi": mỗi loại cha một dòng có thanh ngang theo tỷ lệ, bấm để mở các loại con; "Chưa phân loại" nằm cùng danh sách. Trống thì hiện "Chưa có chi tiêu".
- [ ] **Step 2:** Chạy `npm run dev` và kiểm tay: tổng các dòng cha bằng tổng các giao dịch `expense` của tháng; cho mượn và trả nợ không xuất hiện trong thống kê.
- [ ] **Step 3: Commit** `feat: spending stats screen`

---

### Task 10: Triển khai và tài liệu

**Files:**
- Create: `README.md`

- [ ] **Step 1:** README mô tả: tạo dự án Supabase, chạy `supabase/schema.sql`, lấy URL và anon key; tạo `.env` từ `.env.example`; `npm run dev`, `npm test`; kết nối repo vào Cloudflare Pages với lệnh build `npm run build`, thư mục output `dist`, đặt hai biến `VITE_SUPABASE_*`.
- [ ] **Step 2:** Chạy `npm test` và `npm run build`. Expected: mọi test PASS, build thành công.
- [ ] **Step 3:** Kiểm tay bản build: `npx vite preview`, tạo nhóm và thêm giao dịch.
- [ ] **Step 4: Commit** `docs: readme with supabase and cloudflare pages setup`
