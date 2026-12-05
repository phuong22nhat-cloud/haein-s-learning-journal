# VOCA TRAIN ♥ — web học từ vựng phong cách Y2K

- Mỗi **trang tính (tab)** trong Google Sheet là một **bộ thẻ** (ví dụ: "Tiếng Hàn công sở", "Tiếng Hàn thường thức", "Tiếng Anh ứng dụng").
- Thêm từ vào Sheet thì web tự cập nhật, không cần xuất hay nhập file.
- Tiến độ học tự lưu vào chính Google Sheet đó, nên học trên điện thoại hay máy tính đều chung tiến độ.
- Cài được thành ứng dụng trên điện thoại.

Các file trong thư mục này:

| File | Dùng để |
|---|---|
| `index.html`, `style.css`, `app.js` | Trang web |
| `sw.js`, `manifest.webmanifest`, `icon-192.png`, `icon-512.png` | Để cài thành ứng dụng trên điện thoại |
| `Code.gs` | Đoạn mã dán vào Google Sheet (Bước 2) |
| `README.md` | Hướng dẫn này |

Bạn làm theo 4 bước dưới đây. Chỉ cần làm **một lần**.

---

## Bước 1. Chuẩn bị Google Sheet

1. Tạo một Google Sheet mới (https://sheets.google.com).
2. Mỗi tab là một bộ thẻ. Đổi tên tab (bấm đúp vào tên tab ở dưới cùng) thành tên bộ thẻ. Bấm dấu **+** ở góc dưới bên trái để thêm tab mới.
3. Dòng 1 của **mỗi** tab là tiêu đề:

   | Từ | Nghĩa | Ví dụ | Ghi chú | Hình ảnh | Âm thanh | Câu nghe |
   |---|---|---|---|---|---|---|
   | 회의 | cuộc họp | 오늘 오후에 회의가 있어요. | danh từ | (link ảnh) | (link âm thanh) | 음, 오늘 오후에 회의 있어요. |
   | 보고서 | báo cáo | | | | | |

   - Chỉ cột **Từ** là bắt buộc. Cột nào không dùng thì để trống, hoặc xóa đi cũng được.
   - **Nghĩa** có nhiều cách viết thì ngăn cách bằng dấu phẩy, ví dụ `cuộc họp, buổi họp`. Khi gõ, bạn đúng một cách là được.
   - **Hình ảnh**: dán link ảnh, hoặc dùng công thức `=IMAGE("link ảnh")` để thấy luôn ảnh trong Sheet.
   - **Âm thanh**: dán link file .mp3. Để trống thì web dùng giọng đọc của máy (tự nhận tiếng Hàn hay tiếng Anh).
   - **Câu nghe**: chép lại nguyên câu được nói trong file âm thanh. Đây là đáp án của chế độ 🎧 Nghe. Để trống thì web dùng cột Ví dụ, Ví dụ cũng trống thì dùng cột Từ.
4. Bạn thoải mái trang trí Sheet (font, màu, cỡ chữ, độ rộng cột), đổi tên file, đổi tên tab hay đổi thứ tự cột. Tiến độ không bị ảnh hưởng. Chỉ cần **giữ nguyên chữ ở dòng tiêu đề** (Từ, Nghĩa…) để web biết cột nào là cột nào. Lưu ý: nếu sửa chính chữ ở cột **Từ** (ví dụ sửa lỗi chính tả), web sẽ coi đó là từ mới.
5. Tab có tên bắt đầu bằng dấu gạch dưới `_` sẽ bị bỏ qua. Web sẽ tự tạo 2 tab ẩn là `_tiendo` và `_nhatky` để lưu tiến độ. **Đừng xóa hay sửa 2 tab này.**

> Lần này **không cần** chia sẻ Sheet công khai. Sheet vẫn riêng tư, chỉ web của bạn đọc được qua đường link ở Bước 2.

### Lấy link hình ảnh, âm thanh
- **Ảnh trên mạng:** bấm vào ảnh, chuột phải chọn **Sao chép địa chỉ hình ảnh**.
- **File của bạn trên Google Drive:** tạo một thư mục trên Drive, chia sẻ thư mục ở chế độ **Bất kỳ ai có đường liên kết → Người xem**. Bỏ ảnh hoặc file .mp3 vào đó. Chuột phải vào file, chọn **Chia sẻ → Sao chép đường liên kết**, rồi dán vào Sheet.

---

## Bước 2. Kết nối Google Sheet (dán mã Apps Script)

Bước này tạo một "cầu nối" để web đọc từ vựng và lưu tiến độ vào Sheet. Miễn phí.

1. Trong Google Sheet, chọn menu **Tiện ích mở rộng → Apps Script** (tiếng Anh: Extensions → Apps Script). Một tab mới mở ra.
2. Xóa hết đoạn chữ có sẵn trong khung soạn thảo. Mở file `Code.gs`, sao chép **toàn bộ** nội dung và dán vào đó.
3. Bấm biểu tượng 💾 **Lưu**. Đặt tên dự án tùy ý, ví dụ "VOCA TRAIN".
4. Bấm nút xanh **Triển khai** (Deploy) ở góc trên bên phải, chọn **Tùy chọn triển khai mới** (New deployment).
5. Bấm biểu tượng bánh răng ⚙ cạnh "Chọn loại", chọn **Ứng dụng web** (Web app).
6. Điền như sau:
   - **Thực thi dưới dạng** (Execute as): **Tôi** (Me)
   - **Người có quyền truy cập** (Who has access): **Bất kỳ ai** (Anyone)
7. Bấm **Triển khai** (Deploy), rồi **Cấp quyền truy cập** (Authorize access) và chọn tài khoản Google của bạn.
8. Google sẽ hiện cảnh báo **"Google chưa xác minh ứng dụng này"**. Đây là bình thường, vì đoạn mã do chính bạn tạo. Bấm **Nâng cao** (Advanced), rồi **Đi tới VOCA TRAIN (không an toàn)**, rồi **Cho phép** (Allow).
9. Sao chép **URL ứng dụng web**. Link có dạng `https://script.google.com/macros/s/.../exec`. Đây là link kết nối, hãy giữ riêng cho mình, đừng đăng công khai.

**Về quyền truy cập Drive:** Code.gs đọc file âm thanh trên Google Drive giúp web, vì Google không cho trang web phát thẳng file Drive. Do đó khi cấp quyền, Google sẽ hỏi thêm quyền **xem file trên Google Drive**. Bạn cứ bấm **Cho phép**.

**Nếu sau này mình gửi bạn file `Code.gs` mới:** dán đè nội dung mới, bấm Lưu, rồi chọn **Triển khai → Quản lý các bản triển khai** (Manage deployments). Bấm ✏️, mục **Phiên bản** chọn **Phiên bản mới**, rồi bấm **Triển khai**. Link giữ nguyên, không cần đổi trong web.

---

## Bước 3. Đưa web lên GitHub (miễn phí)

Nếu bạn chưa có repo, làm như sau:
1. Đăng ký tài khoản ở https://github.com (**Sign up**), rồi xác nhận email.
2. Bấm **+ → New repository**. Đặt tên, ví dụ `voca-train`, chọn **Public**, rồi bấm **Create repository**.
3. Tải file **voca-train.zip** về máy, rồi giải nén. Trên Windows, chuột phải vào file và chọn **Extract All / Giải nén tất cả**. Trên Mac, bấm đúp vào file. Bạn sẽ có thư mục **voca-train** chứa 9 file.
4. Quay lại trang GitHub, bấm **uploading an existing file**. Mở thư mục **voca-train**, chọn **tất cả 9 file bên trong** (Ctrl+A trên Windows, Cmd+A trên Mac), kéo thả vào khung trên GitHub, rồi bấm **Commit changes**. Lưu ý: kéo các **file**, đừng kéo cả thư mục.
5. Vào **Settings → Pages**. Mục **Source** chọn **Deploy from a branch**, mục **Branch** chọn **main** và **/(root)**, rồi bấm **Save**.
6. Đợi 1 đến 2 phút, tải lại trang. Địa chỉ web hiện ở trên cùng, dạng `https://<tên-bạn>.github.io/voca-train/`.

**Nếu bạn đã có repo từ bản cũ:** vào repo, chọn **Add file → Upload files**, kéo thả tất cả file trong thư mục **voca-train** vào, rồi bấm **Commit changes**. File trùng tên sẽ được thay bằng bản mới.

Mở web, bấm **⚙**, dán link ở Bước 2 vào ô **Link kết nối Google Sheet**, rồi bấm **♥ Lưu**. Bộ thẻ của bạn sẽ hiện ra.

---

## Bước 4. Cài thành ứng dụng trên điện thoại

Không cần tải từ App Store hay CH Play. Bạn cài thẳng từ trình duyệt:

**iPhone (dùng Safari):**
1. Mở địa chỉ web bằng **Safari**.
2. Bấm nút **Chia sẻ** (ô vuông có mũi tên lên) ở thanh dưới.
3. Kéo xuống, chọn **Thêm vào MH chính** (Add to Home Screen), rồi bấm **Thêm**.

**Android (dùng Chrome):**
1. Mở địa chỉ web bằng **Chrome**.
2. Bấm **⋮** ở góc trên bên phải, chọn **Cài đặt ứng dụng** hoặc **Thêm vào màn hình chính**.

Biểu tượng VOCA TRAIN sẽ nằm trên màn hình chính. Mở ra là ứng dụng chạy toàn màn hình. Lần đầu mở ứng dụng, bạn vào ⚙ và dán lại link kết nối, vì trên iPhone ứng dụng và Safari lưu riêng. Tiến độ thì vẫn chung nhờ Google Sheet.

---

## Dùng hằng ngày

- **Trang chủ:** lịch ở trên đánh dấu ♥ những ngày bạn có học, dù chỉ 1 từ. Bên dưới là các bộ thẻ, mỗi bộ ghi số từ cần ôn và số từ mới hôm nay. Bấm **▶ PLAY** để học.
- **Cuối trang:** bảng thống kê. Chọn **Ngày / Tuần / Tháng** để xem số từ đã học. Chạm hoặc rê chuột vào cột để xem chi tiết.
- **Khi học:** gõ đáp án rồi nhấn Enter (hoặc bấm **Kiểm tra**). Chữ xanh là đúng, đỏ gạch là gõ sai, cam gạch dưới là còn thiếu. Web gợi ý nút chấm điểm bằng **con trỏ chuột trắng**, theo kiểu hiểu ý chứ không bắt lỗi từng chữ:
  - Đúng hết, chỉ sai dấu, hoặc sai chính tả nhẹ → **Nhớ**
  - Bỏ bớt từ phụ nhưng đủ ý chính (ví dụ gõ `make decision` cho `to make a decision`) → **Nhớ**
  - Gần đúng → **Khó**; sai hẳn → **Quên**
  - Để trống (bạn nhớ trong đầu, không gõ) → **không gợi ý**, bạn tự chọn nút.
  - Muốn tắt hẳn gợi ý: vào ⚙ → **Gợi ý chấm điểm** → Tắt.
- **Cách học** (chọn ngay trên trang chủ, phía trên các bộ thẻ):
  - **✎ Gõ từ:** nhìn nghĩa / hình rồi gõ từ vựng.
  - **✎ Gõ nghĩa:** nhìn từ rồi gõ nghĩa.
  - **🎧 Nghe:** nghe **file âm thanh bạn thêm trong cột Âm thanh** rồi gõ lại **cả câu** (đáp án lấy từ cột Câu nghe, trống thì lấy Ví dụ). Tiếng đệm như 음, 어, uh, um, ờ và chú thích trong [ ] không tính; sai dấu câu hay khoảng cách chữ vẫn được tính đúng. Bấm 🔊 (hoặc phím Tab) để nghe lại, 🐢 để nghe chậm. Thẻ chưa có file âm thanh sẽ tự chuyển sang Gõ từ. Mỗi bộ thẻ có nhãn 🎧 cho biết bao nhiêu từ đã có file nghe.
  - **↻ Lật thẻ:** nhìn từ, tự nhớ trong đầu rồi lật thẻ.
- **Thêm từ:** gõ thêm dòng vào Sheet. Web tự lấy từ mới mỗi lần mở, hoặc bạn bấm **⟳** để lấy ngay.
- **Biểu tượng ☁ trên cùng:** màu xanh là đã đồng bộ, ⚠ là chưa gửi được (ví dụ khi mất mạng). Web sẽ tự gửi lại khi có mạng.

## Thuật toán ôn tập (FSRS)

Web dùng **FSRS-5**, thuật toán mà Anki dùng mặc định từ năm 2023. Với mỗi từ, web theo dõi:
- **Độ bền trí nhớ (S):** sau bao nhiêu ngày thì khả năng bạn còn nhớ giảm xuống 90%.
- **Độ khó (D):** từ 1 đến 10. Từ hay bị quên sẽ khó dần lên, từ dễ thì ngược lại.
- **Khả năng còn nhớ (R):** tính theo số ngày kể từ lần ôn trước.

Lịch ôn được xếp để lúc bạn ôn, khả năng còn nhớ đúng bằng **tỉ lệ nhớ mục tiêu** (mặc định 90%, đổi được trong ⚙).

- **Từ mới:** gặp lại sau 1 phút, rồi 10 phút, rồi mới sang ngày sau.
- **Từ bị quên:** gặp lại sau 10 phút. Web không bắt học lại từ đầu, vì bạn vẫn còn nhớ một phần.
- **Ôn trễ mà vẫn nhớ:** web hiểu là trí nhớ bền hơn dự kiến, nên giãn lịch xa hơn.
- **Tránh dồn cục:** khoảng cách ôn được xê dịch nhẹ để các từ học cùng ngày không đến hạn cùng một ngày.

## Gặp lỗi?

| Lỗi | Cách sửa |
|---|---|
| "Không kết nối được Google Sheet" | Kiểm tra link có kết thúc bằng `/exec` không, và ở Bước 2 đã chọn **Bất kỳ ai** chưa. |
| Sửa Sheet mà web chưa đổi | Bấm ⟳. Đổi tên tab, đổi màu, đổi font đều không làm mất tiến độ. |
| Hình không hiện | Mở link ảnh trong tab mới xem có ra ảnh không. Với Drive, kiểm tra file đã chia sẻ "Bất kỳ ai có đường liên kết". |
| Web trên GitHub chưa thấy bản mới | Đợi 1 đến 2 phút, rồi đóng hẳn ứng dụng và mở lại. |
