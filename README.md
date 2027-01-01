# Hội Mini Game Tết 2027

Trang web mini game cho nhóm bạn ngồi chung một chỗ. Mọi người quét QR bằng điện thoại, nhập tên là chơi.

## Có gì

- **Bingo Tết**: mỗi người một vé 5×5 ngẫu nhiên, không ai giống ai. Chủ phòng xổ từng số một. Đủ một hàng ngang hoặc cột dọc là BINGO, đường chéo không tính.
- **Đua trí**: 2 đến 10 người (hoặc solo 2 người), 10, 15 hoặc 20 câu thuộc 8 lĩnh vực, mỗi câu 30 giây. Mỗi câu đúng được 10 bước, 5 người đúng nhanh nhất được thêm 5, 4, 3, 2, 1 bước (solo: người đúng nhanh hơn thêm 5). Đàn dê chạy đua theo số bước.

Hai cách mở phòng: **có màn hình lớn** (laptop/TV trình chiếu, mọi người cầm điện thoại) hoặc **chỉ có điện thoại** (điện thoại chủ phòng vừa điều khiển vừa chơi).

## Chạy trên laptop

Cần Node.js 22 trở lên.

```
npm install
npm start
```

Mở `http://localhost:3000`. Mã QR tự dùng địa chỉ wifi của laptop, nên điện thoại phải chung wifi. Đổi cổng bằng `PORT=4000 npm start`.

## Đưa lên Render

1. Render → New → Blueprint → chọn repo này. File `render.yaml` đã khai báo sẵn: gói miễn phí, nhánh `dev`.
2. Hoặc New → Web Service, Build Command `npm ci`, Start Command `npm start`.

Gói miễn phí ngủ sau 15 phút không ai dùng và mất khoảng 1 phút để dậy, nên hãy mở trang trước khi chơi vài phút. Chỉ chạy **một** instance vì phòng chơi nằm trong bộ nhớ.

Nếu Render khởi động lại giữa ván, Bingo tự khôi phục từ trình duyệt của chủ phòng (đừng đóng trang đó). Trận IQ đang dở thì phải bắt đầu lại.

## Sửa và thêm

- Câu hỏi: `server/questions.js`, đáp án đúng luôn viết đầu tiên.
- Danh hiệu và lời bình: `server/comments.js`.
- Thêm game: viết `server/games/<tên>.js` theo cùng bộ hàm với `bingo.js`, khai báo trong `GAMES` ở `server/room.js`, rồi thêm màn hình trong `public/js/`.

Chạy kiểm tra: `npm test`
