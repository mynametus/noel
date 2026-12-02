# Tài nguyên & giấy phép

> ⚠️ Trước khi đưa lên môi trường chính thức hoặc dùng cho mục đích thương mại, người phụ trách cần **tự kiểm tra lại giấy phép** của từng tài nguyên trên trang gốc, vì điều khoản có thể thay đổi.

## Đã có sẵn trong dự án

| File | Nguồn | Giấy phép |
|---|---|---|
| `public/hdri/moonlit_golf_1k.hdr` | [Poly Haven — Moonlit Golf](https://polyhaven.com/a/moonlit_golf) | CC0 |
| `public/textures/snow/snow_02_*_1k.jpg` | [Poly Haven — Snow 02](https://polyhaven.com/a/snow_02) | CC0 |
| `public/models/street_lamp_01/*` | [Poly Haven — Street Lamp 01](https://polyhaven.com/a/street_lamp_01) | CC0 |
| `public/fonts/optimer_bold.typeface.json` | three.js examples (MgOpen Optimer) | Xem `public/fonts/LICENSE-optimer.txt` |
| Nhạc *Jingle Bells* (tổng hợp bằng code) | James Lord Pierpont, 1857 | Giai điệu thuộc phạm vi công cộng |
| Cây thông, quà, nhà, Santa, tuần lộc, pháo hoa, tuyết | Dựng bằng code trong dự án | — |

Mô hình cây thông của Poly Haven (`fir_tree_01`, `pine_tree_01`) nặng khoảng 0,5–1 GB, nên không dùng. Cây thông được dựng bằng code để trang tải nhanh.

## Bổ sung tuỳ chọn (tự tải về)

Code đã có sẵn chỗ để thay các file dưới đây. Thả file vào đúng đường dẫn là trang tự nhận, không cần sửa code.

### 🎵 Nhạc nền — Pixabay Music
- Tìm trên https://pixabay.com/music/ với từ khoá `christmas`, `jingle bells`, `christmas piano`, `cinematic christmas`.
- Tải bản MP3, đổi tên thành **`public/audio/christmas.mp3`**.
- Giấy phép: Pixabay Content License (đọc điều khoản trên trang của từng bài).

### 🎅 Model 3D — Sketchfab
- Tìm "santa sleigh", "reindeer", "christmas tree" và lọc **Downloadable**. Ưu tiên giấy phép CC0 hoặc CC-BY (CC-BY phải ghi công tác giả).
- Tải định dạng **glTF Binary (.glb)**, đặt thành **`public/models/santa.glb`** để thay xe tuần lộc dựng bằng code.
- Nên nén model trước khi dùng: `npx gltf-transform optimize in.glb out.glb --compress draco --texture-compress webp`

### 🌌 HDRI / texture khác — Poly Haven
- Có thể thay HDRI khác như `kloppenheim_02`, `qwantani_night` hay `satara_night`. Sửa đường dẫn trong `components/scene/Scene.tsx`.

### ✨ Icon động / UI animation — Lordicon, LottieFiles, Rive
- Bộ icon hiện tại là SVG nội tuyến, không phụ thuộc thư viện ngoài.
- Muốn dùng icon động thì cài `lottie-react` (cho Lottie hoặc Lordicon JSON) hoặc `@rive-app/react-canvas` (cho file `.riv`). Đặt file vào `public/lottie/` hoặc `public/rive/`, rồi thay icon trong `components/ui/Icons.tsx` hoặc trong nút ở `Intro.tsx`.
- Lordicon bản miễn phí yêu cầu ghi công. LottieFiles dùng Lottie Simple License. Cần kiểm tra lại cho từng file.

### 🖼️ Magnific / Freepik
- Phù hợp cho ảnh nền, poster hoặc ảnh OG để chia sẻ mạng xã hội (`app/opengraph-image.png`). Lưu ý điều kiện ghi công của gói miễn phí.
