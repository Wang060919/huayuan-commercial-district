import { Vector2 } from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// The lit half-float color buffer contains every material slot, emissive source and specular reflection.
// UnrealBloomPass thresholds it before tone mapping and builds a five-level half-resolution blur pyramid.
export function createHDRBloom() {
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.36, 0.60, 1.13);
  // Keep a grazing GGX glint in the beauty frame. Its unresolved peak should not flood
  // a whole blur mip: bound only the light scattered by the lens, preserving its hue.
  bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(
    'gl_FragColor = mix( outputColor, texel, alpha );',
    `float peak = max(max(texel.r, texel.g), texel.b);
     float shoulder = max(peak - 2.35, 0.0);
     float opticalPeak = min(peak,2.35) + 2.8*(1.0-exp(-shoulder/2.8));
     texel.rgb *= opticalPeak / max(peak, .00001);
     gl_FragColor = mix(outputColor, texel, alpha);`
  );
  return bloom;
}
