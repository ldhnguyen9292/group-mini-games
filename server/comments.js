// Danh hiệu theo tỉ lệ đúng, lời bình theo kết quả trận. Trêu nhẹ nhàng thôi.

const TITLES = [
  [0.9, ['Bộ não quốc dân', 'Google phải gọi bằng cụ', 'Trạng Nguyên tái thế']],
  [0.7, ['Thần đồng xóm mình', 'Bách khoa toàn thư chạy bằng cơm', 'Học bá ẩn danh']],
  [0.5, ['Thông minh có chọn lọc', 'Trên trung bình, dưới thiên tài', 'Não chạy ổn, thỉnh thoảng lag']],
  [0.3, ['Chuyên gia đoán mò', 'Não đang tải... 47%', 'Biết hết, chỉ là quên']],
  [0.01, ['Triết gia hệ tâm linh', 'Não để quên ở nhà', 'Trùm khoanh bừa']],
  [0, ['Huyền thoại trứng ngỗng', 'Sai đều như máy, cũng là tài năng']],
];

const LINES = {
  winBig: ['Thắng xa tới mức đối thủ xin số để học thêm.', 'Chạy nhanh quá, camera quay không kịp.', 'Đề nghị nhường bớt cho trận sau có khán giả.'],
  winClose: ['Thắng sát nút, tim khán giả muốn rớt ra ngoài.', 'Hơn nhau đúng một cái chớp mắt.', 'Thắng rồi, nhưng nhớ cảm ơn tổ tiên phù hộ.'],
  win: ['Về đích trong tiếng reo hò của chính mình.', 'Hôm nay ăn gì mà sáng dạ thế?', 'Chiến thắng này xứng đáng một bao lì xì.'],
  loseBig: ['Không phải thua, chỉ là đi dạo ngắm cảnh.', 'Đường đua đẹp quá nên chạy chậm lại ngắm.', 'Đầu năm nhường bạn, cuối năm tính sổ.'],
  loseClose: ['Suýt nữa thì thắng. Chữ "suýt" hơi dài.', 'Thua một chút xíu, tại cái ghế.', 'Đấu lại đi, lần này chắc chắn được!'],
  lose: ['Thua keo này, bày keo khác, bữa này rửa chén.', 'Đáp án đúng ở trong tim, lỡ bấm nhầm thôi.', 'Kiến thức có đủ, chỉ thiếu đúng câu hỏi trúng tủ.'],
  draw: ['Hai bộ não chung một nhà mạng.', 'Kỳ phùng địch thủ, hoặc là chép bài nhau.', 'Bất phân thắng bại, oẳn tù tì đi!'],
};

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

export function verdict({ correct, total, outcome, margin, rng }) {
  const ratio = total ? correct / total : 0;
  const titles = TITLES.find(([min]) => ratio >= min)[1];
  let key = outcome;
  if (outcome !== 'draw') {
    if (margin / total >= 0.35) key += 'Big';
    else if (margin <= 1) key += 'Close';
  }
  return { title: pick(titles, rng), line: pick(LINES[key], rng) };
}
