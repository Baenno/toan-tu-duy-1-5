/**
 * Lộ trình Toán Tư Duy Lớp 1 – Lớp 5.
 * Kiến trúc mở rộng: mỗi lớp chứa danh sách chủ đề; có thể bổ sung dần các chủ đề mới.
 */
const MULT_SUBMODULES = [2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({
  id: `mult-${n}`,
  label: `Nhân ${n}`,
  icon: '🐟',
}));

export const CURRICULUM = {
  grades: [
    {
      grade: 1,
      label: 'Lớp 1',
      subtitle: 'Khởi đầu trực quan & nhận diện hình học',
      topics: [
        {
          id: 'counting-basic',
          title: 'Các bài toán đếm cơ bản',
          status: 'ready',
          description: 'Đếm đoạn thẳng, tam giác, hình vuông, hình chữ nhật và khối lập phương trực quan.',
          recommendedPresets: {
            segments: 'line-3',
            triangles: 'fan-2',
            squares: 'grid-2x2',
            rectangles: 'strip-3',
            cubes: 'stairs-3',
          },
        },
        {
          id: 'g1-patterns',
          title: 'Quy luật dãy hình & dãy số',
          status: 'soon',
          description: 'Tìm hình tiếp theo theo màu sắc, hình dạng và số lượng.',
        },
        {
          id: 'g1-balance',
          title: 'Cân thăng bằng & so sánh nặng nhẹ',
          status: 'soon',
          description: 'Suy luận trực quan qua cân đĩa hai bên.',
        },
      ],
    },
    {
      grade: 2,
      label: 'Lớp 2',
      subtitle: 'Tư duy đếm có hệ thống & tách ghép hình',
      topics: [
        {
          id: 'counting-basic',
          title: 'Các bài toán đếm cơ bản',
          status: 'ready',
          description: 'Đếm hình ghép 2–3 mảnh, lưới 3×3 và khối lập phương xếp tầng đơn giản.',
          recommendedPresets: {
            segments: 'line-4',
            triangles: 'fan-3',
            squares: 'grid-3x3',
            rectangles: 'grid-2x2',
            cubes: 'l-shape-2',
          },
        },
        {
          id: 'multiplication-fishing',
          title: 'Trò chơi câu cá bảng nhân',
          status: 'ready',
          defaultModule: 'mult-3',
          description: 'Bấm bắt đầu để ngư dân chọn ngẫu nhiên thuyền phép nhân, học sinh chọn chú cá mang đáp số đang bơi để quăng cần câu cá lên.',
          subModules: MULT_SUBMODULES,
        },
        {
          id: 'g2-trees',
          title: 'Bài toán trồng cây & khoảng cách',
          status: 'soon',
          description: 'Đếm điểm và khoảng cách giữa các cây trên đường thẳng, đường khép kín.',
        },
        {
          id: 'g2-clock',
          title: 'Xem đồng hồ & tính thời gian',
          status: 'soon',
          description: 'Thực hành xoay kim đồng hồ và suy luận thời gian.',
        },
      ],
    },
    {
      grade: 3,
      label: 'Lớp 3',
      subtitle: 'Phát hiện quy luật & công thức đếm nhanh',
      topics: [
        {
          id: 'counting-basic',
          title: 'Các bài toán đếm cơ bản',
          status: 'ready',
          description: 'Phân loại theo kích thước, quy luật 1 + 2 + ... + n và phát hiện khối ẩn.',
          recommendedPresets: {
            segments: 'branch-t',
            triangles: 'layered-2x3',
            squares: 'grid-3x2',
            rectangles: 'grid-2x3',
            cubes: 'cube-2x2-missing',
          },
        },
        {
          id: 'multiplication-fishing',
          title: 'Trò chơi câu cá bảng nhân',
          status: 'ready',
          defaultModule: 'mult-6',
          description: 'Ôn tập bảng nhân 2–9 qua trò chơi kéo số câu cá trực quan.',
          subModules: MULT_SUBMODULES,
        },
        {
          id: 'g3-perimeter',
          title: 'Chu vi hình ghép chữ L, chữ U',
          status: 'soon',
          description: 'Phương pháp dời cạnh trực quan để tính nhanh chu vi.',
        },
        {
          id: 'g3-logic-table',
          title: 'Suy luận logic bằng bảng',
          status: 'soon',
          description: 'Loại trừ và suy luận cặp tương ứng.',
        },
      ],
    },
    {
      grade: 4,
      label: 'Lớp 4',
      subtitle: 'Tổ hợp hình học & tư duy không gian 3D',
      topics: [
        {
          id: 'counting-basic',
          title: 'Các bài toán đếm cơ bản',
          status: 'ready',
          description: 'Đếm hình lồng ghép, lưới khuyết ô và tháp lập phương nhiều tầng.',
          recommendedPresets: {
            segments: 'house-frame',
            triangles: 'square-diagonals',
            squares: 'grid-4x4',
            rectangles: 'grid-3x3',
            cubes: 'corner-pyramid-3',
          },
        },
        {
          id: 'g4-fraction',
          title: 'Phân số trực quan & chia đều',
          status: 'soon',
          description: 'Mô hình băng giấy, hình tròn minh họa phân số.',
        },
        {
          id: 'g4-pigeonhole',
          title: 'Nguyên lý Dirichlet cơ bản',
          status: 'soon',
          description: 'Mô phỏng chia thỏ vào chuồng trực quan.',
        },
      ],
    },
    {
      grade: 5,
      label: 'Lớp 5',
      subtitle: 'Hình không gian nâng cao & thi đấu Toán tư duy',
      topics: [
        {
          id: 'counting-basic',
          title: 'Các bài toán đếm cơ bản',
          status: 'ready',
          description: 'Đếm khối lập phương có phần khuất, sơn mặt khối và lưới hình nâng cao.',
          recommendedPresets: {
            segments: 'house-frame',
            triangles: 'layered-2x3',
            squares: 'grid-missing',
            rectangles: 'l-grid',
            cubes: 'carved-3x3',
          },
        },
        {
          id: 'g5-probability',
          title: 'Tung xúc xắc & đồng xu 3D',
          status: 'ready',
          description: 'Mô phỏng tung xúc xắc, đồng xu 3D trực quan và bảng ghi nhận tỉ số kết quả so với tổng số lần tung.',
          subModules: [
            { id: 'dice', label: 'Tung xúc xắc 3D', icon: '🎲', badge: '3D' },
            { id: 'coin', label: 'Tung đồng xu 3D', icon: '🪙', badge: '3D' },
          ],
        },
        {
          id: 'g5-painted-cube',
          title: 'Sơn mặt hình lập phương & thể tích',
          status: 'soon',
          description: 'Đếm số khối sơn 3 mặt, 2 mặt, 1 mặt, 0 mặt.',
        },
        {
          id: 'g5-motion',
          title: 'Bài toán chuyển động cùng chiều / ngược chiều',
          status: 'soon',
          description: 'Mô phỏng chuyển động trên trục quãng đường.',
        },
      ],
    },
  ],
};

export function getGradeConfig(grade) {
  return CURRICULUM.grades.find((g) => g.grade === Number(grade)) || CURRICULUM.grades[0];
}
