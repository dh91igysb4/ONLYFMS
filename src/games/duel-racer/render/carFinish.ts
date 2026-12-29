import { Color, type Material, type MeshLambertMaterial, type Texture, Vector4 } from 'three'
import type { CarId } from '../constants.ts'
import type { CourseTheme } from '../course/types.ts'
import type { Theme } from './themes.ts'

// 원본 텍스처에서 미등이 들어 있는 구역(픽셀). 같은 GT1이라는 이름으로 서로 다른
// 텍스처를 쓰는 BX300과 RM-X가 있어 차종으로 구별한다. 911의 가운데는 반사판이다.
type Rect = [left: number, top: number, right: number, bottom: number]
const lamps: Record<CarId, [height: number, main: Rect, extra?: Rect]> = {
  aristocrat: [128, [0, 55, 36, 59], [20, 62, 37, 64]],
  aventus: [128, [18, 21, 33, 24], [11, 26, 35, 29]],
  rmx: [128, [101, 65, 158, 74]],
  bx300: [128, [200, 64, 255, 82]],
  charger: [256, [139, 40, 176, 44], [139, 44, 194, 49]],
  m5: [256, [130, 133, 183, 153]],
  p993: [256, [209, 124, 223, 135]],
}

// 차저는 기본 모델에서 전조등 커버가 닫혀 있다.
const headlights: Partial<Record<CarId, Rect>> = {
  aristocrat: [145, 49, 181, 57], aventus: [143, 2, 160, 9],
  bx300: [9, 87, 35, 94], rmx: [101, 3, 121, 7],
  m5: [69, 77, 110, 94], p993: [80, 224, 112, 256],
}
const reflector: Rect = [211, 62, 256, 72]

/** 차체 도색과 같은 색상 범위의 등도 원래 렌즈 색을 유지한다. */
export function restoreLenses(car: CarId, pixels: Uint8ClampedArray, original: Uint8ClampedArray): void {
  const [height, main, extra] = lamps[car]
  if (original.length !== 256 * height * 4) return
  const restore = ([left, top, right, bottom]: Rect) => {
    for (let y = top; y < bottom; y++) {
      const start = (256 * y + left) * 4
      pixels.set(original.subarray(start, start + 4 * (right - left)), start)
    }
  }
  const front = headlights[car]
  if (front) restore(front)
  restore(main)
  if (extra) restore(extra)
  if (car === 'p993') {
    restore([223, 124, 236, 135]) // 방향 지시등
    restore(reflector) // 반사판
  }
}

/** 알파 검사 전에 불투명도가 곱해진다. 고스트도 원래 차체와 같은 픽셀만 잘라낸다. */
export function fadeOpponent(mat: Material, fresh: boolean) {
  const opacity = fresh ? 1 : 0.35
  if (mat.opacity === opacity && mat.transparent === !fresh) return
  if (mat.opacity > 0) mat.alphaTest = mat.alphaTest / mat.opacity * opacity
  mat.opacity = opacity
  mat.transparent = !fresh
  mat.needsUpdate = true
}

/** 유광 도장과 렌즈. 차종과 조명이 달라도 한 프로그램을 공유한다. */
export function dressCar(mat: MeshLambertMaterial, theme: Theme, id: CourseTheme, car: CarId, panorama?: Texture): void {
  if (!mat.map) return
  const [h, main, extra] = lamps[car]
  const bounds = (r?: Rect) => r
    ? new Vector4(r[0] / 256, r[1] / h, r[2] / 256, r[3] / h)
    : new Vector4(-1, -1, -1, -1)
  const night = theme.stars
  const snow = id === 'alpine', dust = id === 'canyon'
  mat.customProgramCacheKey = () => panorama ? 'racer-car-' + id : 'racer-car-finish'
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.lampMain = { value: bounds(main) }
    sh.uniforms.lampExtra = { value: bounds(extra) }
    sh.uniforms.headlight = { value: bounds(headlights[car]) }
    sh.uniforms.reflector = { value: bounds(car === 'p993' ? reflector : undefined) }
    sh.uniforms.carLeft = { value: new Color(night ? '#34eaff' : id === 'coast' ? '#a6bfff' : theme.sky[1]) }
    sh.uniforms.carRight = { value: new Color(night ? '#ff459d' : theme.sun.color) }
    sh.uniforms.carSky = { value: new Color(night ? '#879eff' : theme.sky[0]) }
    sh.uniforms.carFill = { value: night ? 0.47 : snow ? 0.145 : 0.18 }
    if (panorama) {
      panorama.updateMatrix()
      sh.uniforms.dust = { value: dust ? 1 : 0 }
      sh.uniforms.carEnvironment = { value: panorama }
      sh.uniforms.environmentUV = { value: panorama.matrix }
    }

    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCarYZ; varying float vCarX;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarYZ = position.yz; vCarX = position.x;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vCarYZ;
        varying float vCarX;
        ${panorama ? REFLECTION_VARYINGS : ''}
        uniform vec3 carLeft, carRight, carSky;
        uniform vec4 lampMain, lampExtra, reflector, headlight;
        uniform float carFill;

        float inLamp(vec2 uv, vec4 rect) {
          vec2 hit = step(rect.xy, uv) * step(uv, rect.zw);
          return hit.x * hit.y;
        }`)
      .replace('#include <opaque_fragment>', `
        // 유리와 도장의 윤곽 위주로 주변광을 남긴다. 아래 범퍼에서 도색을 지우지 않는다.
        vec3 ray = reflect(-geometryViewDir, normal);
        float skyY = dot(ray, viewMatrix[1].xyz);
        float rim = pow3(1.0 - saturate(dot(normal, geometryViewDir)));
        float side = smoothstep(0.32, 0.98, abs(ray.x));
        vec3 flank = mix(carLeft, carRight, smoothstep(-0.6, 0.6, ray.x));
        float stripe = 1.0 - smoothstep(0.01, 0.085, abs(skyY - 0.32));
        vec3 sheen = carSky * smoothstep(0.2, 0.76, skyY) * (0.026 + 0.26 * rim);
        sheen += flank * (0.045 * side * side + 0.40 * rim + stripe * (0.013 + 0.32 * side));
        #if NUM_DIR_LIGHTS > 0
          float glint = smoothstep(0.996, 1.0, dot(ray, directionalLights[0].direction));
          sheen += directionalLights[0].color * (0.15 * glint * glint);
        #endif
        float coat = smoothstep(0.18, 0.64, vCarYZ.x);
        outgoingLight += carFill * diffuseColor.rgb * (0.60 + 0.40 * coat) + coat * sheen;

        // 렌즈의 어두운 테두리와 내부 반사 무늬는 남기고 광원만 밝힌다.
        float lens = max(inLamp(vMapUv, lampMain), inLamp(vMapUv, lampExtra));
        float red = max(0.0, diffuseColor.r - 1.8 * max(diffuseColor.g, diffuseColor.b));
        float bulb = smoothstep(0.004, 0.052, red) * (0.27 + 0.73 * sqrt(red));
        float lines = 1.0 + 0.16 * cos(vCarYZ.x * 220.0) * (1.0 - smoothstep(0.008, 0.022, fwidth(vCarYZ.x)));
        float light = lens * step(vCarYZ.y, -1.65) * bulb * lines;
        outgoingLight += vec3(1.0, 0.022 * bulb, 0.008) * light * (0.30 + carFill * 2.05);
        float front = inLamp(vMapUv, headlight) * step(1.4, vCarYZ.y);
        float silver = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float beam = smoothstep(0.015, 0.16, silver) * (0.48 + 0.52 * silver);
        outgoingLight += vec3(0.89, 0.96, 1.0) * front * beam * (carFill * 2.4);
        // 911 중앙 반사판에는 양쪽 램프에서 번진 빛의 가는 반사만 남긴다.
        float band = inLamp(vMapUv, reflector) * step(vCarYZ.y, -1.65);
        float edge = 1.0 - smoothstep(0.003, 0.019, abs(vCarYZ.x - 0.59));
        outgoingLight.r += band * (0.045 + 0.15 * edge);
        // 도어 틈이 거의 보이지 않는 911 측면. 차체에 붙는 선은 거리에 따라 부드럽게 지운다.
        if (reflector.x > 0.0) {
          vec2 door = abs(vCarYZ - vec2(0.514, 0.074)) - vec2(0.24, 0.49);
          float gap = length(max(door, 0.0)) - 0.048;
          float aa = max(fwidth(gap), 0.002);
          float seam = 1.0 - smoothstep(0.0, 0.004 + aa, abs(gap));
          outgoingLight *= 1.0 - 0.63 * seam * min(1.0, 0.009 / aa);
          vec2 handle = abs(vCarYZ - vec2(0.735, -0.335)) - vec2(0.003, 0.055);
          float grip = 1.0 - smoothstep(0.009, 0.018, length(max(handle, 0.0)));
          outgoingLight = mix(outgoingLight, vec3(0.017, 0.021, 0.027), grip);
        }
        ${panorama ? REFLECTION : ''}
        ${panorama && (snow || dust) ? SPLASH : ''}
        ${panorama && night ? CITY_LIGHTS : ''}
        #include <opaque_fragment>`)
  }
}

// 차체 공간의 세 가지 크기의 얼룩을 겹친다. 주행 중 무늬가 미끄러지지 않는다.
const REFLECTION_VARYINGS = /* glsl */ `
  uniform float dust;
  uniform sampler2D carEnvironment;
  uniform mat3 environmentUV;
  float flakes(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f*f*(3.0-2.0*f);
    vec4 t = dot(i, vec2(31.7, 117.3)) + vec4(0.,31.7,117.3,149.);
    vec4 h = fract(sin(t) * 12345.65);
    vec2 a = mix(h.xz, h.yw, f.x);
    return mix(a.x, a.y, f.y);
  }`

const REFLECTION = /* glsl */ `
  vec3 worldRay = normalize((vec4(ray, 0.0) * viewMatrix).xyz);
  vec2 skyUV = vec2(atan(worldRay.z, -worldRay.x) * RECIPROCAL_PI2,
                    0.5 + asin(clamp(worldRay.y, 0.0, 1.0)) * RECIPROCAL_PI);
  vec3 horizon = texture2D(carEnvironment, (environmentUV * vec3(skyUV,1.)).xy, 1.15).rgb;
  // 유리에서만 원경이 뚜렷하다. 앞·뒤 램프, 스포일러와 번호판은 그대로 둔다.
  float glass = smoothstep(0.78, 0.97, vCarYZ.x) *
                (1.0 - smoothstep(0.05, 0.18, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))));
  outgoingLight = mix(outgoingLight, 0.26 * outgoingLight + vec3(0.009,0.02,0.045), glass);
  outgoingLight += horizon * coat * (0.026 + 0.14 * rim + 0.18 * glass) * (1.0 - lens);
  `

const SPLASH = /* glsl */ `
  if (vCarYZ.x < 0.94 && lens + front + band < 0.5) {
    float aft = 1.0 - smoothstep(-1.85, -0.83, vCarYZ.y);
    float wheel = 1.0 - smoothstep(0.06, 0.66, abs(abs(vCarYZ.y) - 1.32));
    vec2 p = vec2(vCarX + vCarYZ.y * 0.79, vCarYZ.x - 0.13 * abs(vCarX));
    float salt = flakes(p * 7.2) * 0.50 + flakes(p * 28.0) * 0.32 + flakes(p * 81.0) * 0.18;
    float line = 0.11 + 0.19 * aft + 0.09 * wheel + 0.72 * (salt - 0.43);
    float caked = smoothstep(-0.085, 0.10, line - p.y);
    vec3 snow = mix(vec3(0.20,0.24,0.34),vec3(0.62,0.73,0.9),salt);
    snow *= 0.78 + 0.45 * smoothstep(-0.4, 0.6, dot(normal,viewMatrix[1].xyz));
    vec3 dry = vec3(0.45, 0.20, 0.073) * (0.5 + salt);
    float sand = 1.0 - smoothstep(0.04,0.58,p.y - 0.48 * (salt - 0.5));
    outgoingLight = mix(outgoingLight, mix(snow, dry, dust), mix(0.84 * caked, 0.41 * sand, dust));
  }`

// 창과 어깨선에 양옆 네온이 길게 비친다. 시점에 따라 강조되는 부분이 움직인다.
const CITY_LIGHTS = /* glsl */ `
  float outline = (1.0 - smoothstep(0.015,0.096,abs(skyY-0.13))) +
                  0.53 * (1.0-smoothstep(0.015,0.12,abs(skyY-0.54)));
  outgoingLight += flank * (0.11 + 0.38 * rim) * outline * (side + glass * 0.42) * (1.-lens);
`
