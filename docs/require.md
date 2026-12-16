# Yêu cầu Hệ thống — 台灣雜貨店大亨 (Tiệm Tạp Hóa Phố Đài)

## 1. Mục tiêu Sư phạm & Bản địa hoá Đài Loan
- **Chữ viết:** 100% **Phồn thể (`繁體中文`)** cho toàn bộ giao diện, bảng hiệu cửa tiệm, nhãn sản phẩm, câu thoại khách hàng, đề thi và bản tin (`雜貨店`, `便利商店`, `超市`, `飯店`, `批發市場`, `營業執照`, `收銀台`, `今日帳本`, `打烊`, `刮刮樂`, `生詞本`, `設置`, `今日任務`).
- **Song ngữ Phiên âm:** Hỗ trợ đồng thời **Hán ngữ Pinyin** và **Chú âm Đài Loan (`注音符號`)** kèm nút chuyển đổi nhanh **`注音 ON/OFF`** trên thanh HUD.
- **Phát âm & Âm thanh 3 lớp (`js/core/soundEngine.js`):**
  - `window.speechSynthesis` ưu tiên giọng Đài Loan (`zh-TW` / `Google 國語（臺灣）`).
  - Bộ tổng hợp Web Audio API không phụ thuộc file `.mp3` ngoài: nhạc nền ngũ cung C-major (~90 BPM mô phỏng Cổ tranh/Kalimba) và hiệu ứng bộ gõ gỗ/chuông (`click`, `open`, `close`, `coin`, `alert`, `correct`, `wrong`, `stamp`, `scratch`).
  - 3 thanh trượt âm lượng độc lập: `Nhạc nền`, `Hiệu ứng`, `Giọng đọc`.
- **Tiền tệ:** **Tân Đài Tệ (`NT$`)** với mức giá thực tế tiệm phố Đài (`開業紅包 +NT$1,500`, `礦泉水 NT$20`, `珍珠奶茶 NT$45`, `芭樂 NT$35`, `西瓜 NT$85`, `筆記本 NT$50`).

## 2. Luồng Trải nghiệm Từ A đến Z
### Giai đoạn 0: Khởi đầu & Tạo nhân vật Học từ vựng
1. **Chào mừng (`WelcomeModal`):** Hiển thị trên nền phố cổ `台灣老街` theo chủ đề mùa đang kích hoạt (`聖誕節` mặc định), nút **`Chơi ngay ▶`** và **`Đã có tiệm? Chơi tiếp`**.
2. **Tạo nhân vật (`創建角色`):** Xem trước nhân vật SVG trên thảm dệt cạnh **Phúc Thỏ (`福兔`)**; 3 tab **`外貌`**, **`服飾`**, **`配飾`** — chạm bất kỳ lựa chọn nào đều đọc ngay từ tiếng Hoa tương ứng qua `zh-TW` TTS; nút **`🎲 Ngẫu nhiên`** và **`Xong · ra phố`**.
3. **Lì xì Khai trương Ngày 1:** Tài khoản mới khởi đầu ở `NT$0`, `第 1 天`, `學 0 字`, `★ 3.0`. **Phúc Thỏ (`福兔`)** lì xì **`+NT$1,500` (`開業紅包`)** và dẫn ra `批發市場`.

### Giai đoạn 1: Phố Cổ 6+1 Công trình & Chủ đề Mùa
- Phố cổ cuộn ngang với mũi tên dẫn đường **`營業執照`**, thông báo ngữ cảnh phía trên và nhân vật đi bộ (`←/→`).
- Các công trình: `營業執照` (mở từ Ngày 2), `茶館` (`虎哥` bảo vệ chống trộm từ GĐ2 giá `NT$150/ngày`), tiệm chính nâng cấp qua 4 cấp (`雜貨店` → `便利商店` → `超市` → `飯店`), `批發市場`, `寵物店` (GĐ2), `機器人店` (GĐ3, +3s thu ngân), `飯店` (GĐ4).

### Giai đoạn 2: Chợ Đầu Mối (`批發市場`)
- **Ngày 1 hướng dẫn:** Bỏ qua thi giấy phép, Lão Bàng (`老闆`) + Phúc Thỏ chào `"你好！"`, chọn sẵn **8 món dễ nhất (`4 水果 + 4 飲料`)**.
- **Ngày 2+:** Chọn tối đa 5 món mới/ngày, kèm bài ôn nhanh `清倉`.
- **3 bước mỗi từ mới:** Flashcard (`生詞` + phân tích bộ thủ) → Quiz trắc nghiệm xoay vòng 4 dạng (Nhìn hình `這是什麼？`, Tiếng Việt `用中文怎麼說？`, Nghe `聽一聽，是哪個？`, Nghĩa Hán tự `是什麼意思？`; gợi ý nhẹ sau 2 lần sai) → Chọn số lượng & xem biên lãi (`1, 2, 3, 5`), rồi `補貨` & hoá đơn `批發進貨單`.

### Giai đoạn 3: Bán hàng 2 Giai đoạn (`09:00 – 18:00`)
- Kệ `熱賣`, `新貨`, tủ `冷飲` chỉ hiện **chữ Phồn thể** (không hiện phiên âm để luyện đọc mặt chữ).
- **Giai đoạn 1 (Hàng đợi tối đa 3–4 khách):** Giao từng món theo lượng từ; bấm nhầm khách phản ứng **`「不是這個。」`**; khách quen **`熟客 ♥`** gọi bằng giọng nói; hết hàng bấm **`賣完了`** để khách đổi sang món còn hàng (**`「對！對不起，我想買…」`**); bật popup ngữ pháp lần đầu (`買/賣`, `兩/二`, `賣完了`); đuổi trộm **`大喊「站住！」`**.
- **Giai đoạn 2 (`收銀台 · 「多少錢？」`):** Chọn cách đọc giá dùng `塊` kèm **Bảng tra số 1–100**; đọc đúng nhận Tip + **`「謝謝光臨！」`**, đọc sai khách bỏ đi.

### Giai đoạn 4: Nhiệm vụ Ngày, Báo Trực tiếp, Sổ cuối ngày & Lưu ổ cứng
- **Nhiệm vụ ngày (`今日任務`):** Mỗi ngày bốc ngẫu nhiên 3 nhiệm vụ từ 12 mẫu; hoàn thành 3/3 mở **`福兔開運寶箱`** nhận `+NT$200`, `+30 Uy tín`, `+1` `連勝天數` và mở khoá **`開運擺飾`** đặt trước tiệm (`+5%` Tip vĩnh viễn).
- **Báo Đài Loan (`老街日報`):** Proxy `/api/taiwan-news` lấy RSS trực tiếp + quiz đọc hiểu (`+NT$50`, `+15 Uy tín`) + nhân hệ số nhu cầu thị trường.
- **Sổ cuối ngày (`今日帳本`) & Thẻ cào (`刮刮樂`):** Bảng lãi lỗ chi tiết, 3 bậc trí nhớ SRS (`Gặp` → `Nhận ra` → `Thuộc`), thẻ cào Canvas HTML5 cùng Phúc Thỏ.
- **Lưu tự động 2 lớp:** Ghi nguyên tử ra `./local_db/jinlu_database.json` qua `/api/local-db` (debounce `500ms`) + dự phòng `IndexedDB` (`idb-keyval`).
