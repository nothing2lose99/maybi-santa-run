# Santa Gom Kẹo · MAYBI

Web minigame chạy 3 làn: né chướng ngại vật, gom kẹo, khui 1–3 hộp quà. Ưu tiên điện thoại, màn hình dọc.

Frontend: Vite, TypeScript, Three.js, Preact. Backend tham chiếu: Node.js, Express, SQLite.

## Chạy thử

Cần Node.js 22.18 trở lên.

```bash
npm install
npm run dev        # bản demo, không cần server → http://localhost:5173
```

Mở cùng địa chỉ bằng điện thoại chung Wi-Fi (Vite in sẵn địa chỉ Network) để thử vuốt.

| Lệnh | Việc |
|---|---|
| `npm run dev` | Frontend với dữ liệu giả trong localStorage |
| `npm run server` | Backend ở cổng 8787. Nếu đã có `dist/` thì phục vụ luôn cả game |
| `npm run dev:http` | Frontend gọi backend thật (chạy kèm `npm run server`) |
| `npm run build` | Bản production vào `dist/`, gọi API thật ở `/api` |
| `npm run build:demo` | Bản demo tĩnh vào `dist-demo/` |
| `npm run sheet:check` | Gửi một dòng thử sang Google Sheet |
| `npm test` | Unit test và test API |
| `npm run playtest -- 1000` | Mô phỏng 1000 lượt, báo tỷ lệ đạt 20/50/70 kẹo và số quà mỗi người trong ngày |

### Chế độ debug

Thêm `?debug=1` vào địa chỉ: xem FPS, khung hình chậm nhất, số kẹo đã sinh, tốc độ; bật bot tự chạy. Ở bản demo có thêm nút giả lập lượt 13/35/54/72 kẹo, giả lập hết hàng và reset lượt/ngày.

## Đưa bản demo lên GitHub Pages

Trong repo: **Settings → Pages → Source: GitHub Actions**. Mỗi lần push lên `main`, `.github/workflows/deploy.yml` tự test, build và đăng game.

GitHub Pages không chạy được server, nên bản này không lưu họ tên, SĐT sang Google Sheet và số lượt chơi chỉ nằm trong trình duyệt của khách.

## Nhúng vào website MAYBI

Chạy `npm run build` rồi đặt thư mục `dist/` lên hosting hoặc CDN.

**Cách 1 – iframe.** CSS và JS tách hẳn khỏi website:

```html
<iframe src="https://game.example.com/" title="Santa Gom Kẹo" allow="autoplay; vibrate; clipboard-write"
        style="width:100%;height:min(820px,92svh);border:0"></iframe>
```

Nếu iframe khác tên miền với website, Safari tách riêng hoặc chặn localStorage, nên lượt chơi có thể bị tính lại khi khách mở lại trình duyệt. Dùng tên miền con (ví dụ `game.maybi.com`) sẽ ổn định hơn.

**Cách 2 – thẻ `<div>`.** Xem đầy đủ ở `examples/embed.html`:

```html
<link rel="stylesheet" href="https://game.example.com/santa-run.css" />
<div id="santa-run" data-api="https://game.example.com/api" style="height:min(820px,92svh)"></div>
<script type="module" src="https://game.example.com/santa-run.js"></script>
```

- `data-api` là địa chỉ API. Ghi `data-api="mock"` để chạy demo.
- Nếu website và API khác tên miền, chạy server với `ALLOWED_ORIGINS=https://maybi.com`.
- CDN phải trả `Access-Control-Allow-Origin` cho file JS và font.

## Cấu hình

| File | Nội dung |
|---|---|
| `shared/game.config.ts` | **Mọi con số cân bằng**: thời lượng lượt, số lượt/ngày, mốc kẹo, tốc độ, va chạm, mật độ kẹo, huy hiệu, cụm vật cản |
| `shared/reward.config.ts` | Điều kiện nhận quà, voucher, đổi mẫu khi hết hàng, ngưỡng chống gian lận |
| `shared/voucher.config.ts` | Mã voucher 50K dùng chung |
| `shared/gifts.config.json` | 12 mẫu quà: ảnh, link, biến thể, số lượng, trọng số |
| `src/config/assets.config.ts` | Đường dẫn model 3D |
| `src/i18n/vi.ts` | Toàn bộ chữ hiển thị |

### Chỉnh độ khó

Sửa `shared/game.config.ts`, tăng `version`, rồi chạy `npm test` và `npm run playtest`.

Mục tiêu đang đặt, tính theo kết quả cao nhất trong ngày của mỗi người: **khoảng 89% được 1 quà, 10% được 2 quà, 1% được 3 quà**. `npm test` sẽ báo lỗi nếu người chơi giả lập lệch xa tỷ lệ này. Đây là mô hình giả định, không phải khách thật: sau vài ngày mở game, hãy đối chiếu với số hộp thực tế rồi chỉnh lại.

- Tỷ lệ 2 quà: `spawner.lineRate.hard` (kẹo ở đoạn khó).
- Tỷ lệ 3 quà: `phaseAt.expert` (số kẹo bắt đầu đoạn cuối dày kẹo). Rất nhạy: tăng 1 là gần như không còn ai đạt, giảm 1 là tăng mạnh.
- Vật cản dày hoặc thưa: `spawner.rowGapSec`, tính bằng giây nên vẫn đúng khi tăng tốc.
- Kẹo luôn xen kẽ: mỗi hàng chỉ có kẹo ở một làn (chuỗi `c` của cụm là các làn được phép), ưu tiên làn kề bên hàng kẹo trước.
- Số mạng mỗi lượt: `collision.lives` (đang để 3; `0` là không giới hạn).
- Hết mạng có mất kẹo của lượt không: `collision.keepCandiesOnDeath` (đang để `true`, tức là kẹo đã gom vẫn được tính; để `false` thì nhiều người sẽ không có quà nào).

Frontend và server phải được deploy cùng phiên bản config. Trình duyệt còn giữ bản cũ sẽ được mời tải lại trang và không mất lượt.

### Cách né từng vật cản

| Vật cản | Cách né |
|---|---|
| Hộp gỗ lớn, người tuyết | Đổi làn |
| Thanh chắn kẹo gậy | Trượt (lăn) bên dưới |
| Khối băng thấp | Nhảy qua |

### Logo và ảnh sản phẩm

Thả file vào thư mục, game tự nhận, không phải sửa code:

| File | Dùng cho |
|---|---|
| `src/assets/logo.png` (hoặc `.svg`, `.webp`, `.jpg`) | Logo ở màn hình bắt đầu và giữa cạnh trên màn chơi. Nên dùng nền trong suốt, màu sáng |
| `src/assets/gifts/gift-01.jpg` … `gift-12.jpg` | Ảnh 12 mẫu quà. Mã từng mẫu ở `src/assets/gifts/DANH-SACH.txt`. Nên dùng ảnh dọc 3:4, khoảng 600x800, dưới 150 KB |

Thêm ảnh xong phải chạy lại `npm run build`. Mẫu chưa có ảnh vẫn dùng tranh minh hoạ. Khi đã đủ ảnh, đổi `"image": "TODO(MAYBI)"` thành `"image": null` trong `shared/gifts.config.json` để server không còn nhắc mục này.

### Âm thanh

| File trong `src/assets/sounds/` | Khi nào phát |
|---|---|
| `play-button.mp3` | Bấm CHƠI NGAY ở màn hình bắt đầu |
| `unbox.mp3` | Bấm khui hộp |
| `gift-appear.mp3` | Quà hiện ra |

Muốn đổi tiếng thì ghi đè đúng tên file. Nhạc nền (màn bắt đầu: "Deck the Halls", trong lượt: "Jingle Bells") được tổng hợp trong `src/game/audio.ts`. Trình duyệt chặn tiếng khi khách chưa chạm màn hình, nên nhạc màn bắt đầu có thể chỉ kêu từ lần chạm đầu tiên.

### Khai báo quà

```json
{
  "id": "gift-01", "name": "Đầm voan cổ V phối bèo dáng midi", "enabled": true,
  "image": "https://…/anh.jpg", "productUrl": "https://maybi.com/products/…",
  "variants": [{ "id": "SKU-S", "label": "S", "quantity": 10 }], "quantity": null, "weight": 2
}
```

Không có biến thể thì để `variants: null` và điền `quantity`. Khi còn `TODO(MAYBI)`: ảnh dùng tranh minh hoạ, tồn kho coi như không giới hạn.

## Thay model 3D

Santa, làng tuyết, vật cản và kẹo hiện được dựng bằng code. Để thay bằng file của designer:

1. Đặt file vào `public/models/`, ví dụ `santa.glb`.
2. Ghi `url: 'models/santa.glb'` ở mục tương ứng trong `src/config/assets.config.ts`.

Yêu cầu file: 1 đơn vị bằng 1 mét, gốc toạ độ ở giữa chân, mặt trước hướng về -Z.

- **Santa:** giữ nguyên material. Clip animation đặt tên `Run`, `Jump`, `Slide`, `Hit`, `Cheer`, `Idle`, `Dead` hoặc đổi tên trong config. Nên dưới 15.000 tam giác.
- **Vật cản, kẹo, huy hiệu:** tô bằng màu material hoặc vertex color, không dùng texture. Nên dưới 1.500 tam giác mỗi món, kẹo dưới 400.

## API

Mọi request cần header `X-Device-Id` (16–64 ký tự chữ, số, gạch ngang). Lỗi trả về dạng `{ "error": "MÃ_LỖI", "details": … }`.

| Endpoint | Body | Việc |
|---|---|---|
| `GET /api/state` | | Lượt còn lại, kết quả cao nhất, hộp quà, trạng thái chốt |
| `POST /api/run/start` | `configVersion` | Trừ 1 lượt, trả `runId` và `seed` |
| `POST /api/run/finish` | `runId, candies, durationMs, inputs` | Server tự chấm lại lượt, cập nhật số hộp |
| `POST /api/box/open` | `day, index` | Chọn và lưu quà. Gọi lại trả đúng quà cũ |
| `POST /api/claim` | `day, type, name, phone, idempotencyKey, replacements?` | Chốt `gift` hoặc `voucher` |

**Chống gian lận.** Đường chạy sinh từ `seed`. Client gửi log thao tác, server chạy lại cả lượt và tự đếm kẹo. Số client báo chỉ được lưu để đối chiếu. Cách này không chặn được bot chơi thật bằng máy; nếu quà giá trị cao, nên thêm OTP cho số điện thoại.

### Biến môi trường của server

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `8787` | |
| `DB_PATH` | `data/santa-run.db` | File SQLite, chứa họ tên và SĐT khách: cần sao lưu và giới hạn quyền đọc |
| `ALLOWED_ORIGINS` | trống | Tên miền được gọi API, cách nhau bằng dấu phẩy |
| `TRUST_PROXY` | `0` | Đặt `1` khi chạy sau Nginx hoặc Cloudflare để rate-limit đúng IP |
| `VOUCHER_PROVIDER` | `fixed` | `fixed`: mọi khách nhận cùng mã trong `shared/voucher.config.ts`. `pool`: mỗi khách một mã từ bảng `voucher_pool` |
| `VOUCHER_SENDER` | trống | Trống: mã hiện ngay trên màn hình kèm nút sao chép. `fake-ok`: giả lập gửi qua kênh riêng, mã không hiện trên màn hình |
| `SHEET_WEBHOOK_URL`, `SHEET_WEBHOOK_SECRET` | trống (tắt) | Ghi lần chốt sang Google Sheet |
| `ALLOW_TODO_CONFIG` | `0` | Server từ chối chạy `NODE_ENV=production` khi còn `TODO(MAYBI)` |

`npm run server` tự đọc các biến này từ file `.env.server.local` (đã được gitignore).

Khi dùng `VOUCHER_PROVIDER=pool`, nhập các mã đã tạo trên Haravan:

```sql
INSERT INTO voucher_pool (code) VALUES ('MA-50K-001'), ('MA-50K-002');
```

### Lưu họ tên, SĐT sang Google Sheet

Khi khách chốt quà, server lưu vào SQLite trước rồi chép sang Sheet. Google lỗi thì khách không bị ảnh hưởng; server thử lại mỗi 15 giây và không tạo dòng trùng. Bản demo (`npm run dev`, `build:demo`) không ghi sang Sheet.

1. Trong Google Sheet, mở **Tiện ích mở rộng → Apps Script**, dán toàn bộ `integrations/google-sheet.gs` và lưu.
2. Chọn hàm `caiDat`, bấm **Chạy**, cấp quyền. Nhật ký thực thi in ra `SHEET_WEBHOOK_SECRET=…`.
3. **Triển khai → Tuỳ chọn triển khai mới → Ứng dụng web**. Thực thi bằng tên: **Tôi**. Người có quyền truy cập: **Bất kỳ ai**. Sao chép link kết thúc bằng `/exec`.
4. Điền hai giá trị vào `.env.server.local`, chạy `npm run sheet:check`, rồi khởi động lại `npm run server`.

Lưu ý:

- Sửa script xong phải vào **Quản lý các tuỳ chọn triển khai → Chỉnh sửa → Phiên bản mới**. Cách này giữ nguyên link.
- Trong Sheet, không đổi tên trang `Khách chốt quà` và không đổi thứ tự 7 cột đầu. Ghi chú thêm từ cột H.
- Sheet chứa dữ liệu cá nhân của khách: chỉ chia sẻ cho người cần xử lý, không bật "bất kỳ ai có link".
- Mã voucher không được ghi sang Sheet, chỉ có trạng thái gửi.

### Phần còn là stub

- `VoucherSender` trong `server/vouchers.ts`: chỉ cần khi muốn gửi mã qua SMS, Zalo ZNS hoặc email thay vì hiện trên màn hình.
- `OrderMatcher` trong `server/order-matcher.ts`: đã có logic gắn quà theo SĐT và tránh cấp lặp, chưa nối webhook Haravan.

## Hiệu năng

- Luật chơi chạy cố định 60 lần/giây, hình nội suy theo tần số màn hình (60/90/120 Hz).
- Khoảng 24 draw call, 90–100 nghìn tam giác, không shadow map, không post-processing.
- Vật thể dùng lại bộ đệm có sẵn. Tuyết, particle và chuyển động xoay do GPU tính.
- Shader và HUD được vẽ thử trong màn tải để không khựng ở lần hiện đầu tiên.
- `src/game/quality.ts` tự hạ độ phân giải khi máy không giữ được khoảng 50 FPS.

## TODO(MAYBI): cần chốt trước khi mở game

1. Mã `K7X9P2M4` phải được tạo trên Haravan, kèm giới hạn lượt dùng vì mọi khách dùng chung một mã.
2. Luật 3 mạng và tỷ lệ quà 95/4/1: đo lại bằng người chơi thật trên điện thoại.
3. Điều kiện đơn hàng để nhận quà và thời hạn giữ quà.
4. Điều kiện dùng và hạn dùng voucher 50K.
5. Với 12 mẫu quà: ảnh, link chính thức, biến thể, số lượng, trọng số.
6. Có cho đổi mẫu khi hết hàng không (đang cho), có ra trùng mẫu trong một bộ không (đang không).
7. Khách có được chọn size/màu không (đang gán biến thể đầu tiên còn hàng).
8. Logo và Huy hiệu MAYBI chính thức.
9. Link danh sách quà tặng (đang dùng link tìm kiếm trong brief).

## Giả định đã dùng

- Lượt bị trừ ngay khi bắt đầu chạy; thoát giữa chừng vẫn mất lượt.
- Hết 3 mạng thì lượt kết thúc sớm, kẹo đã gom vẫn được tính; hộp quà từ lượt trước giữ nguyên.
- Phải khui hết các hộp đang có mới được chốt thưởng.
- Lượt vắt qua nửa đêm tính cho ngày bắt đầu, khách có 30 phút sau 00:00 để khui và chốt.
- Mỗi thiết bị cũng chỉ chốt một lần mỗi ngày, ngoài giới hạn theo SĐT.
- SĐT đã chốt từ thiết bị khác: hiện lại lựa chọn cũ và cho nhập số khác.
- Mã voucher chỉ hiện trên thiết bị đã chốt. Nhập SĐT đó ở máy khác không xem được mã.
- `briefUrl` trong danh mục quà là link sản phẩm lấy từ brief, dùng tạm khi chưa có `productUrl`.
