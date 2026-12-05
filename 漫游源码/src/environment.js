import { Color, MathUtils } from 'three';

// Radiance values are scene-linear. The third key preserves the original blue-hour grade.
export const times = [
  {
    elevation: 24, night: 0, sun: 0xffedcc, sunlight: 3.05, hemi: 0xb9d9ff, ground: 0x786e61, skylight: .78, rim: .14, environment: .91,
    east: [.72, 1.02, 1.35], west: [1.26, 1.24, 1.13], scatter: [.08,.065,.042],
    upper: [.18,.49,.98], upperWest: [.38,.63,1.04], zenith: [.075,.29,.68],
    ribbon: [.12,.09,.05], below: [.21,.29,.37], haze: [.63,.84,1.06],
    cloud: [.94,1.06,1.16], edge: [.61,.58,.47], corona: [1.02,.85,.59], disc: [6.8,5.8,4.7],
  }, {
    elevation: 4.5, night: .4, sun: 0xff9b51, sunlight: 2.8, hemi: 0x9eabd2, ground: 0x49312e, skylight: .47, rim: .16, environment: .79,
    east: [.26,.33,.57], west: [1.37,.46,.12], scatter: [.23,.092,.081],
    upper: [.079,.13,.32], upperWest: [.29,.15,.23], zenith: [.031,.086,.24],
    ribbon: [.39,.13,.025], below: [.074,.066,.091], haze: [.46,.32,.33],
    cloud: [.19,.109,.095], edge: [.71,.28,.085], corona: [1.15,.46,.115], disc: [5.6,2.15,.49],
  }, {
    elevation: Math.atan2(151, Math.hypot(1050,368))*180/Math.PI, night: 1, sun: 0xff9254, sunlight: 1.48, hemi: 0x3b5896, ground: 0x111622, skylight: .26, rim: .18, environment: .66,
    east: [.083,.131,.233], west: [.515,.188,.108], scatter: [.120,.046,.086],
    upper: [.022,.039,.114], upperWest: [.078,.048,.130], zenith: [.009,.023,.077],
    ribbon: [.109,.032,.010], below: [.014,.023,.040], haze: [.105,.128,.19],
    cloud: [0,0,0], edge: [.145,.065,.046], corona: [.20,.073,.032], disc: [0,0,0],
  }, {
    elevation: 12, night: 1.15, sun: 0x97aed9, sunlight: .16, hemi: 0x4a6491, ground: 0x101523, skylight: .12, rim: .12, environment: .43,
    east: [.023,.037,.076], west: [.033,.045,.088], scatter: [.008,.008,.014],
    upper: [.007,.013,.039], upperWest: [.011,.018,.048], zenith: [.003,.007,.025],
    ribbon: [.009,.008,.012], below: [.006,.009,.018], haze: [.031,.046,.081],
    cloud: [0,0,0], edge: [.013,.018,.031], corona: [.006,.009,.019], disc: [0,0,0],
  },
];
for (const time of times) {
  for (const key of ['sun','hemi','ground']) time[key] = new Color(time[key]);
}
export const skies = ['east','west','scatter','upper','upperWest','zenith','ribbon','below','haze','cloud','edge','corona','disc'];
export const weatherPresets = { clear: [0,0,.67], wet: [1,0,1], drizzle: [1,1,1.25] };

// Keep independent clocks so changing the rain never restarts a sunset in progress.
export function transition(initial) {
  let from = initial.slice(), to = initial.slice(), start = -Infinity;
  const value = initial.slice();
  function sample(now) {
    const t = MathUtils.clamp((now-start)/1200,0,1);
    const ease = t*t*(3-2*t);
    for (let i=0;i<value.length;i++) value[i] = t===1 ? to[i] : MathUtils.lerp(from[i],to[i],ease);
    return value;
  }
  return { sample, active: now => now < start+1200,
    select(target,now) { from = sample(now).slice(); to = target.slice(); start = now; },
  };
}
