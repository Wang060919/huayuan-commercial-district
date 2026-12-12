import * as THREE from 'three';

// 北立面新版连笔标。按现场照片中幕墙横梁、竖梃校正透视后的轮廓描绘。
// 四处交笔合为同一条闭合边界，避免发光字正面叠面、侧面出现穿插。
export function monogram() {
  const mark = new THREE.Shape();
  mark.moveTo(58, 414);
  mark.bezierCurveTo(130, 413, 410, 219, 589, 184);
  mark.bezierCurveTo(626, 177, 659, 217, 638, 253);
  mark.quadraticCurveTo(620, 284, 584, 342);
  mark.quadraticCurveTo(642, 323, 704, 318);
  mark.quadraticCurveTo(737, 242, 779, 185);
  mark.quadraticCurveTo(792, 168, 834, 186);
  mark.quadraticCurveTo(807, 238, 775, 313);
  mark.quadraticCurveTo(820, 311, 861, 317);
  mark.quadraticCurveTo(917, 199, 1003, 67);
  mark.quadraticCurveTo(1017, 47, 1058, 78);
  mark.quadraticCurveTo(979, 207, 922, 331);
  mark.quadraticCurveTo(966, 343, 976, 368);
  mark.quadraticCurveTo(946, 356, 912, 355);
  mark.quadraticCurveTo(870, 457, 845, 559);
  mark.quadraticCurveTo(811, 559, 791, 542);
  mark.quadraticCurveTo(808, 451, 847, 351);
  mark.quadraticCurveTo(802, 349, 758, 357);
  mark.quadraticCurveTo(731, 421, 715, 478);
  mark.quadraticCurveTo(680, 479, 658, 462);
  mark.quadraticCurveTo(665, 427, 684, 370);
  mark.bezierCurveTo(618, 384, 547, 417, 491, 449);
  mark.quadraticCurveTo(463, 464, 428, 426);
  mark.bezierCurveTo(472, 380, 532, 298, 554, 241);
  mark.bezierCurveTo(403, 302, 241, 410, 127, 502);
  mark.quadraticCurveTo(62, 481, 58, 414);
  mark.closePath();

  const geometry = new THREE.ExtrudeGeometry(mark, {
    depth: 21,
    bevelSize: 2,
    bevelThickness: 2,
    bevelSegments: 2,
    curveSegments: 6,
  });
  // 图纸向下为正，旋转保持正反面绕向。按含倒角的实际包围盒归一化。
  geometry.rotateX(Math.PI);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const scale = 1 / (max.x - min.x);
  const depthScale = 0.025 / (max.z - min.z);
  geometry.translate(-(max.x + min.x) / 2, -(max.y + min.y) / 2, -min.z);
  geometry.scale(scale, scale, depthScale);
  return geometry;
}
