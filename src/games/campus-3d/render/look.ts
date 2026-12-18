// 캠퍼스 3D 화면 처리: 하늘(대기 산란), 하늘에서 받은 반사·주변광, 땅 가까이 무늬, 구석 그늘(GTAO)·톤 매핑.
// 무늬 그림은 파일 없이 코드로 만든다.
import * as THREE from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

/** 해 방향(three 좌표, 땅 위 약 48°, 남서쪽 하늘) */
export const SUN_DIR = new THREE.Vector3(-120, 220, 160).normalize()

function skyMesh(): Sky {
  const sky = new Sky()
  sky.scale.setScalar(2500)
  const u = sky.material.uniforms
  u.turbidity.value = 3.2
  u.rayleigh.value = 1.1
  u.mieCoefficient.value = 0.004
  u.mieDirectionalG.value = 0.8
  u.sunPosition.value.copy(SUN_DIR)
  // 하늘 셰이더는 밝은 노출(약 0.5)을 가정하고 만든 값이라 장면 노출 1에 맞춰 줄인다
  sky.material.fragmentShader = sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * 0.42, 1.0 );')
  return sky
}

/** 하늘을 배경으로 깔고, 같은 하늘을 반사·주변광(scene.environment)으로 쓴다 */
export function setupSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer): THREE.Texture {
  scene.add(skyMesh())
  const env = new THREE.Scene()
  env.add(skyMesh())
  // 아래 반쪽은 땅빛(하늘 그림은 지평선 아래가 검다)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2400, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4d5a3c }))
  floor.position.y = -10
  env.add(floor)
  const pm = new THREE.PMREMGenerator(renderer)
  const rt = pm.fromScene(env, 0.02, 1, 3000)
  pm.dispose()
  return rt.texture
}

function tileNoise(S: number, cells: number, seed: number): Float32Array {
  // 이어 붙는 값 잡음(격자 cells, 부드러운 보간)
  const g = new Float32Array(cells * cells)
  let s = seed >>> 0
  for (let i = 0; i < g.length; i++) {
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x297a2d39
    g[i] = ((s >>> 8) & 0xffff) / 65535
  }
  const out = new Float32Array(S * S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const fx = (x / S) * cells, fy = (y / S) * cells
      const x0 = Math.floor(fx), y0 = Math.floor(fy)
      const tx = fx - x0, ty = fy - y0
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
      const at = (i: number, j: number) => g[((j + cells) % cells) * cells + ((i + cells) % cells)]
      const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx
      const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx
      out[y * S + x] = a + (b - a) * sy
    }
  }
  return out
}

function fbm(S: number, base: number, oct: number, seed: number): Float32Array {
  const out = new Float32Array(S * S)
  let amp = 1, tot = 0
  for (let o = 0; o < oct; o++) {
    const n = tileNoise(S, base << o, seed + o * 97)
    for (let i = 0; i < out.length; i++) out[i] += n[i] * amp
    tot += amp
    amp *= 0.5
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot
  return out
}

/**
 * 땅 가까이 무늬(이어 붙는 그림, 한 장 = 4 m): R 풀(잎 결 + 얼룩), G 아스팔트 알갱이, B 포장 돌 결, A 넓은 얼룩.
 * 값 0.5가 밝기 그대로
 */
function groundDetail(S: number): THREE.DataTexture {
  const blades = fbm(S, 64, 3, 7)
  const clump = fbm(S, 8, 3, 13)
  const grain = fbm(S, 128, 2, 29)
  const stone = fbm(S, 32, 3, 41)
  const wide = fbm(S, 4, 3, 53)
  const a = new Uint8Array(S * S * 4)
  let s = 12345
  for (let i = 0; i < S * S; i++) {
    s = Math.imul(s ^ (s >>> 13), 0x5bd1e995) + 1
    const white = ((s >>> 9) & 0xff) / 255
    const grass = 0.5 + (blades[i] - 0.5) * 1.1 + (clump[i] - 0.5) * 0.7 + (white - 0.5) * 0.18
    const asph = 0.5 + (grain[i] - 0.5) * 0.9 + (white - 0.5) * 0.35
    const pav = 0.5 + (stone[i] - 0.5) * 0.6 + (white - 0.5) * 0.12
    const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
    a.set([c(grass), c(asph), c(pav), c(0.5 + (wide[i] - 0.5) * 1.4)], i * 4)
  }
  const t = new THREE.DataTexture(a, S, S)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  t.needsUpdate = true
  return t
}

/**
 * 땅 재질: 땅 그림(색) × 가까이 무늬. 그림 색이 풀빛이면 풀 결, 무채색이면 아스팔트 알갱이, 그 밖(포장)은 돌 결.
 * sizeM: 그림 한 장이 덮는 땅 크기(m)
 */
export function groundMaterial(map: THREE.Texture, sizeM: [number, number], coarse: boolean): THREE.MeshStandardMaterial {
  const detail = groundDetail(coarse ? 256 : 512)
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.95, metalness: 0 })
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uDetail = { value: detail }
    sh.uniforms.uSize = { value: new THREE.Vector2(sizeM[0], sizeM[1]) }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uDetail;\nuniform vec2 uSize;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec2 wuv = vMapUv * uSize;
          vec4 d1 = texture2D( uDetail, wuv / 4.0 );
          vec4 d2 = texture2D( uDetail, wuv / 1.3 + 0.37 );
          float wide = texture2D( uDetail, wuv / 90.0 ).a;
          vec3 c = diffuseColor.rgb;
          float mx = max( c.r, max( c.g, c.b ) ), mn = min( c.r, min( c.g, c.b ) );
          float green = smoothstep( 0.01, 0.05, c.g - max( c.r, c.b ) );
          float grey = ( 1.0 - green ) * ( 1.0 - smoothstep( 0.04, 0.12, mx - mn ) );
          float pave = max( 0.0, 1.0 - green - grey );
          float g = ( d1.r * 0.6 + d2.r * 0.4 );
          float k = 1.0 + green * ( ( g - 0.5 ) * 0.75 + ( wide - 0.5 ) * 0.2 )
                        + grey * ( ( d2.g - 0.5 ) * 0.35 + ( wide - 0.5 ) * 0.12 )
                        + pave * ( ( d1.b - 0.5 ) * 0.3 + ( wide - 0.5 ) * 0.1 );
          // 땅 그림의 풀빛은 놀이 그림처럼 밝은 연두라, 실제 잔디(사진: 짙고 누런 풀빛)에 가깝게 누른다
          diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.62, 0.58, 0.48 ), green );
          diffuseColor.rgb *= k;
          // 풀은 결이 어두운 곳을 조금 더 짙은 풀빛으로
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.86, 0.98, 0.78 ), green * ( 1.0 - g ) * 0.5 );
        }`,
      )
  }
  mat.customProgramCacheKey = () => 'campus-ground'
  return mat
}

/** 벽·바닥 같은 무광 면에 고운 얼룩(칠·콘크리트 결). uv는 면을 따라 잰 m */
export function grainTexture(): THREE.DataTexture {
  const S = 256
  const n = fbm(S, 16, 4, 71)
  const a = new Uint8Array(S * S * 4)
  for (let i = 0; i < S * S; i++) {
    const v = Math.max(0, Math.min(255, Math.round((0.5 + (n[i] - 0.5) * 1.3) * 255)))
    a.set([v, v, v, 255], i * 4)
  }
  const t = new THREE.DataTexture(a, S, S)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

export type Post = {
  render(): void
  setSize(w: number, h: number): void
  dispose(): void
}

/**
 * 운동장 선과 잔디처럼 가까운 두 면이 원경에서도 구분되도록 근평면을 빈 공간만큼
 * 멀리 둔다. GTAO가 쓰는 원근 투영 방식은 유지한다. 바깥 풀밭이 넓어서 캠퍼스
 * 전체를 한 상자에 넣지 않고 고정된 물체별로 처음 한 번만 범위를 잰다.
 */
export function fitCampusDepth(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const bounds: THREE.Box3[] = []
  for (const child of scene.children) {
    if (child instanceof Sky) continue
    const box = new THREE.Box3().setFromObject(child)
    if (!box.isEmpty()) bounds.push(box)
  }
  const minNear = camera.near
  return () => {
    let gap = Infinity
    for (const box of bounds) {
      gap = Math.min(gap, box.distanceToPoint(camera.position))
      if (gap === 0) break
    }
    // 근평면의 모서리도 가장 가까운 물체까지 거리의 절반 이내에 둔다.
    const projection = camera.projectionMatrix.elements
    const corner = Math.hypot(1, 1 / projection[0], 1 / projection[5])
    const near = Math.max(minNear, Math.min(50, gap / (2 * corner)))
    if (near === camera.near) return
    camera.near = near
    camera.updateProjectionMatrix()
  }
}

/** 그리기: 장면 → 구석 그늘(GTAO, 거친 기기는 뺀다) → 톤 매핑·sRGB */
export function makePost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, coarse: boolean): Post {
  const size = renderer.getSize(new THREE.Vector2())
  const pr = renderer.getPixelRatio()
  const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x * pr), Math.max(1, size.y * pr), { type: THREE.HalfFloatType, samples: coarse ? 0 : 4 })
  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))
  let ao: GTAOPass | null = null
  if (!coarse) {
    ao = new GTAOPass(scene, camera, Math.max(1, size.x), Math.max(1, size.y))
    ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.5, thickness: 2.5, scale: 1.2, samples: 16 })
    ao.blendIntensity = 0.85
    composer.addPass(ao)
  }
  composer.addPass(new OutputPass())
  return {
    render: () => composer.render(),
    setSize: (w, h) => {
      composer.setPixelRatio(renderer.getPixelRatio())
      composer.setSize(w, h)
    },
    dispose: () => {
      ao?.dispose()
      composer.dispose()
    },
  }
}
