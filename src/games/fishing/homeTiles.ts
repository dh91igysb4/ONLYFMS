// 집 안(home) 칸마다 겹쳐 그릴 타일 이름(그림 전용, 걷기·놓기 규칙과 무관). 그림은 houseArt.ts.
// 집 안 맵(home.ts homeMap)은 늘 같은 모양이다: 맨 위 두 줄은 위 벽(윗단·아랫단), 왼쪽·오른쪽 끝 열과 맨 아래 줄은 벽 윗면,
// 아래 벽 가운데 문 칸만 바닥. 가구가 놓인 칸은 'Y'(못 걷는 칸)지만 바닥으로 그리고, 가구 맨 아래 줄 칸에 그늘을 깐다.
import { propAt, tileAt, type MapDef } from './map.ts'

/** 칸 (tx, ty)에 아래부터 겹쳐 그릴 타일 이름. 가구 그림은 넣지 않는다(장면이 위에 덧그린다) */
export function homeTileLayers(map: MapDef, tx: number, ty: number): string[] {
  const { w, h } = map
  const floorish = (x: number, y: number) => tileAt(map, x, y) === 'floor' || propAt(map, x, y) !== undefined
  if (floorish(tx, ty)) {
    if (ty === h - 1) return ['home-floor', 'home-door']
    const out = ['home-floor']
    if (ty === 2) out.push('home-shade-n')
    if (tx === 1) out.push('home-shade-w')
    if (tx === w - 2) out.push('home-shade-e')
    const prop = propAt(map, tx, ty)
    if (prop && ty === prop.ty + (prop.span?.[1] ?? 1) - 1) out.push('home-furn-shadow')
    return out
  }
  const left = tx === 0
  const right = tx === w - 1
  if (ty === h - 1) return [left ? 'home-wall-bl' : right ? 'home-wall-br' : 'home-wall-bottom']
  if (left) return [ty === 0 ? 'home-wall-tl' : 'home-wall-left']
  if (right) return [ty === 0 ? 'home-wall-tr' : 'home-wall-right']
  if (ty === 0) return ['home-wall-upper']
  if (ty === 1) return ['home-wall-lower']
  return ['home-floor']
}
