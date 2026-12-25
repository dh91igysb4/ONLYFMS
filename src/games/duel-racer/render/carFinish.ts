import { Color, type MeshLambertMaterial, Vector4 } from 'three'
import type { CourseTheme } from '../course/types.ts'
import type { Theme } from './themes.ts'

// 원본 텍스처에서 후미등이 들어 있는 구역(픽셀). 빨강으로 재도색해도 범퍼까지 빛나지 않게 한다.
// GT1 재질은 RMX와 BX300이 공유한다. P993은 가운데 띠와 양쪽 등이 따로 있다.
type Rect = [number, number, number, number]
const lamps: Record<string, [height: number, main: Rect, extra?: Rect]> = {
  DaleAristocrat_PS1: [128, [0, 55, 36, 59], [20, 62, 37, 64]],
  PS1_Aventus_Sketchfab: [128, [18, 21, 33, 24], [11, 26, 35, 29]],
  GT1: [128, [101, 65, 158, 74], [200, 64, 255, 82]],
  'car_dch9.mat': [256, [139, 40, 176, 44], [139, 44, 194, 49]],
  'car_bmw50.mat': [256, [130, 133, 183, 153]],
  'car_p93c0.mat': [256, [192, 124, 236, 147], [192, 62, 256, 72]],
}

/** 차체의 기존 색·명암 위에 하늘과 양옆의 빛을 비춘다. 모든 차종·코스가 셰이더 하나를 공유한다. */
export function dressCar(mat: MeshLambertMaterial, theme: Theme, id: CourseTheme): void {
  if (!mat.map) return
  mat.customProgramCacheKey = () => 'racer-car-finish'
  mat.onBeforeCompile = (sh) => {
    const [h, main, extra] = lamps[mat.name] ?? [256]
    const bounds = (r?: Rect) => r
      ? new Vector4(r[0] / 256, r[1] / h, r[2] / 256, r[3] / h)
      : new Vector4(-1, -1, -1, -1)
    const night = theme.stars
    sh.uniforms.lampMain = { value: bounds(main) }
    sh.uniforms.lampExtra = { value: bounds(extra) }
    // Charger는 미등도 원래 차체와 같은 색상 범위라 재도색 때 색이 바뀐다.
    sh.uniforms.lampFloor = { value: mat.name === 'car_dch9.mat' ? 0.64 : 0 }
    sh.uniforms.carLeft = { value: new Color(night ? '#34eaff' : id === 'coast' ? '#a6bfff' : theme.sky[1]) }
    sh.uniforms.carRight = { value: new Color(night ? '#ff459d' : theme.sun.color) }
    sh.uniforms.carSky = { value: new Color(night ? '#879eff' : theme.sky[0]) }
    sh.uniforms.carFill = { value: night ? 0.38 : 0.20 }

    // 바퀴의 로컬 y는 축 기준 최대 0.35m. 차체 아래쪽은 완만하게 어둡게 남긴다.
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCarYZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarYZ = position.yz;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vCarYZ;
        uniform vec3 carLeft, carRight, carSky;
        uniform vec4 lampMain, lampExtra;
        uniform float carFill, lampFloor;

        float inLamp(vec2 uv, vec4 rect) {
          vec2 hit = step(rect.xy, uv) * step(uv, rect.zw);
          return hit.x * hit.y;
        }`)
      // 지평선 위의 가는 빛 띠, 창과 루프에 비치는 하늘, 해 방향의 작은 하이라이트.
      .replace('#include <opaque_fragment>', `
        float coat = smoothstep(0.35, 0.73, vCarYZ.x);
        vec3 ray = reflect(-geometryViewDir, normal);
        float skyY = dot(ray, viewMatrix[1].xyz);
        float rim = pow3(1.0 - saturate(dot(normal, geometryViewDir)));
        float side = smoothstep(0.04, 0.85, abs(ray.x));
        vec3 flank = mix(carLeft, carRight, smoothstep(-0.6, 0.6, ray.x));

        float stripe = 1.0 - smoothstep(0.015, 0.12, abs(skyY - 0.26));
        vec3 sheen = carSky * smoothstep(-0.1, 0.65, skyY) * (0.055 + 0.26 * rim);
        sheen += flank * (0.12 * side * side + 0.32 * rim + stripe * (0.055 + 0.25 * side));
        #if NUM_DIR_LIGHTS > 0
          float glint = smoothstep(0.985, 1.0, dot(ray, directionalLights[0].direction));
          sheen += directionalLights[0].color * (0.26 * glint * glint);
        #endif
        outgoingLight += coat * (carFill * diffuseColor.rgb + sheen);

        float lens = max(inLamp(vMapUv, lampMain), inLamp(vMapUv, lampExtra));
        float red = diffuseColor.r - 2.0 * max(diffuseColor.g, diffuseColor.b);
        float light = lens * step(vCarYZ.y, -1.65) * max(lampFloor, smoothstep(0.002, 0.075, red));
        outgoingLight += vec3(1.0, 0.034, 0.017) * light * (0.55 + carFill * 1.6);
        #include <opaque_fragment>`)
  }
}
