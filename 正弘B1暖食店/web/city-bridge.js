import { districtPrograms } from './programs.js'
import { acceptRoom } from './room-channel.js'

// This adapter runs only in the separately built district preview.
// A token identifies one physical place. The third 2p table is for walk-ins.
const tableByToken = new Map([
  ['LIVE_S03_2p_1', '01'],
  ['LIVE_S03_2p_2', '02'],
  ['LIVE_S03_4p_1', '04'],
  ['LIVE_S03_4p_2', '05'],
])
const entry = document.querySelector('#s03Entry')
const dialog = document.querySelector('#s03Dialog')
const frame = document.querySelector('#s03Frame')
const message = document.querySelector('#s03Message')
const notice = message.querySelector('span')
const loadingText = notice.textContent
let app = null,
  controller = null,
  ticket = null,
  assets = null,
  shell = null,
  deadline = null,
  loading = false

function currentTicket() {
  const current = controller?.read()
  if (!current || current.store !== 'S03' || !tableByToken.has(current.token)) return null
  return { ...current, no: tableByToken.get(current.token) }
}
function leave() {
  app?.pause()
  if (dialog.open) dialog.close()
  ticket = null
  entry.focus({ preventScroll: true })
}
function enter() {
  if (!dialog.open || !app) return
  message.hidden = true
  frame.focus()
  app.open(ticket)
}
function prepare() {
  if (app || (assets && shell)) return
  const parsed =
    document.readyState === 'loading'
      ? new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }))
      : Promise.resolve()
  // Retain the packed source until we know which window will own the
  // decoded buffers. A failed transfer must be retryable without a reload.
  assets ??= parsed.then(() => window.S03Decoder.loader().finish(true))
  shell ??= parsed.then(() =>
    window.S03Decoder.inflate(document.querySelector('#s03Payload').textContent).text(),
  )
  // A guided party can change destination before actually entering the store.
  assets.catch(() => {})
  shell.catch(() => {})
}
function failed(error) {
  clearTimeout(deadline)
  disconnect()
  loading = false
  app = null
  shell = null
  // The port may have transferred (and detached) the arrays. In direct
  // mode the packed source is gone and the decoded data is still valid.
  if (document.querySelector('#roomGLB')) assets = null
  frame.removeAttribute('srcdoc')
  message.hidden = false
  notice.textContent = error === 'timeout' ? '进入超时，可返回商圈重试。' : '载入失败，可返回商圈重试。'
  retry.hidden = false
}
const bridge = {
  programs: districtPrograms(),
  prepare,
  get active() {
    return dialog.open
  },
  profile: new URLSearchParams(location.search).has('profile'),
  async assets() {
    const payload = await assets
    window.S03Decoder.release()
    return payload
  },
  connect(adapter) {
    controller = adapter
    entry.disabled = false
  },
  ready(view) {
    clearTimeout(deadline)
    app = view
    if (dialog.open) enter()
    else app.pause()
    loading = false
    assets = null
    shell = null
    window.S03Decoder.release()
    document.querySelector('#s03Payload')?.remove()
  },
  failed,
  leave,
  async checkIn(id, token) {
    const t = currentTicket()
    if (!t || t.seated || t.id !== id || t.token !== token) return { ok: false, reason: '预留已过期或已改变' }
    return controller.submit(id, token)
  },
  arrive() {
    if (currentTicket()) openShop()
  },
}
window.__s03Zone = bridge
frame.shopHub = bridge
const disconnect = acceptRoom(frame, bridge, () => loading && assets)
const retry = message.querySelector('#s03Retry')
async function openShop() {
  ticket = currentTicket()
  if (document.pointerLockElement) document.exitPointerLock()
  if (!dialog.open) dialog.showModal()
  if (app) {
    enter()
    return
  }
  if (loading) return
  loading = true
  notice.textContent = loadingText
  retry.hidden = true
  try {
    prepare()
    const current = shell
    deadline = setTimeout(() => failed('timeout'), 30000)
    const page = await current
    if (shell === current && loading) frame.srcdoc = page
  } catch (e) {
    failed()
    console.error(e)
  }
}
entry.addEventListener('pointerdown', prepare)
entry.addEventListener('click', openShop)
dialog.addEventListener('cancel', (event) => {
  event.preventDefault()
  leave()
})
retry.addEventListener('click', openShop)
message.querySelector('#s03Back').addEventListener('click', leave)
