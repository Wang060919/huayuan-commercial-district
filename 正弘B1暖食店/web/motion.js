import { overlook } from './overlook.js'
import * as THREE from 'three'
import { V } from './room.js'
import { aim, clamp, dist, present, makeMotion, connect, canWalk, tableView, view } from './poses.js'

export function movement(room, canvas, changed, select, hover) {
  const { camera, tables, renderer } = room
  const overview = overlook(room)
  const keys = new Set()
  let pose = view('home'),
    motion,
    dragging,
    stick = [0, 0],
    seated = null
  let paused = false,
    dirty = true,
    last = performance.now(),
    elapsed = 0,
    lastImage = 0,
    animating = false
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const progress = document.querySelector('#progress')
  const bar = progress.querySelector('i')
  const ray = new THREE.Raycaster()
  const pickers = [...tables.values()].map((table) => ({
    table,
    box: new THREE.Box3().setFromCenterAndSize(
      V([table.x, table.y, 0.675]),
      V([table.width + 0.58, -table.depth - 0.06, 0.734]),
    ),
  }))
  const destination = new THREE.Vector3()
  function pick(clientX, clientY) {
    if (pose[1] < -0.35) return null
    ray.setFromCamera(
      { x: (clientX / canvas.clientWidth) * 2 - 1, y: 1 - (clientY / canvas.clientHeight) * 2 },
      camera,
    )
    let closest = 7,
      selected
    for (const { table, box } of pickers) {
      if (!ray.ray.intersectBox(box, destination)) continue
      const d = destination.distanceTo(ray.ray.origin)
      if (d < closest) {
        closest = d
        selected = table
      }
    }
    return selected
  }
  function cancel(notify = true) {
    motion = null
    progress.style.opacity = 0
    hover(null)
    if (notify) changed('manual')
    dirty = true
  }
  function stand() {
    if (!seated) return
    const t = seated
    pose = tableView(t)
    seated = null
    document.body.classList.remove('sitting')
    dirty = true
  }
  function stop() {
    keys.clear()
    stick = [0, 0]
    dragging = null
    canvas.classList.remove('dragging')
    cancel(false)
  }
  function set(p) {
    stop()
    seated = null
    document.body.classList.remove('sitting')
    pose = p.slice()
    draw()
  }
  function play(steps, onDone, duration) {
    stop()
    stand()
    const intro = connect(pose, steps[0][0])
      .slice(0, -1)
      .map((p) => [p])
    motion = makeMotion(pose, [...intro, ...steps], duration, onDone)
    elapsed = 0
    progress.style.opacity = 1
    bar.style.transform = 'scaleX(0)'
    if (reduced && !duration && steps.length === 1) elapsed = motion.total
  }
  function sit(t) {
    stop()
    seated = t
    document.body.classList.add('sitting')
    pose = tableView(t, true)
    draw()
  }
  const draw = () => {
    if (paused) return
    if (overview.active) {
      overview.draw()
      dirty = false
      return
    }
    present(camera, pose)
    animating = room.effects(performance.now() * 0.001, pose, !reduced)
    room.draw()
    dirty = false
    lastImage = performance.now()
  }
  function step(dx, dy) {
    const yaw = pose[3],
      x = Math.cos(yaw) * dx - Math.sin(yaw) * dy,
      y = Math.sin(yaw) * dx + Math.cos(yaw) * dy
    const n = Math.ceil(Math.hypot(x, y) / 0.061)
    for (let i = 0; i < n; i++) {
      if (canWalk(pose[0] + x / n, pose[1])) pose[0] += x / n
      if (canWalk(pose[0], pose[1] + y / n)) pose[1] += y / n
    }
    dirty = true
  }
  function frame(now) {
    requestAnimationFrame(frame)
    const dt = clamp((now - last) * 0.001, 0, 0.12)
    last = now
    if (paused || document.hidden) return
    if (overview.active) {
      if (dirty) draw()
      return
    }
    if (motion) {
      elapsed += dt
      const active = motion
      pose = active.at(elapsed)
      bar.style.transform = 'scaleX(' + Math.min(elapsed / active.total, 1) + ')'
      dirty = true
      if (elapsed >= active.total) {
        const done = active.done
        cancel(false)
        done?.()
      }
    }
    const pressed = (a, b) => +(keys.has(a) || keys.has(b))
    const x = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft') + stick[0]
    const y = pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown') + stick[1]
    if (x || y) {
      const speed = (dt * (keys.has('ShiftLeft') ? 3.17 : 1.81)) / Math.max(1, Math.hypot(x, y))
      step(speed * x, speed * y)
    }
    room.directions?.update(reduced ? 0 : now * 0.001)
    if (dirty || (animating && now - lastImage > 52)) draw()
  }
  function walkStart() {
    stand()
    cancel()
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return
    hover(null)
    dragging = { px: e.clientX, py: e.clientY, yaw: pose[3], pitch: pose[4], moved: false }
    canvas.setPointerCapture(e.pointerId)
    canvas.classList.add('dragging')
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!e.isPrimary) return
    if (overview.active) {
      if (dragging) {
        overview.rotate(e.clientX - dragging.px, e.clientY - dragging.py)
        dragging.px = e.clientX
        dragging.py = e.clientY
        dirty = true
      }
      return
    }
    if (!dragging) {
      if (e.pointerType === 'mouse' && !motion) hover(pick(e.clientX, e.clientY), e)
      return
    }
    const dx = e.clientX - dragging.px,
      dy = e.clientY - dragging.py
    if (Math.hypot(dx, dy) <= 4 && !dragging.moved) return
    if (!dragging.moved) cancel()
    dragging.moved = true
    const rate = ((camera.fov / 53) * 1.62) / canvas.clientHeight
    pose[3] = dragging.yaw + dx * rate
    pose[4] = clamp(dragging.pitch + dy * rate, -1.22, 1.12)
    dirty = true
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !dragging) return
    canvas.classList.remove('dragging')
    if (!dragging.moved && !overview.active) {
      const t = pick(e.clientX, e.clientY)
      if (t) select(t)
      else if (motion) cancel()
      else changed('tap')
    }
    dragging = null
  })
  canvas.addEventListener('lostpointercapture', () => {
    dragging = null
    canvas.classList.remove('dragging')
  })
  canvas.addEventListener('pointerleave', () => hover(null))
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (overview.active) {
        overview.rotate(0, e.deltaY * 0.32)
        dirty = true
        return
      }
      if (e.ctrlKey || e.altKey || seated) {
        cancel()
        pose[5] = clamp(pose[5] + e.deltaY * 0.038, 31, 75)
      } else {
        walkStart()
        step(0, -clamp(e.deltaY * (e.deltaMode === 1 ? 0.084 : 0.0037), -0.66, 0.66))
      }
    },
    { passive: false },
  )
  const pad = document.querySelector('#joystick'),
    thumb = pad.firstElementChild
  let pointer
  function moveStick(e) {
    if (e.pointerId !== pointer) return
    const bounds = pad.getBoundingClientRect()
    const x = e.clientX - bounds.x - bounds.width / 2,
      y = e.clientY - bounds.y - bounds.height / 2
    const den = Math.max(Math.hypot(x, y), 31)
    stick = [x / den, -y / den]
    thumb.style.transform = 'translate(' + stick[0] * 24 + 'px,' + -stick[1] * 24 + 'px)'
  }
  pad.addEventListener('pointerdown', (e) => {
    pointer = e.pointerId
    pad.setPointerCapture(pointer)
    walkStart()
    moveStick(e)
  })
  pad.addEventListener('pointermove', moveStick)
  pad.addEventListener('lostpointercapture', () => {
    pointer = null
    stick = [0, 0]
    thumb.style.transform = ''
  })
  window.addEventListener('keydown', (e) => {
    if (paused || overview.active || e.ctrlKey || e.metaKey || e.altKey) return
    if (
      ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowRight', 'ArrowLeft'].includes(e.code)
    ) {
      e.preventDefault()
      if (!e.repeat) walkStart()
      keys.add(e.code)
    } else if (e.code === 'ShiftLeft') keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => {
    keys.clear()
    stick = [0, 0]
  })
  window.addEventListener('resize', () => {
    dirty = true
  })
  const pause = (flag) => {
    paused = flag
    keys.clear()
    if (!flag) {
      room.resize()
      dirty = true
    }
  }
  requestAnimationFrame(frame)
  function plan(flag) {
    if (overview.active === flag) return
    overview.set(flag)
    keys.clear()
    stick = [0, 0]
    hover(null)
    dirty = true
  }
  return {
    draw,
    play,
    stop,
    plan,
    sit,
    stand,
    set,
    cancel,
    pause,
    get pose() {
      return pose
    },
    get running() {
      return !!motion
    },
    get seated() {
      return seated
    },
    get paused() {
      return paused
    },
    get info() {
      return renderer.info
    },
  }
}
