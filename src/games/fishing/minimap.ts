// 큰 지도의 축소 그림. 칸마다 3×3px 무늬(타일 종류별 바탕·무늬 두 색)로 그려 맵 id별 PNG 주소로 캐시한다.
// 그림 안 색은 "낚시 캔버스 내부 색" 예외라 여기 색표에만 둔다. 브라우저 전용(document로 오프스크린 캔버스를 만든다).
import { spotTiles } from './atlas.ts'
import { tileAt, type MapDef, type TileKind } from './map.ts'

/** 칸당 px */
export const MINIMAP_PX = 3

type Look = { base: string; mark: string; glyph: readonly [string, string, string] }
const PLAIN = ['bbb', 'bbb', 'bbb'] as const
const look = (base: string, mark: string, glyph: readonly [string, string, string] = PLAIN): Look => ({ base, mark, glyph })
const TREE_GLYPH = ['bmb', 'mmm', 'bmb'] as const
const PLANK_GLYPH = ['bbb', 'mmm', 'bbb'] as const

/** 타일 종류별 [바탕, 무늬] 색과 3×3 무늬('b' 바탕 / 'm' 무늬). 물 종류는 무늬 없이 바탕색만 서로 다르다 */
export const MINIMAP_LOOK: Readonly<Record<TileKind, Look>> = {
  water: look('#2f7fb5', '#2f7fb5'),
  river: look('#4fa6d6', '#4fa6d6'),
  pond: look('#245f8c', '#245f8c'),
  basin: look('#3a8fc4', '#3a8fc4'),
  lake: look('#1f6f78', '#1f6f78'),
  'cave-pool': look('#1d3352', '#1d3352'),
  crystal: look('#5a6fd0', '#5a6fd0'),
  lava: look('#d8461f', '#d8461f'),
  lagoon: look('#3cc4b4', '#3cc4b4'),
  falls: look('#8fd0ea', '#e4f6fc', ['mbm', 'mbm', 'mbm']),
  sand: look('#f0dca8', '#f0dca8'),
  grass: look('#78b85c', '#78b85c'),
  path: look('#d6b27a', '#d6b27a'),
  flower: look('#78b85c', '#f28fae', ['bbb', 'bmb', 'bbb']),
  tree: look('#3f8a4f', '#1f3a2c', TREE_GLYPH),
  palm: look('#f0dca8', '#2a7a49', TREE_GLYPH),
  rock: look('#9eabb3', '#5d6872', ['bbb', 'bmb', 'bbb']),
  fence: look('#78b85c', '#a2703f', ['bbb', 'mmm', 'bbb']),
  pier: look('#c8925a', '#86562f', PLANK_GLYPH),
  dock: look('#b97d4c', '#7c4b2b', PLANK_GLYPH),
  bridge: look('#c8925a', '#86562f', ['mbm', 'mbm', 'mbm']),
  building: look('#9fcbd8', '#d9654b', ['mmm', 'bbb', 'bbb']),
  door: look('#9fcbd8', '#4a3a4a', ['bbb', 'bmb', 'bmb']),
  floor: look('#4a5a75', '#4a5a75'),
  wall: look('#efe9df', '#efe9df'),
  bench: look('#78b85c', '#8b5a2b', ['bbb', 'bmb', 'bbb']),
  deco: look('#78b85c', '#c9a06a', ['bbb', 'bmb', 'bbb']),
  monument: look('#f0dca8', '#8a8f96', ['bmb', 'bmb', 'mmm']),
  cliff: look('#8f8993', '#5a5560', ['bbb', 'bbb', 'mmm']),
  // 등대 갯바위 바닥: 회색 바위에 짙은 틈
  crag: look('#8e8c86', '#64625d', ['bmb', 'bbb', 'mbb']),
  'cave-floor': look('#4a4553', '#4a4553'),
  'cave-wall': look('#25212c', '#25212c'),
  'cave-mouth': look('#8f8993', '#2a2433', ['bbb', 'bmb', 'bmb']),
  // 낚시 5부: 진흙은 물때와 무관한 갯벌 무늬(축소 그림은 한 번만 만든다), 얼음은 흰 바탕 금무늬
  mud: look('#8a7356', '#5f4d39', ['bmb', 'bbb', 'mbb']),
  ice: look('#e6f2f8', '#9fc3d6', ['mbb', 'bmb', 'bbm']),
  // 낚시 5부 M2: 갯골·늪·수렁은 물(무늬 없음, 바탕색만 다르다), 데크는 판자, 갈대·고사목은 나무처럼
  creek: look('#5e8e8c', '#5e8e8c'),
  marsh: look('#65805a', '#65805a'),
  bog: look('#2f2b22', '#2f2b22'),
  boardwalk: look('#a8936c', '#6e5a40', PLANK_GLYPH),
  reed: look('#8fa452', '#7a4a2a', ['mbm', 'bmb', 'bmb']),
  deadtree: look('#6f8a4a', '#4e4439', TREE_GLYPH),
  // 낚시 5부 M3: 온천·심해는 물(바탕색만), 눈은 흰 바탕, 눈 소나무는 나무처럼, 갑판은 판자, 선체·돛대는 짙은 나무
  hotspring: look('#7cc8c0', '#7cc8c0'),
  deep: look('#173f6b', '#173f6b'),
  snow: look('#f4f8fb', '#f4f8fb'),
  snowpine: look('#e8f0f4', '#2f5a48', TREE_GLYPH),
  deck: look('#9c7a52', '#6a4e32', PLANK_GLYPH),
  hull: look('#5a3e2a', '#3a2818', ['bbb', 'mmm', 'bbb']),
  mast: look('#9c7a52', '#3a2818', ['bmb', 'bmb', 'bmb']),
}

/** 고른 낚시 자리 칸에 겹칠 밝은 색(반투명) */
const HIGHLIGHT = 'rgba(255, 244, 170, 0.75)'
const HIGHLIGHT_EDGE = '#2a2135'

/** 맵 칸을 MINIMAP_PX 무늬로 ctx에 그린다. 같은 색이 이어지는 바탕은 칸 단위로 한 번씩 칠한다 */
export function drawMinimap(ctx: CanvasRenderingContext2D, map: MapDef): void {
  const P = MINIMAP_PX
  for (let ty = 0; ty < map.h; ty++) {
    for (let tx = 0; tx < map.w; tx++) {
      const kind = tileAt(map, tx, ty)
      if (kind === null) continue
      const lk = MINIMAP_LOOK[kind]
      ctx.fillStyle = lk.base
      ctx.fillRect(tx * P, ty * P, P, P)
      if (lk.mark === lk.base) continue
      ctx.fillStyle = lk.mark
      for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) if (lk.glyph[y][x] === 'm') ctx.fillRect(tx * P + x, ty * P + y, 1, 1)
    }
  }
}

/** 오프스크린 캔버스에 그려 PNG 주소를 만들고 캔버스를 바로 놓아 준다(iOS 메모리). 2D 컨텍스트가 없으면 null */
function render(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): string | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  try {
    const ctx = canvas.getContext('2d')
    if (!ctx || typeof ctx.fillRect !== 'function') return null
    draw(ctx)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}

const miniCache = new Map<string, string | null>()
const highlightCache = new Map<string, string | null>()

/** Same cell centres as the pixel map. The larger chart draws one continuous
 * roof per row, inset shadows, shallows, and distinct tree canopies. */
export function drawChart(ctx: CanvasRenderingContext2D, map: MapDef, p: number): void {
  const color: Partial<Record<TileKind, string>> = {
    grass:'#8fc576', flower:'#90c576', sand:'#f6daa0', water:'#4b9ec4', river:'#5bb5cd',
    path:'#edc88d', tree:'#8fc576', snowpine:'#d9eff4', palm:'#f6daa0',
    building:'#c76544', door:'#ffda83', cliff:'#9b937c', pier:'#be8650', bridge:'#be8650',
  }
  const fill = (x:number, y:number, w:number, h:number, c:string) => {
    ctx.fillStyle = c
    ctx.fillRect(x*p, y*p, w*p, h*p)
  }
  const dot = (x:number, y:number, radius:number, c:string) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(x*p, y*p, radius*p, 0, Math.PI*2)
    ctx.fill()
  }
  const at = (x:number, y:number) => tileAt(map,x,y)
  for (let y=0; y<map.h; y++) for (let x=0; x<map.w; x++) {
    const k = at(x,y)
    if (!k) continue
    const ground = k === 'rock' ? [at(x-1,y),at(x+1,y),at(x,y-1),at(x,y+1)]
      .find(t => t==='sand' || t==='grass' || t==='snow' || t==='cave-floor') : null
    const base = ground ?? k
    fill(x,y,1,1,color[base] ?? MINIMAP_LOOK[base].base)
  }
  for (let y=0; y<map.h; y++) for (let x=0; x<map.w; x++) {
    const kind = at(x,y)
    if (!kind) continue
    const n = ((x*47+y*17+x*y*13)%37)/37
    if (kind === 'water' || kind === 'river' || kind === 'lagoon' || kind === 'lake') {
      const coast = [at(x,y-1), at(x+1,y), at(x,y+1), at(x-1,y)]
      coast.forEach((k,i) => {
        if (k !== 'sand' && k !== 'grass' && k !== 'cliff') return
        fill(x,y,1,1,'#83e7d88a')
        fill(x+(i === 1 ? .9 : 0), y+(i === 2 ? .9 : 0), i % 2 ? .1 : 1, i%2?1:.1, '#fffcdf')
      })
      if (n<.11) fill(x+.15,y+.32+n*4,.35+n*3,.07,'#dcfff794')
    } else if (kind === 'tree' || kind === 'palm' || kind === 'snowpine' || kind === 'deadtree') {
      const cx = x+.41+n*.18, cy = y+.47
      fill(cx-.08,y+.63,.16,.36,'#755034')
      if (kind !== 'deadtree') {
        dot(cx,cy+.1,.43,'#255b4c')
        dot(cx,cy,.41,n>.4?'#368764':'#408e58')
        dot(cx-.09,cy-.1,.27,kind==='snowpine'?'#f8f8e9':n>.4?'#73b866':'#95bd61')
      }
    } else if (kind === 'rock' || kind === 'cliff') {
      dot(x+.5,y+.53,.47,'#70797e')
      dot(x+.45,y+.42,.38,'#b6b3a5')
    } else if (kind === 'building') {
      fill(x,y+.81,1,.19,'#ad5138')
      if (at(x,y-1)!==kind) fill(x,y,1,.2,'#ffbd79')
      if (at(x+1,y)!==kind) fill(x+.86,y,.14,1,'#8d4a38')
      if (at(x,y+1)!==kind) {
        fill(x,y+.3,1,.7,'#ffdda3')
        if (x%2===0) fill(x+.23,y+.45,.54,.42,'#425d69')
      }
    } else if (kind === 'door') {
      fill(x+.14,y+.13,.72,.87,'#704634')
      dot(x+.63,y+.61,.09,'#ffd27c')
    } else if (kind === 'pier' || kind === 'bridge' || kind === 'dock' || kind === 'boardwalk') {
      fill(x,y,1,.1,'#80552f')
      fill(x,y+.14,1,.1,'#f2c789')
    } else if (kind === 'flower') {
      dot(x+.5,y+.5,.24,'#ffebbb')
      dot(x+.5,y+.5,.12,'#f08762')
    } else if (kind === 'sand' || kind === 'grass' || kind === 'path') {
      if (n < .18) dot(x+.34+n,y+.31+n*2,.09,'#fff8c983')
    } else if (MINIMAP_LOOK[kind].mark !== MINIMAP_LOOK[kind].base) {
      dot(x+.5,y+.5,.26,MINIMAP_LOOK[kind].mark)
    }
  }
}

/** 맵 id별 PNG 주소. 처음 한 번만 그린다. 그리지 못하면 null(그 null도 해제 전까지 캐시) */
export function minimapUrl(map: MapDef, illustrated = false): string | null {
  if (illustrated) {
    const key = `chart:${map.id}`
    if (!miniCache.has(key)) {
      const p = Math.min(14, Math.max(1, Math.floor(1024 / Math.max(map.w, map.h))))
      miniCache.set(key, render(map.w * p, map.h * p, ctx => drawChart(ctx, map, p)))
    }
    const chart = miniCache.get(key)
    if (chart) return chart
  }
  if (miniCache.has(map.id)) return miniCache.get(map.id)!
  const url = render(map.w * MINIMAP_PX, map.h * MINIMAP_PX, (ctx) => drawMinimap(ctx, map))
  miniCache.set(map.id, url)
  return url
}

/** 그 자리 설 자리·물 칸을 밝게 칠한 투명 PNG. (맵 id, 자리)별 캐시. 모르는 자리·실패면 null */
export function spotHighlightUrl(map: MapDef, spot: string): string | null {
  const key = `${map.id}|${spot}`
  if (highlightCache.has(key)) return highlightCache.get(key)!
  const { stands, waters } = spotTiles(map, spot)
  if (stands.length === 0) return null
  const P = MINIMAP_PX
  const url = render(map.w * P, map.h * P, (ctx) => {
    for (const c of waters) {
      ctx.fillStyle = HIGHLIGHT
      ctx.fillRect(c.tx * P, c.ty * P, P, P)
    }
    for (const c of stands) {
      ctx.fillStyle = HIGHLIGHT_EDGE
      ctx.fillRect(c.tx * P, c.ty * P, P, P)
      ctx.fillStyle = HIGHLIGHT
      ctx.fillRect(c.tx * P + 1, c.ty * P + 1, P - 2, P - 2)
    }
  })
  highlightCache.set(key, url)
  return url
}

/** 캐시를 비운다. 게임 화면을 떠날 때 장면 캐시와 함께 부른다 */
export function releaseMinimapCache(): void {
  miniCache.clear()
  highlightCache.clear()
}

/**
 * 표시 배율. 2배 이상 들어가면 정수 배(또렷하게), 1~2배 사이 폭이면 폭을 꽉 채우는 소수 배
 * (320px 폰에서 1배 144px은 너무 작다. 3px 무늬라 소수 배로 늘려도 칸 경계가 1px 안쪽으로만 흔들린다), 더 좁으면 1.
 */
export function minimapScale(innerWidth: number, map: MapDef): number {
  const fit = innerWidth / (map.w * MINIMAP_PX)
  if (fit >= 2) return Math.floor(fit)
  return Math.max(1, Math.floor(fit * 100) / 100)
}
