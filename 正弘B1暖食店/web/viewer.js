import { makeDirections } from './directions.js'
import { createRoom } from './room.js'
import {
  aim,
  clamp,
  checkin,
  lift,
  concourse,
  approach,
  inside,
  view,
  tableView,
  connect,
  guestEntrance,
} from './poses.js'
import { movement } from './motion.js'
import { roomLink } from './room-channel.js'

const $ = (sel) => document.querySelector(sel)
const all = (sel) => [...document.querySelectorAll(sel)]
const canvas = $('canvas')
const link = __S03_GUEST__ ? null : roomLink()
if (__S03_GUEST__) window.parent.postMessage('s03:loading', '*')
const names = { home: '门前', door: '入店', desk: '核销台', left: '卡座', right: '月窗', cook: '明档' }
const icons = {
  plan: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M10 3v18M10 12h11"/>',
  hide: '<path d="m3 3 18 18M10 5.4a10.3 10.3 0 0 1 2-.2c5.5 0 9.7 6.8 9.7 6.8a22 22 0 0 1-3.2 3.8M6.2 6.4a23 23 0 0 0-4 5.6s4.3 6.8 9.8 6.8c1.4 0 2.6-.3 3.9-.9M9 9.3a4 4 0 0 0 5.6 5.6"/>',
  show: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  expand: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
  compress: '<path d="M3 8h5V3M21 8h-5V3M8 21v-5H3M21 16h-5v5"/>',
  help: '<circle cx="12" cy="12" r="9.2"/><path d="M9.3 9a2.7 2.7 0 1 1 4.3 2.2c-1 .7-1.6 1-1.6 2.5M12 17h.01"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  play: '<path d="M6 4v16l14-8z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
}
const icon = (name) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + icons[name] + '</svg>'
all('[data-icon]').forEach((b) => b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon)))
$('#toCity').hidden = !link
document.body.classList.toggle('linked', !!link)

function init(room) {
  const { tables } = room
  const directions = makeDirections(room.scene)
  room.directions = directions
  let guided = false,
    selected = null,
    visit = null,
    phase = '',
    pending = false
  const map = $('#map'),
    help = $('#tips'),
    tour = $('#tour'),
    action = $('#action'),
    route = $('#route'),
    hint = $('#hint')
  const nav = movement(room, canvas, changed, choose, hover)
  function panels(p = null) {
    map.hidden = map !== p
    help.hidden = help !== p
    nav.plan(!map.hidden)
    $('#floorplan').setAttribute('aria-expanded', String(!map.hidden))
    $('#help').setAttribute('aria-expanded', String(!help.hidden))
  }
  function stage(key) {
    all('#views button').forEach((b) => {
      const current = b.dataset.key === key
      b.classList.toggle('current', current)
      if (current) b.setAttribute('aria-current', 'location')
      else b.removeAttribute('aria-current')
    })
  }
  function selectTable(no) {
    selected = no
    all('#plan button').forEach((b) => b.classList.toggle('current', b.dataset.no === no))
  }
  function status(title, note = '', label = '', cb = null, closable = true) {
    $('#routeTitle').textContent = title
    $('#routeNote').textContent = note
    $('#routeNote').hidden = !note
    action.textContent = label
    action.onclick = cb
    action.hidden = !label
    action.disabled = false
    $('#dismiss').hidden = !closable
    route.hidden = !title
  }
  function toggleGuide(flag) {
    guided = flag
    tour.innerHTML = flag ? icon('stop') + '停止导览' : icon('play') + '跟随导览'
  }
  function changed(reason) {
    panels()
    if (reason === 'tap') return
    directions.clear()
    stage(null)
    if (guided) toggleGuide(false)
    if (visit && phase === 'arriving') {
      phase = 'paused'
      status('正弘 B1 · 继续入店', '前往右侧迎宾台核销', '继续引导', arrive, false)
    } else if (visit && phase === 'ready') {
      phase = 'paused'
      status('已抵达暖食', '回到迎宾台完成模拟核销', '去核销', arrive, false)
    } else if (phase === 'paused' || pending) {
      return
    } else if (!nav.seated) {
      status('')
      selectTable(null)
    }
  }
  function hover(t, e) {
    canvas.classList.toggle('target', !!t)
    hint.hidden = !t
    if (!t) return
    hint.style.left = clamp(e.clientX, 98, innerWidth - 98) + 'px'
    hint.style.top = Math.max(69, e.clientY - 7) + 'px'
    hint.textContent = t.no + ' 桌 · ' + t.seats + ' 人' + (t.no === '03' ? ' · 用餐中' : '')
  }
  function preset(key) {
    if (__S03_GUEST__ && key === 'door' && innerHeight > innerWidth * 1.2) return guestEntrance()
    return view(key)
  }
  function moveto(key) {
    if (pending) return
    nav.stand()
    changed('move')
    stage(key)
    nav.play([[preset(key)]])
  }
  function seatStatus(t) {
    const real = visit && visit.no === t.no && phase === 'seated'
    status(
      (real ? '已模拟核销 · ' : '') + t.no + ' 桌 · ' + t.seats + ' 人席',
      real
        ? room.service.table === t.no
          ? '招牌焖饭与菌菇例汤已上桌'
          : '已带到预留桌位'
        : '就座视角 · 拖动环顾四周',
      '离座',
      () => {
        nav.stand()
        status('')
        selectTable(null)
      },
      false,
    )
  }
  function sit(t) {
    directions.clear()
    nav.sit(t)
    seatStatus(t)
    requestAnimationFrame(nav.draw)
  }
  function choose(t, following = false) {
    if (!t || pending) return
    panels()
    hover(null)
    if (visit && phase !== 'seated' && phase !== 'ended') {
      if (t.no === visit.no) arrive()
      else status('已预留 ' + visit.no + ' 桌', '请先前往迎宾台模拟核销', '前往核销', arrive, false)
      return
    }
    toggleGuide(false)
    stage(t.seats === 4 ? 'left' : 'right')
    selectTable(t.no)
    directions.clear()
    const busy = t.no === '03'
    const label = t.no + ' 桌 · ' + (t.seats === 4 ? '四人卡座' : '双人座')
    const detail = busy ? '现场食客正在用餐' : t.seats === 4 ? '山水画旁的皮质卡座' : '月窗旁的独立木椅'
    if (following) {
      directions.seat(t)
      status('已模拟核销', '正前往 ' + label, '', null, false)
    } else status(label, detail, busy ? '' : '就座视角', () => sit(t))
    const target = tableView(t)
    const steps = []
    if (following) {
      const side = Math.sign(t.x)
      steps.push([aim([0.01, Math.max(1.78, t.y - 1.05), 1.55], [side * 2.4, t.y, 1.024], 54), 1.17])
    }
    steps.push([target, following ? 1.83 : undefined, following ? 0.35 : 0])
    nav.play(steps, () => {
      if (following) sit(t)
    })
  }
  function makePlan() {
    for (const t of tables.values()) {
      const b = document.createElement('button')
      b.dataset.no = t.no
      b.innerHTML = t.no + '<small>' + t.seats + '人</small>'
      b.setAttribute('aria-label', t.no + ' 桌 ' + t.seats + '人' + (t.no === '03' ? ' 用餐中' : ''))
      b.classList.toggle('busy', t.no === '03')
      b.classList.toggle('large', t.seats === 4)
      b.onclick = () => choose(t)
      $('#plan').append(b)
    }
  }
  function showcase() {
    if (pending) return
    if (guided) {
      nav.cancel()
      return
    }
    if (visit && phase !== 'seated' && phase !== 'ended') {
      arrive()
      return
    }
    nav.stand()
    selectTable(null)
    panels()
    status('')
    toggleGuide(true)
    // Framing shots are linked by the actual glazing gap and the centre of the aisle.
    const scene = (k, p, d, hold) => [p, d, hold, () => stage(k)]
    const steps = [
      scene('home', view('home'), 1.84, 0.81),
      scene('home', approach, 2.85, 0.41),
      scene('door', view('door'), 1.92, 0.68),
      scene('desk', checkin, 2.43, 1.18),
      scene('door', inside, 1.79, 0.46),
      scene('left', view('left'), 1.96, 0.9),
      scene('left', view('meal'), 2.58, 1.65),
      scene('cook', aim([-0.3, 2.381, 1.517], [0.07, 6.671, 1.438], 54), 2.17, 0.75),
      scene('cook', view('chef'), 2.88, 1.23),
      scene('right', aim([0.22, 4.12, 1.503], [3.61, 4.626, 1.201], 54), 2.07, 0.73),
      scene('right', view('right'), 2.79, 0.93),
      scene('right', tableView(tables.get('02')), 1.85, 0.93),
    ]
    if (nav.pose[1] > 0.1) steps[0][1] = undefined
    nav.play(
      steps,
      () => {
        toggleGuide(false)
        choose(tables.get('02'))
      },
      31,
    )
  }
  // A live ticket is owned exclusively by the district controller. The room
  // only mirrors its token, and requests check-in after an explicit click.
  function placeMeal() {
    room.service.show(!visit ? '04' : visit.seated && visit.combo === 'S03-C1' ? visit.no : null)
  }
  function ready() {
    directions.clear()
    if (!visit) return
    if (visit.seated) {
      phase = 'seated'
      choose(tables.get(visit.no), true)
      return
    }
    phase = 'ready'
    const note = visit.preorder || '迎宾台 · 仅模拟，无支付'
    status(
      visit.no + ' 桌 · ' + tables.get(visit.no).seats + ' 人席已预留',
      note,
      '模拟核销入座',
      checkIn,
      false,
    )
  }
  async function checkIn() {
    if (pending || !visit || phase !== 'ready') return
    pending = true
    action.disabled = true
    action.textContent = '正在核销'
    try {
      const answer = await link.checkIn(visit.id, visit.token)
      if (!answer.ok) {
        phase = 'ended'
        status('未完成核销', answer.reason || '预留状态已改变', '返回商圈', link.leave, false)
        return
      }
      visit.seated = true
      placeMeal()
      phase = 'seated'
      pending = false
      choose(tables.get(visit.no), true)
    } catch {
      phase = 'ended'
      status('核销状态需确认', '请返回查看商圈内的预留状态', '返回商圈', link.leave, false)
    } finally {
      pending = false
      action.disabled = false
    }
  }
  function arrive(fromLift = false) {
    if (!visit || pending || phase === 'seated') return
    panels()
    toggleGuide(false)
    phase = 'arriving'
    directions.entrance()
    const steps = []
    if (fromLift === true) {
      nav.set(lift)
      stage('home')
      status('正弘 B1 · 直梯出口', '沿室内连廊前往暖食', '跳至迎宾台', skip, false)
      steps.push(
        [concourse, 2.33, 0.23],
        [approach, 2.57, 0.26],
        [
          view('door'),
          1.67,
          0.35,
          () => {
            stage('door')
            status('已到暖食 · 右侧核销', '已预留 ' + visit.no + ' 桌', '跳至迎宾台', skip, false)
          },
        ],
      )
    } else status('前往迎宾台', '已预留 ' + visit.no + ' 桌', '跳至迎宾台', skip, false)
    steps.push([checkin, 1.92, 0.18, () => stage('desk')])
    nav.play(steps, ready)
  }
  function skip() {
    directions.clear()
    nav.set(checkin)
    stage('desk')
    ready()
  }
  function open(ticket) {
    nav.pause(false)
    visit = ticket
    phase = ''
    pending = false
    placeMeal()
    directions.clear()
    panels()
    toggleGuide(false)
    visibility(true)
    selectTable(visit?.no)
    $('#mapNote').textContent = visit
      ? '商圈随行 · ' + visit.no + ' 桌' + (visit.seated ? '已核销' : '已预留')
      : '拖动旋转 · 点击桌号看座位 · 03 桌用餐中'
    if (visit?.seated) {
      phase = 'seated'
      const t = tables.get(visit.no)
      stage(t.seats === 4 ? 'left' : 'right')
      sit(t)
    } else if (visit) {
      arrive(true)
    } else {
      status('')
      const first = __S03_GUEST__ ? 'door' : 'home'
      stage(first)
      nav.set(preset(first))
    }
    // In an isolated preview the host has already focused the iframe. The
    // inner document may not steal focus after asynchronous loading.
    if (!__S03_GUEST__ && (window.parent === window || window.frameElement))
      canvas.focus({ preventScroll: true })
    // A static view has no animation to redraw it. The first synchronous
    // WebGL frame can be discarded while the iframe or overlay is hidden.
    // Present again on the first visible frame, including on re-entry.
    if (!visit) requestAnimationFrame(nav.draw)
  }
  function visibility(show) {
    $('#hud').hidden = !show
    $('#restore').hidden = show
    if (!show) panels()
  }
  function full() {
    const request = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen?.()
    request?.catch(() => {})
  }
  document.addEventListener('fullscreenchange', () => {
    $('#fullscreen').innerHTML = icon(document.fullscreenElement ? 'compress' : 'expand')
  })
  all('[data-key]').forEach((b) => (b.onclick = () => moveto(b.dataset.key)))
  all('[data-close]').forEach((b) => (b.onclick = () => panels()))
  $('#floorplan').onclick = () => panels(map.hidden ? map : null)
  $('#help').onclick = () => panels(help.hidden ? help : null)
  $('#hide').onclick = () => visibility(false)
  $('#restore').onclick = () => visibility(true)
  $('#fullscreen').onclick = full
  $('#dismiss').onclick = () => {
    status('')
    selectTable(null)
  }
  $('#tour').onclick = showcase
  if (link)
    $('#toCity').onclick = () => {
      if (!pending) link.leave()
    }
  window.addEventListener('keydown', (e) => {
    if (e.repeat || nav.paused || e.metaKey || e.altKey || e.ctrlKey) return
    const k = e.key.toLowerCase()
    if (k === 'escape') {
      if ($('#hud').hidden) visibility(true)
      else if (!map.hidden || !help.hidden) panels()
      else if (nav.running) nav.cancel()
      else if (nav.seated) {
        nav.stand()
        status('')
        selectTable(null)
      } else if (!route.hidden && !$('#dismiss').hidden) status('')
      else if (link && !pending) link.leave()
      else if (__S03_GUEST__) window.parent.postMessage('s03:exit', '*')
    }
    if (k === 'h') visibility($('#hud').hidden)
    if (k === 'f') full()
    if (/^[1-6]$/.test(k)) moveto(Object.keys(names)[+k - 1])
  })
  makePlan()
  if (link)
    link.ready({
      open,
      pause: () => {
        nav.stop()
        nav.pause(true)
      },
    })
  else open(null)
  if (location.search.includes('profile=1') || link?.profile) {
    window.s03 = {
      pose: (k) => {
        nav.set(view(k))
        stage(k)
      },
      get info() {
        return nav.info
      },
      get eye() {
        return nav.pose
      },
      get running() {
        return nav.running
      },
      get served() {
        return room.service.table
      },
      get ticket() {
        return visit
      },
      get phase() {
        return phase
      },
      tables: [...tables.values()],
    }
  }
  $('#loading').classList.add('done')
  if (__S03_GUEST__) {
    // This frame is a read-only visit. Only exchange presentation events,
    // never the consumer's queue number, order or reservation.
    window.addEventListener('message', (event) => {
      if (event.source !== window.parent) return
      if (event.data === 's03:pause') nav.pause(true)
      if (event.data === 's03:resume') {
        nav.pause(false)
        requestAnimationFrame(nav.draw)
      }
    })
    canvas.addEventListener('webglcontextlost', () => window.parent.postMessage('s03:failed', '*'))
    requestAnimationFrame(() => window.parent.postMessage('s03:ready', '*'))
  }
}
try {
  const payload = link ? link.assets() : window.s03Assets
  delete window.s03Assets
  init(await createRoom(canvas, payload))
} catch (error) {
  if (__S03_GUEST__) window.parent.postMessage('s03:failed', '*')
  else console.error(error)
  link?.failed()
  $('#loading span').textContent = '无法加载三维场景，请检查浏览器的 WebGL 2 支持。'
  $('#loading i').hidden = true
  $('#retry').textContent = link ? '返回商圈' : '重新加载'
  $('#retry').hidden = false
  $('#retry').onclick = () => (link ? link.leave() : location.reload())
}
