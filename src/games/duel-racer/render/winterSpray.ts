// 바퀴가 튕긴 얼음 알갱이와 공기에 남는 잔눈을 한 번에 그린다. 차를 따라가지 않는 월드 좌표.
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial, Vector3, type Object3D } from 'three'

const CAPACITY = 1024
const vertexShader = /* glsl */ `
  attribute vec3 flake;
  uniform float pixels;
  varying vec2 vSnow;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float d = -mv.z;
    float px = flake.x * pixels / max(d, 0.2);
    float visibility = smoothstep(0.8, 2.8, d) * (1.0 - smoothstep(38.0, 85.0, d));
    vSnow = vec2(flake.y * visibility * min(1.0, px), flake.z);
    gl_PointSize = clamp(px, 1.0, 215.0);
    gl_Position = projectionMatrix * mv;
  }`

const fragmentShader = /* glsl */ `
  varying vec2 vSnow;
  void main() {
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float rr = dot(p, p);
    float powder = step(0.5, vSnow.y);
    float opacity = mix(1.0 - smoothstep(0.14, 0.98, rr), exp(-4.6 * rr), powder);
    float alpha = vSnow.x * opacity;
    if (alpha < 0.004) discard;
    vec3 tint = mix(vec3(1.0, 0.98, 0.93), vec3(0.73, 0.80, 0.96), powder);
    gl_FragColor = vec4(tint, alpha);
    #include <colorspace_fragment>
  }`

export function createWinterSpray() {
  const geometry = new BufferGeometry()
  const position = new BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(DynamicDrawUsage)
  const flake = new BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('flake', flake)
  geometry.setDrawRange(0, 0)
  const pixels = { value: 400 }
  const material = new ShaderMaterial({
    uniforms: { pixels }, vertexShader, fragmentShader, transparent: true, depthWrite: false,
  })
  const root = new Points(geometry, material)
  root.frustumCulled = false
  root.renderOrder = 2

  // 새 입자는 오래된 것부터 덮어쓴다. 처음부터 경주 중인 장면은 직전 0.135초의 궤적을 채운다.
  const particles = Array.from({ length: CAPACITY }, () => ({
    origin: new Vector3(), velocity: new Vector3(), age: 0, life: 0, size: 0, opacity: 0, powder: false,
  }))
  const slots = Array.from({ length: 6 }, () => ({
    last: new Vector3(), frame: -2, remainder: 0, wheel: 0,
  }))
  let head = 0, frame = 0, seed = 125
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const offset = new Vector3()

  function emit(car: Object3D, speed: number, slipDeg: number, dt: number, slot: number) {
    const v = Math.abs(speed)
    const state = slots[slot]
    if (v <= 2 || !state || dt <= 0) return
    const slip = Math.min(1, Math.abs(slipDeg || 0) / 32)
    const force = Math.min(1, (v - 2) / 42)
    const warm = state.frame !== frame - 1 || state.last.distanceToSquared(car.position) > 144
    const span = warm ? 0.135 : dt
    if (warm) offset.set(0, 0, -speed * span).applyQuaternion(car.quaternion)
    else offset.subVectors(state.last, car.position)
    state.frame = frame
    state.last.copy(car.position)
    state.remainder += span * force * (slot === 0 ? 725 : 220) * (1 + 0.65 * slip)
    const count = Math.floor(state.remainder)
    state.remainder -= count
    for (let i = 0; i < count; i++) {
      const p = particles[head]
      head = (head + 1) % CAPACITY
      // 양쪽 뒷바퀴에서 더 많이 튀고, 앞바퀴에서 나온 눈은 옆문 아래로 퍼진다.
      const wheel = state.wheel++ % 6
      const sign = wheel % 2 ? -1 : 1
      const rear = wheel < 4
      const t = (i + random()) / count
      p.powder = random() < 0.28
      p.age = span * t - dt
      p.life = p.powder ? 0.42 + 0.22 * random() : 0.22 + 0.19 * random()
      p.size = p.powder ? 0.57 + random() * 0.46 : 0.009 + random() ** 2 * 0.038
      p.opacity = (p.powder ? 0.30 : 0.96) * (0.55 + 0.45 * random()) * (rear ? 1 : 0.65)
      p.origin.set(sign * (0.71 + random() * 0.23), -0.94, rear ? -1.47 : 1.2)
        .applyQuaternion(car.quaternion).add(car.position).addScaledVector(offset, t)
      const kick = 0.35 + force * 0.65 + slip * 0.46
      p.velocity.set(
        sign * kick * ((rear ? 0.1 : 1.2) + random() * 3.5),
        kick * (0.6 + random() * (p.powder ? 2.6 : 5.4)),
        speed * (-0.10 + random() * 0.36),
      ).applyQuaternion(car.quaternion)
    }
  }

  function update(dt: number, px: number) {
    frame++
    pixels.value = px
    let n = 0
    for (let i = 0; i < CAPACITY; i++) {
      const p = particles[i]
      if (p.age >= p.life) continue
      p.age += dt
      const t = p.age
      if (t >= p.life) continue
      const f = t / p.life
      const drag = p.powder ? 4.5 : 1.7
      const motion = (1 - Math.exp(-drag * t)) / drag
      const y = p.origin.y + p.velocity.y * motion - (p.powder ? 1.1 : 4.905) * t * t
      if (y < p.origin.y - 0.06) continue
      position.setXYZ(n, p.origin.x + p.velocity.x * motion, y, p.origin.z + p.velocity.z * motion)
      flake.setXYZ(n, p.size * (p.powder ? 1 + 2.8 * f : 1), p.opacity * (1 - f * f), p.powder ? 1 : 0)
      n++
    }
    geometry.setDrawRange(0, n)
    if (n) position.needsUpdate = flake.needsUpdate = true
  }
  return { root, emit, update, dispose() { material.dispose(); geometry.dispose() } }
}
