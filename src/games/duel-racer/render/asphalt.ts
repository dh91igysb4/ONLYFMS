// 도로 한 장에 결·마모와 야간 반사를 입힌다. 물리와 공유하는 꼭짓점·삼각형은 건드리지 않는다.
import {
  BufferAttribute, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping,
  type BufferGeometry, type MeshLambertMaterial,
} from 'three'
import { sideAt } from '../course/road.ts'
import type { Course } from '../course/types.ts'
import { lampSpots } from './props.ts'
import { COAST, HIGHWAY, RUNWAY, SAND } from './roadDetails.ts'
import { PACKED_SNOW, SNOW_LIGHT } from './snowRoad.ts'
import type { Theme } from './themes.ts'

// 한 채널의 작은 난수 지도를 서로 다른 비율로 반복한다. 먼 곳의 결은 밉맵에서 평균이 된다.
function grainTexture(): DataTexture {
  const data = new Uint8Array(128 * 128)
  let seed = 983
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const tex = new DataTexture(data, 128, 128, RedFormat)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.needsUpdate = true
  return tex
}

/** buildRoad 순서대로 왼쪽(+옆)·오른쪽(-옆) 각 점에 횡거리, 누적 거리, 반폭, 가로등 순번을 붙인다. */
export function dressRoad(geo: BufferGeometry, mat: MeshLambertMaterial, course: Course, theme: Theme): void {
  const night = theme.stars
  const snow = course.theme === 'alpine'
  const detail = { coast: COAST, plain: RUNWAY, 'neon-sky': HIGHWAY, canyon: SAND, alpine: '', 'neon-street': '' }[course.theme]
  const n = course.centerline.length
  const coord = new BufferAttribute(new Float32Array(2 * n * 4), 4)
  const side = night ? new BufferAttribute(new Float32Array(2 * n * 3), 3) : null
  const lamps = night && theme.lamps ? lampSpots(course, theme.lamps.every, 1.2) : []
  let distance = 0
  let k = 0
  for (let i = 0; i < n; i++) {
    const p = course.centerline[i]
    const q = course.centerline[Math.max(0, i - 1)]
    distance += Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)
    const h = course.width[i] / 2
    // 실제 등 사이를 보간해 좌우가 바뀌는 위치를 맞춘다. 출발·도착 구간은 같은 간격으로 연장.
    if (k + 2 < lamps.length && i >= lamps[k + 1].i) k++
    const phase = lamps.length < 2 ? 0 : k + (i - lamps[k].i) / (lamps[k + 1].i - lamps[k].i)
    coord.setXYZW(i * 2, h, distance, h, phase)
    coord.setXYZW(i * 2 + 1, -h, distance, h, phase)
    if (side) {
      const s = sideAt(course, i)
      side.setXYZ(i * 2, s.x, s.y, s.z)
      side.setXYZ(i * 2 + 1, s.x, s.y, s.z)
    }
  }
  geo.setAttribute('roadCoord', coord)
  if (side) geo.setAttribute('roadSide', side)

  const last = lamps.length - 1
  const pitch = last > 0 ? (coord.getY(2 * lamps[last].i) - coord.getY(2 * lamps[0].i)) / last : 1
  const lampTint = new Color(last > 0 && theme.lamps ? theme.lamps.color : 0)
  const texture = grainTexture()
  mat.addEventListener('dispose', () => texture.dispose())
  mat.customProgramCacheKey = () => snow ? 'packed-snow' : 'asphalt-' + course.theme + (night ? '-lit' : '-day')
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.laneInk = { value: new Color(theme.lane) }
    sh.uniforms.edgeInk = { value: new Color(theme.edge) }
    sh.uniforms.outerInk = { value: new Color(night ? '#ff459d' : theme.edge) }
    sh.uniforms.roadGrain = { value: texture }
    if (night) {
      sh.uniforms.lampPitch = { value: pitch }
      sh.uniforms.lampTint = { value: lampTint }
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 roadCoord;
        varying vec4 vRoad;
        ${night ? 'attribute vec3 roadSide; varying vec3 vRoadEye;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRoad = roadCoord;
        ${night ? `
          vec3 eyeOffset = cameraPosition - position;
          vRoadEye = vec3(roadCoord.x + dot(eyeOffset, roadSide),
                          dot(-eyeOffset, cross(roadSide, normal)), dot(eyeOffset, normal));` : ''}`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>', `#include <lights_lambert_pars_fragment>
        uniform sampler2D roadGrain;
        ${ROAD_NORMAL}
        uniform vec3 laneInk, edgeInk, outerInk;
        varying vec4 vRoad;
        ${night ? 'uniform vec3 lampTint; uniform float lampPitch; varying vec3 vRoadEye;' : ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${snow ? PACKED_SNOW : [SURFACE, night ? WET : DRY, course.theme === 'plain' ? '' : MARKINGS, detail].join('\n')}`)
      .replace('#include <opaque_fragment>', `
        ${snow ? SNOW_LIGHT : ASPHALT_LIGHT}
        #include <opaque_fragment>`)
  }
}

// 화면에서 실제 길이당 높이 변화량을 구한다. 비탈에서도 법선이 노면을 따라 기운다.
const ROAD_NORMAL = /* glsl */ `
  vec3 roadNormal(vec3 n, float h) {
    vec3 dx = dFdx(-vViewPosition);
    vec3 dy = dFdy(-vViewPosition);
    vec3 u = cross(dy, n);
    vec3 v = cross(n, dx);
    float det = dot(dx, u);
    vec3 slope = sign(det) * (dFdx(h) * u + dFdy(h) * v) / max(0.0000001, abs(det));
    return normalize(n - slope * min(1.0, 0.65 / max(0.0001, length(slope))));
  }
`

const ASPHALT_LIGHT = /* glsl */ `
  #if NUM_DIR_LIGHTS > 0
    float gloss = saturate(dot(reflect(-geometryViewDir, normal), directionalLights[0].direction));
    outgoingLight += reflectedLight.directDiffuse * (0.5 + grit) * 1.6 * pow(gloss, 24.0);
  #endif
`

const SURFACE = /* glsl */ `
  vec2 road = vRoad.xy;
  float halfWidth = vRoad.z;
  float shoulder = halfWidth - abs(road.x);
  float grit = texture2D(roadGrain, road * 0.32).r - 0.5;
  float grooves = texture2D(roadGrain, road * vec2(0.073, 0.0031)).r - 0.5;
  float patchiness = texture2D(roadGrain, road * vec2(0.006, 0.0016)).r - 0.5;

  // A worn pair of tire paths follows the center of each lane.
  float laneWidth = halfWidth * 0.5;
  float laneOffset = (fract(road.x / laneWidth) - 0.5) * laneWidth;
  float track = abs(abs(laneOffset + patchiness * 0.28) - 0.82);
  float wear = (1.0 - smoothstep(0.08, 0.59, track)) * (1.0 - smoothstep(0.18, 0.56, fwidth(road.x)));
  float edgeShade = mix(0.58, 1.0, smoothstep(0.0, 2.5, shoulder));
  float surface = (1.0 + 0.56 * grit + 0.26 * grooves + 0.18 * patchiness - 0.16 * wear) * edgeShade;
  diffuseColor.rgb *= surface;
  normal = roadNormal(normal, 0.0029 * grit + 0.0033 * grooves);
`

const DRY = /* glsl */ `
  // Fade out subpixel seams.
  float seam = abs(mod(road.y, 27.0) - 13.5 + 0.06 * grooves);
  float joint = (1.0 - smoothstep(0.012, 0.065, seam)) * (1.0 - smoothstep(0.04, 0.23, fwidth(road.y)));
  diffuseColor.rgb *= 1.0 - 0.32 * joint;
  float haze = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
  totalEmissiveRadiance += vec3(0.026, 0.031, 0.042) * haze * haze * surface;
`

const WET = /* glsl */ `
  float lateral = road.x / halfWidth;
  float ripple = texture2D(roadGrain, road * vec2(0.018, 0.082)).r - 0.5;
  float wetness = max(0.12, 1.0 + 1.9 * ripple + 0.9 * grooves + patchiness + 0.9 * grit);
  vec3 neon = mix(vec3(1.0, 0.022, 0.40), vec3(0.01, 0.65, 1.0), smoothstep(-0.25, 0.25, lateral));
  float wash = smoothstep(0.0, 1.0, abs(lateral) + patchiness * 0.13);
  float gleam = 1.0 - smoothstep(0.0, 0.85, abs(shoulder - 1.3 + ripple * 0.65));
  totalEmissiveRadiance += vec3(0.009, 0.014, 0.033) * surface;
  float veil = abs(abs(road.x - 0.54 * vRoadEye.x) - halfWidth * 0.46 + ripple * 0.56);
  float neonTrail = smoothstep(-0.14, 0.41, patchiness + 0.23 * grooves) / (1.0 + veil * veil);
  totalEmissiveRadiance += neon * (0.065 * wash + 0.092 * gleam + 0.12 * neonTrail) * wetness;

  // Project the reflected lamp (7 m below the road) along the local tangent.
  float ratio = clamp(vRoadEye.z / (max(0.0, vRoadEye.z) + 7.0), 0.10, 0.75);
  float phase = vRoad.w + vRoadEye.y * (1.0 / ratio - 1.0) / lampPitch;
  float nearest = floor(phase + 0.5);
  float side = 1.0 - 2.0 * mod(nearest, 2.0);
  float x = mix(vRoadEye.x, side * halfWidth, ratio);
  float scatter = abs(road.x - x + 0.47 * ripple + 0.36 * patchiness);
  float streak = (1.0 - smoothstep(0.0, 0.48, abs(phase - nearest))) * (1.0 - smoothstep(0.04, 0.44, fwidth(phase)));
  float glint = 0.24 / (1.0 + 13.0 * scatter * scatter);
  float bloom = 0.105 * (1.0 - smoothstep(0.0, 2.4, scatter));
  totalEmissiveRadiance += (lampTint * glint + neon * bloom) * streak * wetness;

  // Diffuse pools stay under the actual lamps as the camera moves.
  float litSide = 1.0 - 2.0 * mod(floor(vRoad.w + 0.5), 2.0);
  vec2 pool = vec2((road.x - litSide * (halfWidth - 2.3)) / 5.6, (fract(vRoad.w + 0.5) - 0.5) * 4.0);
  totalEmissiveRadiance += lampTint * 0.065 * (1.0 - smoothstep(0.0, 1.0, dot(pool, pool))) * surface;
`

// 차선도 노면과 같은 좌표로 그려 굽이나 비탈에서 뜨지 않는다. 원거리에는 픽셀 폭만큼 흐린다.
const MARKINGS = /* glsl */ `
  vec2 footprint = max(fwidth(road) * 0.55, vec2(0.003));
  float ax = footprint.x;
  float dash = 1.0 - smoothstep(1.7 - footprint.y, 1.7 + footprint.y, abs(mod(road.y + 6.0, 12.0) - 6.0));
  float middle = 1.0 - smoothstep(0.12 - ax, 0.12 + ax, abs(road.x));
  float divider = 1.0 - smoothstep(0.075 - ax, 0.075 + ax, abs(abs(road.x) - laneWidth));
  float line = dash * (middle + 0.44 * divider * step(halfWidth, 40.0)) * (1.0 - smoothstep(0.24, 0.65, ax));
  float edge = 1.0 - smoothstep(0.115 - ax, 0.115 + ax, abs(shoulder - 0.59));
  float stud = (1.0 - smoothstep(0.05 - ax, 0.05 + ax, abs(shoulder - 0.21)))
             * (1.0 - smoothstep(0.35 - footprint.y, 0.35 + footprint.y, abs(mod(road.y, 6.0) - 3.0)));
  vec3 edgeTint = mix(outerInk, edgeInk, step(0.0, road.x));
  float ink = min(1.0, line + edge + stud);
  float paint = clamp(0.85 + 0.51 * grit + 0.28 * patchiness, 0.41, 1.0);
  diffuseColor.rgb *= 1.0 - ink;
  totalEmissiveRadiance = totalEmissiveRadiance * (1.0 - ink)
    + (laneInk * line + edgeTint * edge + vec3(stud)) * (0.84 + 0.25 * grit) * paint;
`
