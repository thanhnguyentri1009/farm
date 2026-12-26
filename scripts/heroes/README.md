# Model 7 class, dân làng và quái

Dựng model người thật cho các class và dân làng (`public/assets/models/heroes/`) từ kho miễn phí. Game không cần thư mục này để chạy;
chỉ dùng khi muốn sửa ngoại hình rồi xuất lại.

- `node scripts/heroes/build.mjs [tên…]`: xuất `<class>.glb` + ảnh màu / normal / ORM. Công thức ở `heroes.mjs` (class) và `townsfolk.mjs` (dân làng), món dùng chung ở `outfits.mjs`.
- `node scripts/heroes/clips.mjs`: xuất `clips.bin` (hoạt ảnh dùng chung). Đi, chạy bộ, chạy nhanh lấy từ người thật quay ở CMU: `bvh.mjs` đọc file, `gait.mjs` khép vòng, đổi nhịp và khoá bàn chân cho đúng tốc độ game.
- Quái dáng người (goblin, hiệp sĩ, phù thuỷ…): cũng `build.mjs [tên…]`, công thức ở `monsters.mjs`, ghi vào `public/assets/models/creatures/`.
- `node scripts/heroes/animals.mjs [tên…]`: thú và quái khổng lồ từ file `.blend` (công thức ở `beasts.mjs`; `blend.mjs` / `blendRig.mjs` tự đọc file nên không cần Blender).

Mỗi quái có thêm `<tên>.bin`: động tác đã nướng sẵn thành ma trận xương (20 khung / giây), shader đọc thẳng nên cả bầy chỉ tốn một lượt vẽ.
Sửa `clips.mjs` thì nên chạy lại cả quái dáng người, vì chúng lấy mẫu từ `clips.bin`.

Biến môi trường:

- `HERO_SRC`: thư mục chứa các gói đã giải nén (`mhsrc`, `x_mh_*`, `x_ual1`, `x_ual2`, `x_oga_*`, `cmu_bvh` (các file BVH ghi ở `GAITS` trong `clips.mjs`, tải từ github.com/una-dinosauria/cmu-mocap), `x_og2_*`); nguồn ghi trong `CREDITS.md` cạnh model.
- `HERO_TOOLS`: thư mục có `node_modules/meshoptimizer` (không cài vào dự án vì game không dùng). Cần thêm `ffmpeg` trong PATH.
- `HERO_OUT`: nơi ghi (mặc định là thư mục model của game).
