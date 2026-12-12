import { transformPrimitive } from '@gltf-transform/functions';
import { Matrix4 } from 'three';

// The Colab export batches the entrance by material. Work in the display's
// horizontal frame: u along the window, d positive into the shop (metres).
export function fitShowroom(root) {
  const nodes = new Map(root.listNodes().map(n => [n.getName(), n]));
  const car = nodes.get('正弘展车 · RootNode');
  if (!car || !nodes.has('Colab_GI_Carrier')) return;
  const [x, y, z] = car.getTranslation();
  // Re-running the optimiser must not translate the display a second time.
  if (Math.hypot(x - 209.45, y - 0.787, z + 724.43) > 0.001) return;

  const originX = 209.136, originZ = -724.391;
  const angle = 13.91 * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const depth = 0.555; // halfway between glazing (−0.816) and counter (+1.924)
  const entrance = '正弘城 · 北入口实景参照重建 / ';
  function primitive(name) {
    const parts = nodes.get(name)?.getMesh()?.listPrimitives();
    if (parts?.length !== 1) throw new Error('无法定位正弘展厅构件 ' + name);
    return parts[0];
  }

  // Move the entire post, its face strip and both feet to the side reveal.
  // Widen the centre pane by moving the front mullion and both adjoining
  // glass edges together so the upright no longer masks the driver's seat.
  for (const name of [
    entrance + '门廊 · 钛金色金属',
    entrance + '阳极氧化铝',
    entrance + '入口 · 双层通透玻璃',
    '构造 · 柱与门框 · 80mm金属踢脚座',
  ]) {
    const pos = primitive(name).getAttribute('POSITION');
    const p = [];
    for (let i = 0; i < pos.getCount(); i++) {
      pos.getElement(i, p);
      const dx = p[0] - originX, dz = p[2] - originZ;
      const u = dx * c + dz * s, d = dz * c - dx * s;
      const post = u > -0.75 && u < 0.05 && d > -0.35 && d < 1.1;
      const mullion = u > 0.9 && u < 1.2 && d > -1.15 && d < -0.7;
      if (!post && !mullion) continue;
      const shift = post ? 4.28 : 1.7;
      pos.setElement(i, [p[0] + shift * c, p[1], p[2] + shift * s]);
    }
  }

  // Centre the stone and recessed light together. Keep the entire ring on
  // the stone and clear of the window without changing the car's scale.
  const frame = new Matrix4().makeRotationY(-angle).setPosition(originX, 0, originZ);
  const inverse = frame.clone().invert();
  function align(part, offset, widthScale, depthScale) {
    const fit = new Matrix4().makeScale(widthScale, 1, depthScale);
    fit.setPosition(0, 0, depth - offset * depthScale);
    transformPrimitive(part, frame.clone().multiply(fit).multiply(inverse).elements);
  }
  const stone = primitive('正弘深化 · 转角体验橱窗 · 车辆及展台 / 象牙洞石');
  align(stone, 0.07, 0.97, 1.29 / 1.14);
  for (const finish of ['展厅枪灰细框', '展车环形地台光']) {
    align(primitive('展厅椭圆展车地台 / 正弘V4 · ' + finish), 0, 0.98, 0.91);
  }

  // Root is at tyre level, the nose points along local −Z.
  const top = stone.getAttribute('POSITION').getMax([])[1];
  const yaw = -Math.PI / 2 - angle;
  car.setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]);
  car.setTranslation([originX - depth * s, top, originZ + depth * c]);
}
