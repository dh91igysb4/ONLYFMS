// 맵 분위기 겹(2026-12-08 그림 개선): 해·달 원반, 낮 맵 구름, 맵마다 땅 무늬(셰이더).
// 텍스처는 시작 때 캔버스에 한 번만 그리고, 후처리는 쓰지 않는다(폰 성능). 장면 안 색이라 theme 토큰 예외.
import {
  AdditiveBlending, CustomBlending, OneMinusSrcAlphaFactor, SrcAlphaFactor, CanvasTexture, SRGBColorSpace, Color, Group, Material, MeshLambertMaterial, Sprite, SpriteMaterial, Vector3,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import type { CourseTheme } from '../course/types.ts'
import type { Theme } from './themes.ts'

type Track = <T extends Material>(x: T) => T

/** 캔버스 텍스처를 만든다(테스트 환경처럼 document가 없으면 null) */
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): CanvasTexture | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  if (!g) return null
  draw(g, size)
  return new CanvasTexture(c)
}

/** 가운데가 밝고 밖으로 사라지는 둥근 빛 */
export function glowTex(): CanvasTexture | null {
  return canvasTex(128, (g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(0.18, 'rgba(255,255,255,0.95)')
    r.addColorStop(0.24, 'rgba(255,255,255,0.45)')
    r.addColorStop(0.5, 'rgba(255,255,255,0.12)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, s, s)
  })
}

/** 뭉게구름 한 장: 겹친 둥근 덩어리, 아래가 살짝 어둡다 */
function cloudTex(seed: number): CanvasTexture | null {
  let a = seed
  const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647)
  return canvasTex(256, (g, s) => {
    for (let k = 0; k < 14; k++) {
      const x = s * (0.18 + rnd() * 0.64)
      const y = s * (0.42 + rnd() * 0.2) - Math.sin(((x / s) - 0.18) / 0.64 * Math.PI) * s * 0.12
      const r = s * (0.08 + rnd() * 0.12)
      const gr = g.createRadialGradient(x, y, 0, x, y, r)
      gr.addColorStop(0, 'rgba(255,255,255,0.85)')
      gr.addColorStop(0.6, 'rgba(255,255,255,0.5)')
      gr.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = gr
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fill()
    }
  })
}

export type EnvLayer = {
  /** 카메라를 따라 하늘 장식을 옮기고 시간 값을 넘긴다 */
  update(camPos: Vector3, t: number): void
  dispose(): void
}

/**
 * 하늘 장식(불투명 목록에서 하늘 구 바로 다음, 깊이 검사 없이 그려 산·건물이 그 위를 덮는다): 해(낮)·달(밤) 원반과 낮 맵 구름. 모두 안개 밖이라 fog: false, 카메라를 따라간다.
 * 해 방향은 테마의 빛 방향에서 수평만 쓰고 높이는 낮게 눌러 화면 안에 보이게 한다.
 */
export function createSkyDecor(scene: { add(o: Group): void }, theme: Theme, id: CourseTheme, far: number, m: Track): EnvLayer {
  const root = new Group()
  scene.add(root)
  const textures: CanvasTexture[] = []
  const night = theme.stars
  const r = far * 0.82
  const d = new Vector3(theme.sun.dir[0], 0, theme.sun.dir[2])
  if (d.lengthSq() < 1e-4) d.set(0, 0, 1)
  d.normalize()
  // 해: 노을(해안)은 지평선 가까이, 낮은 조금 높이. 달은 낮게
  const elev = id === 'coast' ? 0.09 : night ? 0.2 : 0.3
  const sunPos = new Vector3(d.x * Math.cos(elev), Math.sin(elev), d.z * Math.cos(elev)).multiplyScalar(r)
  const glow = glowTex()
  if (glow) textures.push(glow)
  const sun = new Sprite(m(new SpriteMaterial({
    map: glow ?? undefined, color: night ? '#d9dcff' : new Color(theme.sun.color).lerp(new Color('#ffffff'), 0.4),
    fog: false, depthWrite: false, depthTest: false, transparent: false, blending: AdditiveBlending,
  })))
  const size = r * (night ? 0.07 : id === 'coast' ? 0.16 : 0.11)
  sun.scale.set(size, size, 1)
  sun.position.copy(sunPos)
  sun.renderOrder = -1
  root.add(sun)
  // 큰 번짐(해 둘레 빛무리)
  const halo = new Sprite(m(new SpriteMaterial({
    map: glow ?? undefined, color: night ? '#5a4aa8' : theme.sun.color, opacity: night ? 0.35 : 0.45,
    fog: false, depthWrite: false, depthTest: false, transparent: false, blending: AdditiveBlending,
  })))
  halo.scale.set(size * 4, size * 4, 1)
  halo.position.copy(sunPos)
  halo.renderOrder = -1
  root.add(halo)

  // 구름: 낮 맵만. 지평선 위 얇은 고리
  if (!night) {
    const kinds = [cloudTex(11), cloudTex(29), cloudTex(47)].filter((x): x is CanvasTexture => x !== null)
    textures.push(...kinds)
    const tint = id === 'coast' ? '#ffc7a6' : id === 'canyon' ? '#fff3e2' : '#ffffff'
    const mats = kinds.map((tex) => m(new SpriteMaterial({ map: tex, color: tint, fog: false, depthWrite: false, depthTest: false, transparent: false, opacity: 0.33,
      blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor })))
    let s = 7
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    const n = mats.length ? (id === 'plain' ? 10 : 16) : 0
    for (let i = 0; i < n; i++) {
      const az = (i / n) * Math.PI * 2 + rnd() * 0.3
      const el = 0.24 + rnd() * 0.19
      const cr = r * (0.8 + rnd() * 0.12)
      const c = new Sprite(mats[i % mats.length])
      const w = r * (0.28 + rnd() * 0.3)
      c.scale.set(w, w * 0.5, 1)
      c.position.set(Math.cos(az) * Math.cos(el) * cr, Math.sin(el) * cr, Math.sin(az) * Math.cos(el) * cr)
      c.renderOrder = -1
      root.add(c)
    }
  }
  return {
    update(camPos) { root.position.copy(camPos) },
    dispose() { for (const t of textures) t.dispose() },
  }
}

/** 셰이더 공용: 월드 위치와 값 잡음 */
function floorVaryings(sh: WebGLProgramParametersWithUniforms): void {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vFw;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n  vFw = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  sh.fragmentShader = sh.fragmentShader.replace(
    '#include <common>',
    `#include <common>
varying vec3 vFw;
uniform float uT;
float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
  )
}

/**
 * 땅 무늬(맵마다): 고가 도시 = 빛나는 격자, 시가지 = 보도 블록, 해안 = 일렁이는 바다와 반짝임,
 * 협곡 = 모래 물결, 산길 = 눈더미, 평지 = 옅은 얼룩. 돌려주는 값의 value에 시간(s)을 넣는다.
 */
export function floorShader(mat: MeshLambertMaterial, id: CourseTheme, glowColor: string): { value: number } {
  const uT = { value: 0 }
  const gc = new Color(glowColor)
  const glsl = `vec3(${gc.r.toFixed(3)}, ${gc.g.toFixed(3)}, ${gc.b.toFixed(3)})`
  const body: Record<CourseTheme, string> = {
    'neon-sky': `
  vec2 gp = vFw.xz / 24.0;
  vec2 gw = fwidth(gp);
  vec2 gl = abs(fract(gp - 0.5) - 0.5) / max(gw, vec2(1e-4));
  float line = 1.0 - min(min(gl.x, gl.y), 1.0);
  line *= 1.0 - smoothstep(0.15, 0.45, max(gw.x, gw.y));
  totalEmissiveRadiance += ${glsl} * line * 0.9;`,
    'neon-street': `
  vec2 tp = vFw.xz / 2.0;
  vec2 tw = fwidth(tp);
  vec2 tl = abs(fract(tp - 0.5) - 0.5) / max(tw, vec2(1e-4));
  float seam = (1.0 - min(min(tl.x, tl.y), 1.0)) * (1.0 - smoothstep(0.2, 0.5, max(tw.x, tw.y)));
  diffuseColor.rgb *= (1.0 - seam * 0.35) * (0.92 + 0.12 * fh(floor(tp)));`,
    coast: `
  float w = sin(vFw.x * 0.09 + uT * 0.7) * sin(vFw.z * 0.07 - uT * 0.55) + 0.6 * sin((vFw.x - vFw.z) * 0.21 + uT * 1.3);
  float big = vn(vFw.xz * 0.012 + uT * 0.02);
  diffuseColor.rgb *= 0.82 + 0.1 * w + 0.22 * big;
  vec2 sp = floor(vFw.xz * 0.6);
  float glint = step(0.985, fh(sp + floor(uT * 3.0 + fh(sp) * 7.0)));
  totalEmissiveRadiance += vec3(1.0, 0.82, 0.6) * glint * 0.7;`,
    canyon: `
  float rip = sin(vFw.x * 0.7 + vn(vFw.xz * 0.05) * 9.0);
  float blot = vn(vFw.xz * 0.03);
  diffuseColor.rgb *= 0.86 + 0.05 * rip + 0.16 * blot + 0.05 * fh(floor(vFw.xz * 2.0));`,
    alpine: `
  float drift = vn(vFw.xz * 0.24) * 0.6 + vn(vFw.xz * 1.8) * 0.4;
  float detail = 1.0 - smoothstep(0.07, 0.3, length(fwidth(vFw.xz)));
  diffuseColor.rgb *= 0.86 + 0.26 * drift + 0.1 * detail * (vn(vFw.xz * 9.0) - 0.5);
  totalEmissiveRadiance += vec3(0.045, 0.048, 0.055) * (1.0 + drift);`,
    plain: `
  diffuseColor.rgb *= 0.92 + 0.12 * vn(vFw.xz * 0.04);`,
  }
  mat.customProgramCacheKey = () => `floor-${id}`
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = uT
    floorVaryings(sh)
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${body[id]}`)
  }
  return uT
}

/** 그림자와 노면의 미등 번짐을 판 하나에 합친다. 아래쪽이 차 뒤다. */
export function contactMap(night: boolean): CanvasTexture {
  const map = canvasTex(128, (g) => {
    // 안쪽에 짙은 접지부를 남기고, 바깥쪽은 여러 겹으로 얇아지게 한다.
    for (let i = 0; i < 16; i++) {
      g.fillStyle = 'rgba(4, 5, 15, 0.094)'
      g.beginPath()
      g.roundRect(16 + i * 1.1, 20 + i, 96 - i * 2.2, 88 - i * 2, 22 - i * 0.8)
      g.fill()
    }
    if (night) for (const x of [41, 87]) {
      const light = g.createRadialGradient(x, 101, 0, x, 101, 26)
      light.addColorStop(0, '#ff2e3785')
      light.addColorStop(0.45, '#f2254038')
      light.addColorStop(1, '#d80d2d00')
      g.fillStyle = light
      g.fillRect(x - 26, 75, 52, 52)
    }
  })!
  // 바닥 판을 -π/2 돌렸으므로 이미지 아래가 차 뒤(-Z)에 오게 한다.
  map.flipY = false
  map.colorSpace = SRGBColorSpace
  return map
}

/** 배기구의 흰 심에서 파랗게 식는 빛. 길이만 바꿔 입자와 함께 쓴다. */
export function exhaustMap(): CanvasTexture {
  const map = canvasTex(128, (g) => {
    for (let i = 0; i < 3; i++) {
      g.save()
      g.translate(64, 15)
      g.scale([58, 30, 17][i], [110, 93, 55][i])
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      glow.addColorStop(0, ['#4959ff', '#34bfff', '#ffffff'][i])
      glow.addColorStop(0.42, ['#4322ff44', '#158aff90', '#c8fcffff'][i])
      glow.addColorStop(1, '#289fff00')
      g.fillStyle = glow
      g.fillRect(-1, 0, 2, 1)
      g.restore()
    }
  })!
  // 바닥 판을 -π/2 돌렸으므로 이미지 아래가 차 뒤(-Z)에 오게 한다.
  map.flipY = false
  map.colorSpace = SRGBColorSpace
  return map
}
