export const presets = {
  front: [[0, -7.55, 1.741], [0, 0.6, 1.82], 45],
  home: [[-3.801, -6.791, 1.694], [0.12, 0.98, 1.755], 46],
  door: [[-0.56, -0.86, 1.52], [0.651, 3.238, 1.386], 64],
  left: [[1.026, 1.411, 1.548], [-3.21, 3.918, 1.342], 49],
  desk: [[-0.523, 0.436, 1.59], [2.612, 1.242, 1.372], 44],
  right: [[0.122, 1.91, 1.522], [3.771, 3.965, 1.273], 46],
  meal: [[-1.961, 1.808, 1.494], [-3.417, 2.21, 0.856], 35],
  cook: [[0.17, 2.63, 1.489], [-0.14, 7.63, 1.662], 53],
  chef: [[0.208, 5.43, 1.61], [-0.173, 7.683, 1.544], 34],
}

export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const normAngle = (x) => Math.atan2(Math.sin(x), Math.cos(x))
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export function aim(pos, target, fov = 50) {
  const [x, y, z] = target.map((v, i) => v - pos[i])
  return [...pos, -Math.atan2(x, y), Math.atan2(z, Math.hypot(x, y)), fov]
}
export function view(key) {
  return aim(...presets[key])
}
// A tall phone crops the wide doorway to the aisle. Start just inside the
// threshold so the window, diners and a free table share the first view.
export function guestEntrance() {
  return aim([0.25, 1.48, 1.55], [3.14, 4.58, 1.215], 43)
}
export function tableView(t, seat = false) {
  const sign = Math.sign(t.x),
    shift = t.seats === 4 ? -0.335 : 0
  const v = seat
    ? [t.x - sign * (t.seats === 4 ? 0.764 : 0.742), t.y + shift, 1.202]
    : [sign * 1.69, t.y - (t.no === '01' ? 0.228 : 0.406), 1.41]
  return aim(v, [t.x, t.y + (seat ? shift * 0.71 : 0), seat ? 0.829 : 0.956], seat ? 66 : t.seats === 4 ? 43 : 39)
}
export const lift = aim([-6.95, -7.31, 1.594], [0.17, -0.44, 1.65], 56)
export const concourse = aim([-3.72, -5.36, 1.589], [0, 0.81, 1.65], 59)
export const approach = aim([-0.31, -3.08, 1.587], [0.224, 2.685, 1.708], 62)
export const checkin = aim([0.396, 1.16, 1.59], [2.442, 1.15, 1.34], 57)
export const inside = aim([-0.05, 1.19, 1.584], [0.35, 5.907, 1.489], 56)

export function canWalk(x, y) {
  if (y < -8.28 || y > 6.223 || Math.abs(x) > 10.66) return false
  if (y < -7.42 && Math.abs(x + 6.92) < 2.0) return false
  if (y <= -1.74) return true
  if (y < -0.42 && Math.abs(x) > 1.039) {
    if (Math.abs(x) > 5.73) return y < -0.79
    if (x < 0) return y < -1.49
    if (x < 2.648) return y < -1.49
    if (x > 3.01) return y < -1.56
    return y < -0.64
  }
  if (y < 0.539) return Math.abs(x) < 1.053
  if (y < 1.633) return x > -1.32 && x < 1.164
  if (y < 2.05) return x > -2.05 && x < 1.363
  if (y > 5.984) return Math.abs(x) < 1.887
  return Math.abs(x) < 2.066
}
function safe(a, b) {
  const n = Math.ceil(dist(a, b) * 16)
  for (let i = 1; i < n; i++) {
    const t = i / n
    if (!canWalk(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))) return false
  }
  return true
}
// Door, threshold, inner aisle. Only add a point where a straight segment would
// cut through a pane of glass, the entry plants, the host stand or a table.
export function connect(a, b) {
  if (safe(a, b)) return [b]
  const line = [
    aim([0, -2, 1.585], [0, 2, 1.595], 58),
    aim([0, 0.112, 1.585], [0, 4, 1.535], 57),
    aim([0, 2.23, 1.585], [0, 5, 1.5], 55),
  ]
  const exiting = a[1] > b[1]
  if (exiting) line.reverse()
  let last = a
  const via = []
  for (const p of line) {
    if (safe(last, b)) break
    if (!safe(last, p) || dist(last, p) < 0.05) continue
    if (exiting) p[3] = Math.PI
    via.push(p)
    last = p
  }
  if (!safe(last, b) && b[1] < -6.8) via.push(aim([0, -3.6, 1.585], [0, 0.25, 1.621], 52))
  return [...via, b]
}
export function makeMotion(start, steps, duration, done) {
  const segments = []
  let previous = start,
    time = 0
  for (const step of steps) {
    const [p, seconds, wait = 0, onEnter] = step
    const length = dist(previous, p)
    const turn = normAngle(p[3] - previous[3])
    const d = seconds ?? clamp(0.35 + 0.365 * length + 0.22 * Math.abs(turn), 0.62, 2.85)
    segments.push({ a: previous, b: p, begin: time, stop: time + d, end: time + d + wait, turn, onEnter })
    previous = p
    time += d + wait
  }
  const total = duration || time
  let index = -1
  return {
    total,
    done,
    at(t) {
      const sec = clamp(t / total, 0, 1) * time
      while (index < segments.length - 1 && (index === -1 || sec >= segments[index].end)) {
        index++
        segments[index].onEnter?.()
      }
      const seg = segments[index]
      const f = clamp((sec - seg.begin) / Math.max(0.001, seg.stop - seg.begin), 0, 1)
      const k = f * f * (3 - 2 * f)
      return seg.b.map((v, i) => seg.a[i] + (i === 3 ? seg.turn : v - seg.a[i]) * k)
    },
  }
}
export function present(camera, p) {
  camera.position.set(p[0], p[2], -p[1])
  camera.rotation.set(p[4], p[3], 0, 'YXZ')
  // Preserve the width of the subject on smaller displays without a fisheye.
  camera.fov = clamp(
    (2 * Math.atan(Math.tan((Math.PI * p[5]) / 360) * Math.max(1, Math.min(1.9, 1.66 / camera.aspect))) * 180) /
      Math.PI,
    29,
    91,
  )
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
