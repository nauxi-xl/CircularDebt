# CircularDebt Design System

## Mode & Direction
- **Mode:** Operate (công cụ tài chính nhóm bạn, ưu tiên đọc nhanh, con số chính xác, thao tác 1 tay trên điện thoại và tổng kết rõ ràng trên máy tính).
- **Character:** Sạch, chuẩn xác, thực dụng theo tinh thần Linear / Wise — không nhí nhố, không gradient trang trí, không glow, không emoji trong nhãn giao diện.
- **Typography:** `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`, `font-variant-numeric: tabular-nums` trên toàn bộ số tiền và bảng đối chiếu. Sentence case cho toàn bộ nhãn, tiêu đề và nút.
- **Iconography:** Lucide (`lucide-react`) nét mảnh đồng nhất `16px`–`18px`, `strokeWidth={1.75}`.

## Color Tokens
- **Light:**
  - `--bg`: `#ffffff`
  - `--card`: `#f8fafc`
  - `--surface-2`: `#f1f5f9`
  - `--ink`: `#0f172a`
  - `--muted`: `#64748b`
  - `--line`: `#e2e8f0`
- **Dark:**
  - `--bg`: `#0b0f14`
  - `--card`: `#131922`
  - `--surface-2`: `#1b2430`
  - `--ink`: `#f1f5f9`
  - `--muted`: `#94a3b8`
  - `--line`: `#26303d`
- **Semantic Accents:**
  - Positive / Netting Active / Received: `--green` (`#16a34a` light, `#4ade80` dark), `--green-bg` (`#dcfce7` / `#12301f`)
  - Debt / Outgoing / Danger: `--red` (`#dc2626` light, `#f87171` dark), `--red-bg` (`#fee2e2` / `#3b1619`)
  - Warning / Overpayment / Netting Highlight: `--amber` (`#d97706` light, `#fbbf24` dark), `--amber-bg` (`#fef3c7` / `#36260d`)

## Spacing & Radii
- Bội số `4px` (`4, 8, 12, 16, 20, 24`).
- Nested radii: panel `12px` (`--r-lg`), card/control `8px` (`--r`), badge/chip `6px` (`--r-sm`).
- Tap targets tối thiểu `44px` trên di động.
