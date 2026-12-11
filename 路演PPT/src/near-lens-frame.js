/**
 * Near-Lens Detached Foreground Framing & Shallow-DOF Bokeh (`z-near`)
 * Strictly follows Google DemoLab `nano-banana-parallax` zero-drift stereo depth principles:
 * - Elements sit 0.5–2m from the lens along extreme outer margins ONLY (completely detached from ground/buildings!)
 * - Coordinates calibrated to the visible [0.07..0.93] frustum inside 1.16x overscan so framing reads clearly
 *   on screen while leaving generous offscreen bleed for 3x–4x stereo parallax glide!
 * - Real optical Gaussian shallow-DOF blur + delicate twilight rim catchlight (ZERO yellow fog, ZERO building drift!)
 */

import * as THREE from 'three';

function drawBokehRing(ctx, x, y, r, rgbaCore, rgbaRim) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, r * 0.14, x, y, r);
  g.addColorStop(0.0, rgbaCore);
  g.addColorStop(0.66, rgbaCore);
  g.addColorStop(0.86, rgbaRim);
  g.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function buildNearLensTexture(variant) {
  const W = 1280;
  const H = 720;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  if (variant === 'p5') {
    // P5: Rain-night plaza — blurred upper-right cantilevered rain canopy + far-right shelter pier + bottom-right parapet
    // Visible frustum lies in x: [0.07..0.93], y: [0.07..0.93]; Bank of Comm sits in x: [0.38..0.67]
    ctx.save();
    ctx.filter = 'blur(9px)';

    // Upper-right cantilevered dark architectural rain canopy (frames upper-right corner cleanly above right brick buildings)
    const canopyGrad = ctx.createLinearGradient(W * 0.72, 0, W, H * 0.36);
    canopyGrad.addColorStop(0, 'rgba(7, 10, 19, 0.86)');
    canopyGrad.addColorStop(1, 'rgba(3, 5, 10, 0.97)');
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.moveTo(W * 0.71, -20);
    ctx.lineTo(W + 30, -20);
    ctx.lineTo(W + 30, H * 0.36);
    ctx.lineTo(W * 0.865, H * 0.23);
    ctx.lineTo(W * 0.77, H * 0.09);
    ctx.closePath();
    ctx.fill();

    // Far-right slender vertical dark shelter pillar (visible right 5% edge)
    const postGrad = ctx.createLinearGradient(W * 0.885, 0, W, 0);
    postGrad.addColorStop(0, 'rgba(9, 13, 24, 0.80)');
    postGrad.addColorStop(0.28, 'rgba(4, 6, 13, 0.96)');
    postGrad.addColorStop(1, 'rgba(3, 5, 10, 0.99)');
    ctx.fillStyle = postGrad;
    ctx.fillRect(W * 0.892, H * 0.16, W * 0.12, H * 0.90);

    // Cool wet-silver twilight catchlight along canopy soffit & pillar inner bevel
    ctx.strokeStyle = 'rgba(176, 206, 240, 0.34)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(W * 0.72, H * 0.03);
    ctx.lineTo(W * 0.865, H * 0.23);
    ctx.lineTo(W * 0.892, H * 0.27);
    ctx.lineTo(W * 0.892, H);
    ctx.stroke();

    // Lower-right blurred wet granite parapet corner
    ctx.fillStyle = 'rgba(4, 6, 13, 0.88)';
    ctx.beginPath();
    ctx.moveTo(W * 0.75, H + 20);
    ctx.lineTo(W + 30, H * 0.76);
    ctx.lineTo(W + 30, H + 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Authentic shallow-DOF optical rain-night bokeh aperture rings along outer right periphery
    ctx.save();
    ctx.filter = 'blur(3px)';
    drawBokehRing(ctx, W * 0.84, H * 0.30, 28, 'rgba(182, 212, 244, 0.06)', 'rgba(198, 224, 250, 0.24)');
    drawBokehRing(ctx, W * 0.87, H * 0.45, 20, 'rgba(236, 198, 136, 0.06)', 'rgba(244, 208, 148, 0.22)');
    drawBokehRing(ctx, W * 0.81, H * 0.73, 34, 'rgba(166, 198, 236, 0.05)', 'rgba(182, 212, 246, 0.19)');
    drawBokehRing(ctx, W * 0.86, H * 0.62, 23, 'rgba(232, 194, 130, 0.06)', 'rgba(242, 204, 142, 0.21)');
    drawBokehRing(ctx, W * 0.76, H * 0.85, 22, 'rgba(156, 202, 232, 0.05)', 'rgba(176, 218, 244, 0.18)');
    ctx.restore();
  } else if (variant === 'p6') {
    // P6: Guomao 360 rainy corner — far-right glass/steel arcade column reveal + upper-right awning + lower-left curb
    // Leaves curved "新田 360 广场" LED (x: 0.34..0.76) 100% open & unobstructed!
    ctx.save();
    ctx.filter = 'blur(8px)';

    // Far-right vertical dark steel & glass portico pier (visible outer ~6% right border)
    const pierGrad = ctx.createLinearGradient(W * 0.878, 0, W, 0);
    pierGrad.addColorStop(0, 'rgba(10, 14, 26, 0.84)');
    pierGrad.addColorStop(0.26, 'rgba(5, 7, 14, 0.96)');
    pierGrad.addColorStop(1, 'rgba(3, 5, 10, 0.99)');
    ctx.fillStyle = pierGrad;
    ctx.fillRect(W * 0.884, -20, W * 0.13, H + 40);

    // Upper-right architectural awning corner
    ctx.fillStyle = 'rgba(5, 8, 16, 0.90)';
    ctx.beginPath();
    ctx.moveTo(W * 0.70, -20);
    ctx.lineTo(W + 30, -20);
    ctx.lineTo(W + 30, H * 0.22);
    ctx.lineTo(W * 0.884, H * 0.12);
    ctx.closePath();
    ctx.fill();

    // Crisp cool twilight architectural highlight line along pier chamfer
    ctx.strokeStyle = 'rgba(184, 194, 244, 0.32)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(W * 0.71, H * 0.02);
    ctx.lineTo(W * 0.884, H * 0.12);
    ctx.lineTo(W * 0.884, H);
    ctx.stroke();

    // Subtle extreme bottom-left blurred stone plaza bench/balustrade edge (below verdict text)
    ctx.fillStyle = 'rgba(4, 6, 12, 0.86)';
    ctx.beginPath();
    ctx.moveTo(-20, H * 0.81);
    ctx.lineTo(W * 0.21, H + 20);
    ctx.lineTo(-20, H + 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Subtle street-reflection optical bokeh rings in far-right rain periphery
    ctx.save();
    ctx.filter = 'blur(3px)';
    drawBokehRing(ctx, W * 0.84, H * 0.24, 26, 'rgba(178, 170, 242, 0.06)', 'rgba(196, 188, 250, 0.24)');
    drawBokehRing(ctx, W * 0.86, H * 0.47, 21, 'rgba(236, 198, 136, 0.06)', 'rgba(244, 208, 148, 0.21)');
    drawBokehRing(ctx, W * 0.82, H * 0.74, 32, 'rgba(116, 214, 186, 0.05)', 'rgba(132, 226, 198, 0.20)');
    drawBokehRing(ctx, W * 0.86, H * 0.85, 22, 'rgba(232, 194, 132, 0.05)', 'rgba(242, 206, 144, 0.19)');
    ctx.restore();
  } else {
    // P7: Elevated Guomao 360 twin-tower panorama — adjacent rooftop architectural louver overhang & lower-right terrace edge
    // Leaves twin towers (x: 0.42..0.76) and lower-left UI (x: 0.04..0.40) 100% unobstructed!
    ctx.save();
    ctx.filter = 'blur(9px)';

    // Upper-right rooftop dark architectural louver / eave framing the right edge of the rose-violet sky
    ctx.fillStyle = 'rgba(6, 9, 17, 0.88)';
    ctx.beginPath();
    ctx.moveTo(W * 0.74, -20);
    ctx.lineTo(W + 30, -20);
    ctx.lineTo(W + 30, H * 0.34);
    ctx.lineTo(W * 0.895, H * 0.19);
    ctx.lineTo(W * 0.80, H * 0.07);
    ctx.closePath();
    ctx.fill();

    // Brushed-aluminum rose-twilight catchlight on rooftop bevel
    ctx.strokeStyle = 'rgba(234, 196, 182, 0.32)';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(W * 0.75, H * 0.02);
    ctx.lineTo(W * 0.895, H * 0.19);
    ctx.lineTo(W, H * 0.31);
    ctx.stroke();

    // Lower-right elevated rooftop glass-parapet corner
    ctx.fillStyle = 'rgba(5, 8, 15, 0.86)';
    ctx.beginPath();
    ctx.moveTo(W * 0.79, H + 20);
    ctx.lineTo(W + 30, H * 0.79);
    ctx.lineTo(W + 30, H + 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Delicate elevated sky/road twilight bokeh rings along outer right periphery
    ctx.save();
    ctx.filter = 'blur(3px)';
    drawBokehRing(ctx, W * 0.85, H * 0.28, 24, 'rgba(240, 200, 172, 0.06)', 'rgba(248, 214, 188, 0.22)');
    drawBokehRing(ctx, W * 0.88, H * 0.50, 20, 'rgba(130, 218, 192, 0.05)', 'rgba(148, 232, 206, 0.21)');
    drawBokehRing(ctx, W * 0.84, H * 0.76, 30, 'rgba(236, 196, 134, 0.05)', 'rgba(244, 208, 148, 0.19)');
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a detached near-lens foreground plane sized for crisp optical parallax at `zNear`.
 * Call `frame.update(dollyT, smoothMx, smoothMy, explodeMix, calm, reduced)` each render frame.
 */
export function createNearLensFrame({
  variant,
  refWidth = 32.0,
  refHeight = 18.0,
  zNear = 6.0,
  dWide = 26.0,
  overscan = 1.16,
  renderOrder = 14,
}) {
  const tex = buildNearLensTexture(variant);
  const scaleAtWide = (dWide - zNear) / dWide;
  const w = refWidth * scaleAtWide * overscan;
  const h = refHeight * scaleAtWide * overscan;

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uMap: { value: tex },
      uOpacity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float a = tex.a * uOpacity;
        if (a < 0.004) discard;
        gl_FragColor = vec4(tex.rgb, a);
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  mesh.position.set(0, 0, zNear);
  mesh.renderOrder = renderOrder;

  function update(dollyT, smoothMx, smoothMy, explodeMix, calm, reduced = false) {
    const op = Math.max(0, 1.0 - explodeMix * 2.2) * calm;
    mesh.visible = op > 0.01;
    if (!mesh.visible) return;

    // Dramatic Dolly Zoom pull-through + opposing 3x–4x near-lens pointer glide (zero building drift!)
    const surgeZ = zNear + (1.0 - dollyT) * -2.2;
    const px = reduced ? 0 : -smoothMx * 0.85;
    const py = reduced ? 0 : smoothMy * 0.48;
    mesh.position.set(px, py, surgeZ);
    mat.uniforms.uOpacity.value = op * (0.76 + dollyT * 0.24);
  }

  return { mesh, mat, update };
}
