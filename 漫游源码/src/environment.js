import { Color, MathUtils } from 'three';

// Radiance values are scene-linear. Azimuth is measured from +X towards +Z.
export const times = [
  {
    elevation: 54, azimuth: 34, night: 0, sun: 0xffefd6, sunlight: 4.21, hemi: 0xebf0ff, ground: 0xa6a09b, skylight: .94, rim: .12, environment: .83,
    east: [.59,.78,1.05], west: [.97,1.03,1.09], scatter: [.08,.065,.042],
    upper: [.165,.405,.81], upperWest: [.35,.57,.91], zenith: [.12,.33,.66],
    ribbon: [.12,.09,.05], below: [.21,.29,.37], haze: [.63,.84,1.06],
    cloud: [.72,.83,.91], edge: [.43,.42,.36], corona: [.78,.71,.57], disc: [6.4,5.6,4.8],
  }, {
    elevation: 6, azimuth: 177, night: .4, sun: 0xff9b51, sunlight: 1.46, hemi: 0xbccbeb, ground: 0x8e7471, skylight: .77, rim: .16, environment: .88,
    east: [.26,.33,.57], west: [1.37,.46,.12], scatter: [.23,.092,.081],
    upper: [.079,.13,.32], upperWest: [.29,.15,.23], zenith: [.031,.086,.24],
    ribbon: [.39,.13,.025], below: [.14,.12,.143], haze: [.46,.32,.33],
    cloud: [.19,.109,.095], edge: [.71,.28,.085], corona: [1.15,.46,.115], disc: [5.6,2.15,.49],
  }, {
    elevation: 1.8, azimuth: 218, night: 1, sun: 0xffae71, sunlight: .16, hemi: 0x80caff, ground: 0x667883, skylight: 1.02, rim: .08, environment: .97,
    east: [.143,.202,.361], west: [.615,.26,.26], scatter: [.42,.125,.12],
    upper: [.138,.162,.308], upperWest: [.53,.222,.32], zenith: [.069,.096,.255],
    ribbon: [.058,.024,.013], below: [.093,.148,.203], haze: [.19,.26,.415],
    cloud: [.053,.061,.061], edge: [.074,.037,.043], corona: [.072,.025,.021], disc: [0,0,0],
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
// Wet film, rain rate, fog density multiplier and snow cover. Meltwater
// remains visible in the wheel paths and on heavily travelled paving.
export const weatherPresets = {
  clear: [0, 0, .67, 0],
  wet: [1, 0, 1, 0],
  drizzle: [1, 1, 1.25, 0],
  snow: [.68, 0, 2.1, 1],
};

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
