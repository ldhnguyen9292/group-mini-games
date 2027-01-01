# Thiết kế: Web mini game chơi nhóm

Trạng thái: đã duyệt 2026-12-29. Mục đánh dấu (ĐX) là đề xuất của Claude, chưa được người dùng nói trực tiếp.

## Mục đích

Một trang web nhiều mini game cho nhóm người ngồi chung một chỗ. Mọi người quét QR bằng điện thoại để vào chơi. Trước mắt có 2 game: Bingo Tết 2027 và Đấu trí IQ 1 vs 1. Sau này sẽ thêm game.

## Mục tiêu

- Quét QR, nhập tên là chơi, không cài app, không đăng ký.
- Màn hình lớn (laptop/TV) là sân khấu chung, điện thoại là đồ cầm tay của từng người.
- Bingo có cảm giác hồi hộp khi xổ từng số, giao diện mừng Tết 2027 (Đinh Mùi, năm con Dê).
- IQ thấy rõ ai đang dẫn trước qua cuộc chạy đua, kết quả đọc lên là buồn cười.

## Không làm

- Tài khoản, bảng xếp hạng lâu dài, cơ sở dữ liệu.
- Tiền, đặt cược, thanh toán.
- Trang quản lý câu hỏi.

## Tránh

- Phải giải thích luật lâu mới chơi được.
- Rớt mạng hay khoá màn hình một cái là mất vé.
- Hai người cùng BINGO mà chỉ một người được công nhận.

## Các cách đã cân nhắc

- A. Chỉ chạy trên laptop: đơn giản, nhưng phụ thuộc wifi chung.
- B. Firebase: link cố định, nhưng khó để máy chủ tự kiểm tra vé.
- **C. Một máy chủ Node.js nhỏ, chạy được cả trên laptop lẫn trên mạng. Người dùng chọn cách này, đưa lên Render qua GitHub.** Người dùng tạo repo và đưa link.

## Dùng chung cho mọi game

- Trang chủ: tạo phòng, chọn game. Máy tạo phòng thành màn hình lớn và có quyền điều khiển.
- Một phòng dùng cho mọi game: chủ phòng đổi game thì mọi người đi theo, không phải quét lại hay nhập lại tên. (ĐX)
- Hai chế độ tạo phòng, người dùng yêu cầu có cả hai:
  - **Màn hình lớn** (laptop/TV/máy tính bảng): máy tạo phòng chỉ trình chiếu và điều khiển.
  - **Chỉ có điện thoại**: điện thoại tạo phòng vừa điều khiển vừa chơi, có tên và vé như mọi người. Nút mời mở QR cho người khác quét. Số vừa xổ, bảng số, đường đua và kết quả hiện trên điện thoại của tất cả mọi người. (ĐX cách làm)
- Chủ phòng khoá màn hình rồi mở lại vẫn giữ quyền điều khiển. (ĐX)
- Màn hình lớn hiện QR và mã phòng 4 ký tự. Điện thoại quét QR, nhập tên, vào phòng. Chủ phòng muốn chơi thì quét bằng điện thoại của mình. (ĐX)
- Địa chỉ trong QR lấy theo địa chỉ đang mở trang. Khi mở bằng localhost thì QR dùng địa chỉ IP của laptop trong mạng wifi.
- Máy chủ giữ toàn bộ trạng thái và là nơi duy nhất quyết định số được xổ, vé, đáp án, người thắng. Điện thoại không bao giờ nhận đáp án trước khi hết câu.
- Mỗi điện thoại lưu một mã riêng của mình để tải lại trang hay rớt mạng vẫn vào đúng chỗ cũ. Mất kết nối thì tự nối lại.
- Tên trùng thì tự thêm số phía sau. Tên tối đa 16 ký tự. (ĐX)
- Phòng tự xoá sau 2 giờ không có hoạt động. (ĐX)
- Cả trang bằng tiếng Việt.

## Game 1: Bingo Tết

- Vé 5×5, 25 số khác nhau từ 1-75, cột B 1-15, I 16-30, N 31-45, G 46-60, O 61-75. Không có ô miễn phí. Không có hai vé giống nhau trong một phòng.
- Tối đa 100 người một phòng. (ĐX)
- Chủ phòng bấm XỔ SỐ, mỗi lần một số, không lặp. Màn hình lớn quay số khoảng 3 giây rồi mới hiện; điện thoại chỉ thấy số khi màn hình lớn đã hiện xong. Có âm thanh và đọc số bằng giọng tiếng Việt nếu máy hỗ trợ, tắt được. (ĐX)
- Người chơi tự chạm để đánh dấu số đã xổ; chạm số chưa xổ thì không ăn. (ĐX)
- Thắng khi đủ một hàng ngang hoặc một cột dọc. Đường chéo không tính. Máy chủ tự phát hiện theo số đã xổ, kể cả khi người chơi quên chạm, nên không ai mất lượt. (ĐX)
- Mọi người đủ hàng ở cùng một số đều được công bố cùng lúc, kèm pháo hoa, tên và vé trúng.
- Sau BINGO, chủ phòng chọn "Xổ tiếp" (tìm người kế tiếp, người đã thắng không tính lại) hoặc "Ván mới" (phát vé mới). (ĐX)
- Vào phòng sau khi đã xổ số đầu tiên thì chờ ván sau. (ĐX)
- Màn hình lớn hiện: số vừa xổ thật to, bảng 1-75 đánh dấu số đã ra, số người chơi, và số người đang "chờ 1 số" để tăng kịch tính. (ĐX)
- Giao diện: đỏ và vàng, hoa mai, hoa đào, lì xì, đèn lồng, con dê; chữ "Chúc Mừng Năm Mới 2027 - Đinh Mùi".

## Game 2: Đua trí IQ

> Cập nhật theo yêu cầu người dùng sau khi chạy thật: tối đa **10 người** đua cùng lúc (mặc định), vẫn chọn được solo 2 người. **Đúng và nhanh thì gần đích hơn**: mỗi câu đúng 10 bước, 5 người đúng nhanh nhất thêm 5, 4, 3, 2, 1 bước (solo: người đúng nhanh hơn thêm 5), sai đứng yên. Xếp hạng theo số bước, rồi số câu đúng, rồi thời gian; bằng hết thì đồng hạng. Người mất mạng không làm cả nhóm phải chờ. Các mục dưới viết cho 2 người thì áp dụng tương tự cho cả nhóm.

- Quét QR để tham gia, như Bingo. Hai người đầu tiên là hai đấu thủ, người vào sau là khán giả xếp hàng. (ĐX)
- Chủ phòng chọn 10, 15 hoặc 20 câu, mặc định 15. (ĐX)
- Câu hỏi trắc nghiệm 4 đáp án, lấy ngẫu nhiên từ kho ít nhất 120 câu tiếng Việt, chia đều lĩnh vực: logic, dãy số, đố mẹo, địa lý, lịch sử, khoa học, văn hoá - ẩm thực, ngôn ngữ. Có một số câu hình vẽ. Mỗi trận trộn lĩnh vực, thứ tự đáp án được xáo. Không lặp câu trong phòng cho tới khi hết kho. (ĐX)
- Câu hỏi phải có đúng một đáp án và không phụ thuộc thời điểm (tránh kỷ lục, chức danh, dân số).
- Hai người cùng trả lời một câu, mỗi người trên máy mình, 30 giây tính theo đồng hồ máy chủ. Chọn rồi không đổi. Cả hai chọn xong thì qua luôn, không chờ hết giờ. Sau đó hiện đáp án khoảng 4 giây kèm một câu giải thích ngắn. (ĐX)
- Điểm là số bước (xem phần cập nhật ở trên).
- Câu hỏi, 4 đáp án và đồng hồ hiện trên cả màn hình lớn lẫn máy hai đấu thủ. Điện thoại khán giả chỉ xem câu hỏi và tỉ số, không trả lời. (ĐX)
- Màn hình lớn: đường đua ngang hai làn, vị trí nhân vật theo số bước. Sau câu cuối, người thắng tăng tốc cán đích, người thua về sau; hoà thì cùng cán đích.
- Kết quả: danh hiệu hài và lời bình theo tỉ lệ đúng, nhiều phiên bản để đỡ lặp, thêm lời riêng cho thắng sát nút, thắng cách biệt, hoà. Trêu nhẹ nhàng, không xúc phạm. Có dòng ghi đây chỉ là trò vui, không phải chỉ số IQ thật. (ĐX)
- Một người rớt mạng: trận vẫn chạy, câu không trả lời tính là sai, nối lại thì chơi tiếp. (ĐX)
- Hết trận: "Đấu lại" hoặc "Cặp mới" (hai người kế tiếp trong hàng; cặp vừa đấu xuống cuối hàng). (ĐX)

## Giới hạn của Render gói miễn phí

- Ngủ sau 15 phút không có truy cập, dậy mất khoảng 1 phút. Khi màn hình lớn đang mở, trang tự gửi tín hiệu định kỳ để không bị ngủ. Hướng dẫn nhắc mở web trước vài phút.
- Có thể khởi động lại bất cứ lúc nào và mất dữ liệu trong bộ nhớ. Với Bingo, màn hình lớn giữ một bản sao của phòng để khôi phục vé và số đã xổ khi nối lại. Với IQ, trận đang dở thì báo rõ và bắt đầu trận mới. (ĐX)
- Chỉ chạy một bản máy chủ, đọc cổng từ biến môi trường PORT.

## Kiểm tra

- Kiểm thử tự động: vé hợp lệ và không trùng, xổ số không lặp, phát hiện hàng/cột và nhiều người thắng, tính điểm và phân thắng IQ, kho câu hỏi đúng định dạng, điện thoại không nhận đáp án sớm.
- Chạy thử thật bằng trình duyệt: một màn hình lớn và nhiều điện thoại giả lập, gồm rớt mạng và khởi động lại máy chủ.

## Để người xây tự quyết

Node.js với WebSocket, giao diện HTML/CSS/JS thuần không cần bước build, ít thư viện. Cấu trúc file, chi tiết hoạt hình, hình vẽ (SVG tự vẽ/emoji, không dùng ảnh có bản quyền), âm thanh, nội dung câu hỏi và lời bình. Mỗi game là một phần tách riêng để thêm game mới không phải sửa game cũ.
