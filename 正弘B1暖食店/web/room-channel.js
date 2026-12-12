// A file preview can assign a different opaque origin to every nested
// document. In that case frameElement is null even for our own srcdoc.
// Give just the two ends of the visit a private MessagePort. The parent
// still owns all reservation state and revalidates every check-in.
const hello = 's03:connect'

export function roomLink() {
  const direct = window.frameElement?.shopHub
  if (direct || !document.body.hasAttribute('data-district')) return direct
  const { port1: port, port2 } = new MessageChannel()
  let view, resolveAssets, resolveCheckIn
  const assets = new Promise((resolve) => {
    resolveAssets = resolve
  })
  const link = {
    assets: () => assets,
    ready(api) {
      view = api
      port.postMessage({ type: 'ready' })
    },
    leave: () => port.postMessage({ type: 'leave' }),
    failed: () => port.postMessage({ type: 'failed' }),
    checkIn(id, token) {
      return new Promise((resolve) => {
        resolveCheckIn = resolve
        port.postMessage({ type: 'checkIn', id, token })
      })
    },
  }
  port.onmessage = ({ data }) => {
    switch (data.type) {
      case 'assets':
        link.profile = data.profile
        resolveAssets(data.payload)
        resolveAssets = null
        break
      case 'open':
        view.open(data.ticket)
        break
      case 'pause':
        view.pause()
        break
      case 'checked':
        resolveCheckIn?.(data.result)
        resolveCheckIn = null
        break
    }
  }
  port.onmessageerror = link.failed
  window.parent.postMessage(hello, '*', [port2])
  return link
}

export function acceptRoom(frame, bridge, pendingAssets) {
  let channel
  window.addEventListener('message', async (event) => {
    if (event.source !== frame.contentWindow || event.data !== hello || channel) return
    const port = event.ports[0]
    const pending = pendingAssets()
    if (!port || !pending) return
    channel = port
    port.onmessageerror = bridge.failed
    port.onmessage = async ({ data }) => {
      if (port !== channel) return
      switch (data.type) {
        case 'ready':
          bridge.ready({
            open: (ticket) => port.postMessage({ type: 'open', ticket }),
            pause: () => port.postMessage({ type: 'pause' }),
          })
          break
        case 'leave':
          bridge.leave()
          break
        case 'failed':
          bridge.failed()
          break
        case 'checkIn': {
          let result
          try {
            result = await bridge.checkIn(data.id, data.token)
          } catch {
            result = { ok: false, reason: '请返回商圈确认预留状态' }
          }
          if (channel === port) port.postMessage({ type: 'checked', result })
          break
        }
      }
    }
    try {
      const payload = await pending
      if (port !== channel) return
      // Move the decoded meshes, HDR probe and bitmaps without cloning them.
      // Blob textures on browsers without createImageBitmap are cloneable.
      const transfer = payload.groups.flatMap(({ arrays }) => Object.values(arrays).map((a) => a.buffer))
      if (payload.probe) transfer.push(payload.probe)
      for (const image of payload.images)
        if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) transfer.push(image)
      port.postMessage({ type: 'assets', payload, profile: bridge.profile }, transfer)
    } catch (error) {
      if (port === channel) bridge.failed(error)
    }
  })
  return () => {
    channel?.close()
    channel = null
  }
}
