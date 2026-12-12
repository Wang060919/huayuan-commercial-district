import * as THREE from 'three'

// The two complete place settings on 04 are the showroom sample. In the live
// preview, move them to the actual confirmed table using its own width and side.
// The empty setting is copied from 05, whose table has the same dimensions as 04.
export function prepareService(scene, tables, pieces) {
  const templates = new Map()
  const up = new THREE.Vector3(0, 1, 0)
  for (const { mesh, meta } of pieces) {
    const { tableNo: no, side } = meta
    const key = no + '/' + side
    if (!templates.has(key)) {
      const group = new THREE.Group()
      group.userData = { no, side }
      templates.set(key, group)
    }
    templates.get(key).add(mesh)
  }
  function place(group, no, side) {
    const anchor = (id, s) => {
      const t = tables.get(id)
      return new THREE.Vector3(t.x + s * (0.5 * t.width - 0.209), 0, -t.y + (t.seats === 4 ? 0.367 : 0))
    }
    const initial = group.userData
    const angle = ((side - initial.side) * Math.PI) / 2
    const original = anchor(initial.no, initial.side).applyAxisAngle(up, angle)
    group.position.copy(anchor(no, side).sub(original))
    group.rotation.y = angle
  }
  const empty = new Map()
  const meals = []
  for (const [k, node] of templates) {
    if (node.userData.no === '04') meals.push(node)
    else empty.set(k, node)
  }
  if (templates.size !== 8 || meals.length !== 2) throw Error('出品挂接点缺失')
  for (const side of [-1, 1]) {
    const clone = empty.get('05/' + side).clone()
    place(clone, '04', side)
    empty.set('04/' + side, clone)
  }
  ;[...empty.values(), ...meals].forEach((node) => scene.add(node))
  let serving = null
  function show(no) {
    serving = no
    for (const [key, node] of empty) node.visible = !key.startsWith(no + '/')
    for (const meal of meals) {
      meal.visible = !!no
      if (no) place(meal, no, meal.userData.side * (tables.get(no).x < 0 ? 1 : -1))
    }
  }
  show('04')
  return {
    show,
    get table() {
      return serving
    },
  }
}
