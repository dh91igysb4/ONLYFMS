import {
  CanvasTexture, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, OrthographicCamera, PlaneGeometry, Scene, SRGBColorSpace,
  WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Spot } from './trayLayout.ts'
import { BEVEL, FACES, place, rest, separateRolls, SIDE, TILT, toss, WIDTH } from './diceMotion.ts'
import { PIPS } from './pips.ts'

function surface(width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas unavailable')
  return ctx
}

// 여섯 면을 한 장에 그린다. 색과 별도로 음각 높이를 기록해 회전할 때 홈에 빛이 맺힌다.
function ivory() {
  const size = 160
  const ink = surface(3 * size, 2 * size)
  const bump = surface(3 * size, 2 * size)
  ink.fillStyle = '#fff6dc'
  bump.fillStyle = 'white'
  for (const ctx of [ink, bump]) ctx.fillRect(0, 0, size * 3, size * 2)
  FACES.forEach((face, i) => {
    for (const p of PIPS[face]) {
      const x = size * (i % 3 + 0.5 + (p % 3 - 1) * 0.245)
      const y = size * (Math.floor(i / 3) + 0.5 + (Math.floor(p / 3) - 1) * 0.245)
      const r = size * (face === 1 ? 0.135 : 0.085)
      const well = bump.createRadialGradient(x, y, 0, x, y, r * 1.13)
      well.addColorStop(0, '#111')
      well.addColorStop(0.75, '#444')
      well.addColorStop(1, '#fff')
      bump.fillStyle = well
      bump.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4)
      ink.fillStyle = face === 1 ? '#b22b20' : '#121929'
      ink.beginPath()
      ink.arc(x, y, r, 0, Math.PI * 2)
      ink.fill()
    }
  })
  const map = new CanvasTexture(ink.canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  const bumpMap = new CanvasTexture(bump.canvas)
  const geometry = new RoundedBoxGeometry(SIDE, SIDE, SIDE, 3, BEVEL)
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i * 6 / uv.count)
    uv.setXY(i, (face % 3 + uv.getX(i)) / 3, (1 - Math.floor(face / 3) + uv.getY(i)) / 2)
  }
  const material = new MeshStandardMaterial({ map, bumpMap, bumpScale: 0.022, roughness: 0.39 })
  return { geometry, material, map, bumpMap }
}

function contactShadow() {
  const ctx = surface(128, 128)
  ctx.shadowColor = 'black'
  ctx.shadowBlur = 15
  ctx.shadowOffsetX = 128
  ctx.beginPath()
  ctx.roundRect(31 - 128, 31, 66, 66, 17)
  ctx.fill()
  return new CanvasTexture(ctx.canvas)
}

export type DiceTray = ReturnType<typeof createDiceTray>

export function createDiceTray(canvas: HTMLCanvasElement, fallback: () => void) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  const scene = new Scene()
  const width = WIDTH
  const camera = new OrthographicCamera(-width / 2, width / 2, 2, -2, 0.1, 30)
  camera.position.set(0, 10 + SIDE / 2, 10 * TILT)
  camera.lookAt(0, SIDE / 2, 0)
  const key = new DirectionalLight(0xfff4e9, 2.05)
  key.position.set(-4, 8, 2)
  const rim = new DirectionalLight(0xfff2d6, 1.35)
  rim.position.set(4, 3, -7)
  scene.add(key, rim, new HemisphereLight(0xf4faff, 0x699b96, 1.55))
  const { geometry, material, map, bumpMap } = ivory()
  const plane = new PlaneGeometry(2, 2)
  const shade = contactShadow()
  const dice = Array.from({ length: 5 }, () => {
    const die = new Mesh(geometry, material)
    const shadow = new Mesh(plane, new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }))
    shadow.rotation.x = -Math.PI / 2
    scene.add(die, shadow)
    return { die, shadow }
  })
  let frame = 0
  function resize() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, 1440 / w))
    renderer.setSize(w, h, false)
    camera.top = width * h / (2 * w)
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  canvas.addEventListener('webglcontextlost', fallback)
  resize()

  function show(values: number[], spots: Spot[], kept: number[], motion: 'roll' | 'place' | 'still', done: () => void) {
    cancelAnimationFrame(frame)
    const faces = values.length ? values : [5, 2, 1, 6, 3]
    const paths = dice.map(({ die }, i) => {
      const goal = rest(faces[i], spots[i])
      const start = { position: die.position.clone(), rotation: die.quaternion.clone() }
      if (motion === 'roll' && !kept.includes(i)) return toss(start, goal, i)
      if (motion === 'place' && start.position.distanceToSquared(goal.position) > 0.0001) return place(start, goal)
      // 상대가 연이어 굴렸을 때 직전 회전 도중에 멈춘 고정 주사위도 새 서버 값으로 맞춘다.
      die.position.copy(goal.position)
      die.quaternion.copy(goal.rotation)
      return null
    })
    const separate = motion === 'roll' ? separateRolls(paths) : null
    const start = performance.now()
    function draw(now: number) {
      const elapsed = Math.max(0, now - start)
      let moving = false
      dice.forEach(({ die, shadow }, i) => {
        const path = paths[i]
        const lift = path?.at(elapsed, { position: die.position, rotation: die.quaternion }) ?? 0
        if (path && elapsed < path.duration) {
          moving = true
          separate?.(elapsed, i, die.position)
        }
        shadow.position.set(die.position.x + 0.045 + lift * 0.23, 0, die.position.z + 0.06)
        die.updateMatrix()
        const m = die.matrix.elements
        const axis = Math.abs(m[1]) < 0.8 ? 0 : 8
        shadow.rotation.z = -Math.atan2(m[axis + 2], m[axis])
        shadow.scale.setScalar(1.09 + lift * 0.4)
        shadow.material.opacity = 0.62 / (1 + lift * 2.5)
      })
      renderer.render(scene, camera)
      if (moving) frame = requestAnimationFrame(draw)
      else done()
    }
    draw(start)
  }

  return {
    show,
    dispose() {
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', fallback)
      observer.disconnect()
      for (const { shadow } of dice) shadow.material.dispose()
      for (const item of [geometry, material, map, bumpMap, plane, shade]) item.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
    },
  }
}
