# Merry Christmas 3D — Cinematic

Thiệp Giáng Sinh 3D phong cách điện ảnh, xây bằng **Next.js 16 (App Router) + Three.js (React Three Fiber)**.

| Hiệu ứng | Cách làm |
|---|---|
| ❄️ Tuyết | 7.000 hạt GPU (shader), gió + lắc lư, bokeh gần camera; mặt đất phủ tuyết lấp lánh |
| 🎄 Cây thông | Lá kim dựng từ hàng nghìn chùm kim, tuyết đọng theo pháp tuyến, gió lay; 380 đèn với 4 chế độ (Cổ điển, Cầu vồng, Băng giá, Kẹo gậy); quả châu, dây kim tuyến, ngôi sao |
| 🎁 Quà tặng | 7 hộp quà giấy gói có hoa văn, nơ satin; bấm để mở: nắp bật, nảy kiểu hoạt hình, ngôi sao mặt cười bay ra |
| 🎅 Ông già Noel | Nhân vật **điêu khắc bằng code** (khối liền, bo tròn): Santa bụng tròn, áo nhung có nếp, râu bông xù, mũ rủ, biết vẫy tay và cười "ho ho"; 5 tuần lộc thân liền cổ-đầu, mắt long lanh, tai cụp, phi nước đại 2 khớp chân; xe sơn mài viền vàng hoa văn xoắn; dây cương võng đung đưa |
| ⛄ Nhân vật dễ thương | Người tuyết vẫy tay/nhảy, đàn cánh cụt lạch bạch; bong bóng thoại, emoji bay |
| 🎆 Pháo hoa | Hệ hạt 12.000 điểm: peony, ring, willow, palm, **trái tim**, **ngôi sao**; ánh chớp chiếu sáng cảnh |
| 🎵 Âm nhạc | Web Audio tự tổng hợp *Jingle Bells* (giai điệu thuộc phạm vi công cộng) + hiệu ứng âm thanh; hoặc tự phát file MP3 của bạn |
| 🎬 3D / Cinematic | 7 chương có camera dolly, letterbox, phụ đề, AO, DOF động, bloom HDR, ACES, vignette, film grain, cực quang, chữ 3D mạ vàng |

## Tương tác

| Thao tác | Kết quả |
|---|---|
| Chạm mặt tuyết | Ném bóng tuyết |
| Chạm người tuyết / cánh cụt / nhà / quà | Nhân vật phản ứng, nhà nảy, quà mở |
| Chạm cây thông | Đổi chế độ đèn + rung cây |
| Chạm ông già Noel | Santa vẫy tay, thả quà dù |
| Chạm bầu trời (chế độ khám phá) | Bắn pháo hoa |
| Phím `Space` / `T` / `G` / `M` / `→` / `R` / `E` | Pháo hoa / đổi đèn / thả quà / bật-tắt âm / chương sau / xem lại / tự khám phá |

## Chạy dự án

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start   # bản production
```

Cá nhân hoá thiệp: `http://localhost:3000/?to=Tên` → hiện "Gửi Tên". Ở chế độ **Tự khám phá** có ô tạo link để gửi cho người khác.

## Cấu trúc

```
app/
  layout.tsx          font (Be Vietnam Pro, Cinzel, Great Vibes), metadata
  page.tsx            trang chính
  globals.css         design tokens, letterbox, caption, glass UI, bong bóng thoại, responsive
  icon.svg            favicon
components/
  Experience.tsx      nạp Canvas với dynamic(ssr:false) + UI + phím tắt
  scene/
    Scene.tsx         <Canvas>, HDRI, sương mù, PerformanceMonitor
    CameraRig.tsx     camera điện ảnh, Director (chuyển chương), OrbitControls
    Sky.tsx           bầu trời gradient + cực quang, sao, mặt trăng, ánh trăng đổ bóng
    Ground.tsx        địa hình tuyết (texture Poly Haven), ném bóng tuyết
    Atmosphere.tsx    sương mặt đất, đồng hồ shader
    Village.tsx       rừng thông, nhà gỗ chi tiết, đèn đường (model Poly Haven)
    ChristmasTree.tsx cây thông, đèn nháy 4 chế độ, quả châu, ngôi sao
    Gifts.tsx         hộp quà tương tác
    Santa.tsx         Santa + tuần lộc + xe trượt điêu khắc bằng code, vệt bụi phép (tuỳ chọn GLB)
    Fireworks.tsx     hệ hạt pháo hoa
    MerryText.tsx     chữ 3D
    Snow.tsx          tuyết GPU
    Effects.tsx       hậu kỳ (postprocessing) + bước lọc NaN chống màn hình đen
    cute/             người tuyết, cánh cụt, bóng tuyết, quà dù, hạt nổ, tiện ích hoạt hình
  ui/                 Intro, Overlay, Countdown, Icons, CursorSparkles, useShortcuts
lib/
  chapters.ts         kịch bản 7 chương + vị trí camera  ← chỉnh nhịp phim ở đây
  store.ts            trạng thái (zustand)
  audio.ts            engine âm thanh Web Audio (nhạc + SFX)
  materials.ts        shader tuyết đọng/gió/lấp lánh, texture vẽ bằng canvas
  fir.ts              dựng cây thông từ chùm lá kim
  sculpt.ts           công cụ điêu khắc khối hữu cơ (sweep / revolve / puff)
  bus.ts, terrain.ts  tiện ích dùng chung
public/
  hdri/ textures/ models/ fonts/ audio/
```

## Tuỳ biến nhanh

- **Kịch bản / thời lượng / góc máy**: `lib/chapters.ts`
- **Nhạc thật**: đặt file `public/audio/christmas.mp3` → tự động thay cho bản tổng hợp
- **Model ông già Noel thật**: đặt `public/models/santa.glb` → tự động thay xe dựng bằng code
- **Dáng nhân vật**: các mốc bán kính `keys([...])` trong `Santa.tsx` (thân, cổ, đầu, tay áo, mũ…)
- **Chất lượng**: số hạt tuyết trong `Scene.tsx`, `MAX` trong `Fireworks.tsx`; máy yếu tự giảm DPR qua `PerformanceMonitor`

## Cờ gỡ lỗi (URL)

`?fx=0` tắt toàn bộ hậu kỳ · `?ao=0` `?dof=0` `?bloom=0` `?ca=0` `?noise=0` `?smaa=0` tắt từng hiệu ứng · `?pdb=1` giữ drawing buffer để chụp/đọc pixel.

Nguồn tài nguyên và giấy phép: xem [ASSETS.md](ASSETS.md).
