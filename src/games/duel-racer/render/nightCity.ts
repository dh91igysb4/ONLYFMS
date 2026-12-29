import {
  CanvasTexture, InstancedMesh, MeshBasicMaterial, Object3D, PlaneGeometry, SRGBColorSpace, type MeshLambertMaterial,
} from 'three'
import type { Course } from '../course/types.ts'
import { signSpots } from './props.ts'

export { createNightDistrict } from './nightDistrict.ts'

type Brush = CanvasRenderingContext2D

// 512×320 패널 세 장. 가장자리 여백을 같은 색으로 채워 밉맵에서 이웃 그림이 비치지 않게 한다.
function signAtlas(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 512 * 3
  canvas.height = 320
  const g = canvas.getContext('2d')!
  const colors = ['#ff498d', '#31eaff', '#ffb947']
  colors.forEach((accent, i) => {
    g.save()
    g.translate(512 * i, 0)
    g.beginPath()
    g.rect(0, 0, 512, 320)
    g.clip()
    g.fillStyle = '#090d25'
    g.fillRect(0, 0, 512, 320)
    const glow = g.createRadialGradient(256, 144, 16, 256, 144, 255)
    glow.addColorStop(0, accent + '66')
    glow.addColorStop(1, accent + '00')
    g.fillStyle = glow
    g.fillRect(8, 8, 496, 304)
    g.strokeStyle = accent
    g.lineWidth = 6
    g.shadowColor = accent
    g.shadowBlur = 12
    g.strokeRect(14, 14, 484, 292)
    if (i === 0) sunset(g)
    else if (i === 1) gauge(g)
    else finish(g)
    g.restore()
  })
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

function title(g: Brush, text: string, size: number, y: number) {
  g.font = `italic 900 ${size}px Arial, sans-serif`
  g.textAlign = 'center'
  g.lineWidth = 13
  g.strokeStyle = '#090c21'
  g.strokeText(text, 248, y, 412)
  g.fillStyle = '#fffaf4'
  g.fillText(text, 248, y, 412)
}

function sunset(g: Brush) {
  const sun = g.createLinearGradient(0, 32, 0, 176)
  sun.addColorStop(0, '#ffe88d')
  sun.addColorStop(1, '#ff147d')
  g.fillStyle = sun
  g.beginPath()
  g.arc(256, 133, 102, Math.PI, 2 * Math.PI)
  g.fill()
  g.shadowBlur = 0
  g.fillStyle = '#30142f'
  for (let i = 0; i < 5; i++) g.fillRect(150, 78 + i * 13, 212, 1 + i)
  // 낮은 차체와 뒤 날개, 휠 두 개
  g.fillStyle = '#100f28'
  g.strokeStyle = '#ff6eaf'
  g.lineWidth = 5
  const body = new Path2D('M72 160 L78 131 L145 120 L210 92 L290 92 L346 121 L432 134 L448 160 Z M99 130 L82 105 L58 105')
  g.fill(body)
  g.stroke(body)
  g.fillStyle = '#62cffe'
  g.fill(new Path2D('M181 119 L216 100 H243 L236 119 Z M251 100 H286 L324 119 H246 Z M385 134 L428 140 V146 L395 143 Z'))
  for (const x of [145, 366]) {
    g.beginPath()
    g.arc(x, 155, 22, 0, Math.PI * 2)
    g.fillStyle = '#080c1b'
    g.fill()
    g.stroke()
  }
  g.shadowBlur = 14
  title(g, 'APEX', 130, 278)
}

function gauge(g: Brush) {
  for (let i = 0; i < 19; i++) {
    g.beginPath()
    g.lineWidth = 27
    g.strokeStyle = i > 13 ? '#ff5274' : '#75faff'
    const a = Math.PI * (1.1 + 0.8 * i / 19)
    g.arc(256, 207, 152, a, a + 0.10)
    g.stroke()
  }
  g.fillStyle = '#ffda78'
  g.fill(new Path2D('M206 185 L367 106 L263 185 Z'))
  title(g, 'BOOST', 117, 264)
}

function finish(g: Brush) {
  g.shadowBlur = 0
  for (let y = 0; y < 6; y++) for (let x = 0; x < 11; x++) {
    g.fillStyle = (x + y) % 2 === 0 ? '#fc9c38' : '#281533'
    g.fillRect(36 + x * 40, 40 + y * 40, 40, 40)
  }
  g.shadowBlur = 18
  title(g, 'GO!', 210, 235)
}

/** 도로 쪽(+z 앞면)으로 난 간판을 한 묶음으로 그린다. 홀수 간격으로 골라 양쪽 벽에 번갈아 붙인다. */
export function citySigns(course: Course): InstancedMesh {
  const spots = signSpots(course, 5)
  const atlas = signAtlas()
  const geo = new PlaneGeometry()
  const mat = new MeshBasicMaterial({ map: atlas, toneMapped: false })
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      vMapUv.x = (vMapUv.x + float(gl_InstanceID % 3)) / 3.0;`)
  }
  const signs = new InstancedMesh(geo, mat, spots.length)
  const tmp = new Object3D()
  spots.forEach(({ pos, yaw, size }, i) => {
    tmp.position.set(pos.x, pos.y, pos.z)
    tmp.rotation.y = yaw
    tmp.scale.set(size.w, Math.min(size.h, size.w * 0.67), 1)
    tmp.updateMatrix()
    signs.setMatrixAt(i, tmp.matrix)
  })
  signs.addEventListener('dispose', () => {
    atlas.dispose()
    mat.dispose()
    geo.dispose()
  })
  return signs
}

/** 건물 크기에 맞춰 창문 수를 정한다. 한 면 안에 온전한 창이 들어가며 굽은 길에서도 간격이 일정하다. */
export function windowShader(mat: MeshLambertMaterial, lit: number): void {
  mat.customProgramCacheKey = () => 'city-windows'
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.litFraction = { value: lit }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFacade; varying vec3 vWall;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float style = fract(float(gl_InstanceID) * 0.61803);
        float depth = length(instanceMatrix[0].xyz);
        // Street blocks overlap at the corners. Recess the wall by up to 5 cm to avoid z-fighting.
        transformed.x *= 1.0 - 0.10 * style / depth;
        float width = abs(normal.x) > 0.5 ? length(instanceMatrix[2].xyz) : depth;
        float height = length(instanceMatrix[1].xyz);
        vec2 count = max(vec2(1.), floor(vec2(width / (1.45 + style * 0.58), height / 3.25) + 0.5));
        vWall = vec3(uv.x * width, width, abs(normal.x));
        vFacade = vec4(uv * count, style, abs(normal.y) > 0.5 ? -1.0 : uv.y);`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float litFraction;
        varying vec4 vFacade; varying vec3 vWall;
        float cityHash(vec2 p) {
          vec3 v = fract(p.xyx * vec3(0.1031, 0.11369, 0.13787));
          v += dot(v, v.yzx + 19.19);
          return fract((v.x + v.y) * v.z);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${WINDOWS}`)
  }
}

const WINDOWS = /* glsl */ `
  vec2 grid = vFacade.xy;
  vec2 pixel = max(fwidth(grid), vec2(0.001));
  if (vFacade.w >= 0.0) {
    float style = floor(vFacade.z * 256.0 + 0.5) / 256.0;
    vec2 cell = floor(grid) + floor(style * 487.0);
    vec2 pane = abs(fract(grid) - 0.5);
    float office = step(0.49, style);
    vec2 extent = mix(vec2(0.36, 0.28), vec2(0.472, 0.37), office);
    vec2 mask = 1.0 - smoothstep(extent - pixel * 0.5, extent + pixel * 0.5, pane);
    float detail = 1.0 - smoothstep(0.18, 0.81, max(pixel.x, pixel.y));
    float mullion = 1.0 - smoothstep(0.0, 0.024 + pixel.x, pane.x);
    float glass = mask.x * mask.y * (1.0 - 0.55 * mullion * max(0.0, 1.0 - pixel.x * 10.0));
    float row = cityHash(vec2(cell.y, style * 139.0));
    float unitLight = cityHash(cell);
    // 사무실은 여러 칸이 함께 켜진다. 꺼진 유리에도 맞은편 빛이 비친다.
    float lightOn = step(1.0 - litFraction - 0.06 + (0.41 + 0.52 * office) * (row - 0.5), unitLight);
    vec3 tint = mix(vec3(0.17, 0.57, 1.0), vec3(0.53, 0.46, 1.0), fract(style * 6.3));
    tint = mix(tint, vec3(1.0, 0.62, 0.34), step(0.75, cityHash(cell.yx + 5.3)));
    float bright = 0.13 + 0.31 * (1.0 - row) + 0.28 * fract(unitLight * 23.0);
    float shutter = mix(0.24, 1.0, fract(grid.y));
    float ceiling = smoothstep(extent.y + 0.38, extent.y + 0.47, fract(grid.y));
    shutter += ceiling * 0.48;
    shutter *= 1.0 - 0.3 * step(0.8, fract(unitLight * 19.0)) * step(fract(grid.x), 0.5);
    vec3 windows = tint * glass * (lightOn * bright * shutter + 0.016);
    float edge = min(vWall.x, vWall.y - vWall.x);
    float rim = 1.0 - smoothstep(0.07, 0.36, edge);
    float sill = smoothstep(0.44, 0.49, pane.y);
    vec3 reflected = mix(vec3(0.13, 0.64, 1.0), vec3(1.0, 0.12, 0.54), fract(style * 12.0));
    float facing = 0.48 + 0.52 * vWall.z;
    float falloff = (1.0 - vFacade.w) * (1.0 - vFacade.w);
    float glow = 0.075 * falloff * (0.3 + glass * 0.7) + 0.035 * rim;
    windows += reflected * glow;
    vec3 distant = vec3(0.06, 0.084, 0.122) * litFraction;
    vec3 skyLight = mix(vec3(0.001, 0.002, 0.009), vec3(0.031, 0.029, 0.091), vFacade.w);
    float frame = 1.0 - detail * (sill * 0.55 + rim * 0.35);
    diffuseColor.rgb *= (0.48 + 0.32 * vFacade.w) * facing * frame;
    totalEmissiveRadiance += skyLight * (0.54 + 0.5 * style) * facing * frame + mix(distant, windows, detail);
  }
`
