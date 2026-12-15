// 2021 드론 13·23·33·43·63초, 2019 벚꽃 155~171초, 건축물현황도 2장.
// x 동쪽, z 남쪽, 운동장 0. 1 복셀 = 0.21875 m. 수치가 없는 구간은 기존 지형과 보간한다.
import type { Terrain } from './data.ts'
import { rear, rearHeight, inRear } from './rearSteps.ts'

export type Flight = {
  name: string; x: number; z: number; east: boolean; length: number; width: number
  from: number; to: number; steps: number
}

// 2복셀 격자 위의 양 끝 참. 단 수는 높이 차와 디딤 깊이로 추정.
export const stairs: Flight[] = [
  { name:'벽돌 마당', x:700,z:410,east:false,length:28,width:24,from:10,to:-3,steps:17 },
  { name:'운동장 서편', x:758,z:342,east:true,length:24,width:26,from:10,to:2,steps:11 },
  { name:'국기 마당', x:726,z:438,east:true,length:12,width:22,from:-3,to:2,steps:7 },
  { name:'식당 남문', x:526,z:550,east:false,length:24,width:24,from:-18,to:-28.25,steps:14 },
  { name:'본관 동쪽 위', x:976,z:526,east:true,length:24,width:14,from:-16,to:-29,steps:17 },
  { name:'본관 동쪽 아래', x:1006,z:526,east:true,length:26,width:14,from:-29,to:-42,steps:17 },
  { name:'본관 앞 동쪽', x:936,z:664,east:false,length:24,width:32,from:-26,to:-38,steps:16 },
  { name:'연구센터 남쪽 아래', x:320,z:1072,east:true,length:20,width:22,from:-79,to:-68.75,steps:13 },
  { name:'연구센터 남쪽 위', x:346,z:1072,east:true,length:20,width:22,from:-68.75,to:-58.5,steps:13 },
  { name:'벽돌 광장', x:400,z:928,east:false,length:18,width:20,from:-47,to:-58.5,steps:15 },
]

export function flightAt(x: number, z: number) {
  for (const f of stairs) {
    const dx = x - f.x, dz = z - f.z
    if (dx >= 0 && dz >= 0 && dx <= (f.east ? f.length : f.width) && dz <= (f.east ? f.width : f.length)) return f
  }
}

export function flightHeight(f: Flight, u: number, v: number) {
  const k = u * f.steps / f.length
  // 단 코의 수직선은 두 면이 공유한다. 위에서 쏜 광선처럼 높은 디딤판에 붙인다.
  const level = f.to < f.from ? Math.ceil(k-.5) : Math.floor(k+.5)
  return f.from + (f.to - f.from) * (v < 2 || v > f.width - 2 ? k : level) / f.steps
}

export function detailedHeight(x: number, z: number) {
  if (inRear(x,z)) return rearHeight(x,z)
  const f = flightAt(x,z)
  if (f) return flightHeight(f, f.east ? x-f.x : z-f.z, f.east ? z-f.z : x-f.x)
}

const clamp = (a: number) => Math.max(0, Math.min(1,a))
const mix = (a: number,b: number,t: number) => a + (b-a)*clamp(t)
type Profile = [number,number][]
function grade(t: number, points: Profile) {
  for (let i=1; i<points.length; i++) {
    const [a,h] = points[i-1], [b,H] = points[i]
    if (t <= b) return mix(h,H,(t-a)/(b-a))
  }
  return points[points.length-1][1]
}

// 기존 건축물 바닥·구름다리 판과 만나는 위치는 고정. 도로는 중심선에 직각인 단면을 평평하게 한다.
export function refine(t: Terrain) {
  const { heights, w } = t
  function patch(x0:number,z0:number,x1:number,z1:number, height:number | ((x:number,z:number)=>number), blend=0) {
    for(let z=z0-blend; z<=z1+blend; z+=2) for(let x=x0-blend; x<=x1+blend; x+=2) {
      const k = (z*w+x)/2
      const weight = blend ? 1-clamp(Math.max(x0-x,x-x1,z0-z,z-z1)/blend) : 1
      const h = typeof height === 'number' ? height : height(x,z)
      heights[k] = mix(heights[k],h,weight*weight*(3-2*weight))
    }
  }
  // 북쪽 수림대와 서쪽 사면. 배치도 등고선 방향과 건물 앞 평탄면을 경계로
  // 표고점 없는 외곽을 보간해 기존 높이 지도의 직사각형 절단면을 완화한다.
  for(let z=0; z<=778; z+=2) {
    const ridge = grade(z,[[0,25],[128,25],[178,25],[252,-13],[386,-13],[534,-13],[590,-28.25],[730,-28.25],[778,-23]])
    const west = grade(z,[[0,0],[128,-13],[324,-13],[420,-22],[506,-40],[590,-32],[680,-39],[744,-58],[778,-71]])
    const edge = grade(z,[[0,616],[258,616],[330,484],[546,478],[588,438],[744,438],[778,340]])
    for(let x=0;x<edge;x+=2) {
      const shoulder = clamp((edge-x)/110)
      const target = mix(ridge,west,shoulder*shoulder*(3-2*shoulder))
      heights[(z*w+x)/2]=target
    }
    if(z<184) {
      const top=grade(z,[[0,25],[116,25],[184,0]])
      patch(752,z,784,z,x=>mix(top,0,(x-754)/30))
    }
  }
  // 교문과 해태상, 승하차 구간. 경사 변곡점은 기존 길의 높이와 정자 기단을 따른다.
  const entry: Profile = [[782,-40],[830,-46.2],[888,-50],[944,-55],[1024,-62],[1094,-65.25]]
  patch(856,790,898,1094,(_,z)=>grade(z,entry),16)
  patch(846,792,944,916,(_,z)=>grade(z,entry),16)
  patch(740,844,780,884,-53.5,14)
  // 북서쪽 능선과 아름관 앞 대지, 식당·자치관 서편의 관리도로.
  patch(478,302,504,526,-13,12)
  patch(502,376,606,386,-13)
  patch(552,252,604,320,-13,4)
  patch(608,242,684,254,25)
  patch(496,540,522,590,(_,z)=>mix(-13,-28.25,(z-540)/50),6)
  // 학술정보관과 본관 주차장의 가짜 둔덕, 남측 보행로와 숲속쉼터.
  patch(540,554,576,708,-28.25,8)
  patch(522,662,680,714,-28.25,10)
  patch(344,766,528,788,x=>mix(-23,-28.25,(x-358)/154),14)
  patch(524,710,552,766,-28.25,10)
  // 본관 하부 중정. 남쪽 아치 세 곳과 두 측면 통로는 같은 높이로 잇는다.
  // 북측 단차는 흙을 받치는 벽 뒤, 동쪽은 기존 계단 참의 바깥쪽에서 끝낸다.
  patch(826,666,930,698,-38)
  patch(842,688,918,698,-38,16)
  // 연구센터. 배치도 EL 84.4 → 80.3 → 76.7. 서쪽 저층 광장과 동쪽 데크 분리.
  const walk: Profile = [[784,-23],[798,-23],[904,-41.5],[932,-41.5],[990,-58.5]]
  patch(336,784,382,992,(_,z)=>grade(z,walk),8)
  // 연구센터 동쪽 개방층 바닥은 건물 기준 42, 즉 -79+42=-37이다.
  // 사진 33의 필로티와 드론 13·18초의 남북 길 사이를 잇는다. 경사 전이 폭은 추정.
  // 북쪽 기둥 밑(-39.5)을 유지하고, 남쪽으로 내려가는 기존 도로 중심선은 건드리지 않는다.
  patch(316,884,336,990,(x,z)=>{
    const road = grade(z,walk)
    const edge = grade(z,[[884,-39.5],[904,-37],[932,-37],[990,-58.5]])
    return mix(edge,road,(x-316)/20)
  })
  patch(384,824,498,928,-47)
  patch(384,930,498,944,(_,z)=>mix(-47,-58.5,(z-928)/18))
  patch(336,990,502,1070,-58.5)
  patch(316,1072,372,1094,x=>grade(x,[[320,-79],[340,-68.75],[346,-68.75],[366,-58.5]]))
  patch(366,1072,496,1094,-58.5)
  // 운동장 북동 모서리에서 창조관 현관으로 꺾이는 길. 우정2관 앞까지 0 유지.
  patch(986,186,1088,218,x=>grade(x,[[1006,0],[1020,-1],[1076,-12.5],[1088,-13]]),10)
  patch(1076,222,1106,280,-13,10)
  patch(1104,260,1238,294,-13,8)
  // 동쪽 도로와 운동장 사이 법면. 등고선이 좁아지는 남쪽은 옹벽을 남긴다.
  const eastX: Profile = [[302,1132],[368,1130],[416,1098],[474,1072],[526,1046],[556,1032],[610,1012],[646,992]]
  const eastH: Profile = [[302,-14],[334,-16],[368,-19],[404,-24],[436,-29],[474,-34],[520,-40],[550,-44],[580,-44],[616,-43],[648,-41]]
  for(let z=304;z<=648;z+=2) {
    const cx = Math.round(grade(z,eastX)/2)*2, h = grade(z,eastH)
    if(z<=500) patch(996,z,cx-18,z,x=>mix(0,h,(x-996)/(cx-1014)))
    for(let x=cx-26;x<=cx+26;x+=2) {
      const k=(z*w+x)/2
      heights[k]=mix(heights[k],h,(26-Math.abs(x-cx))/10)
    }
  }
  // 구령대의 다리 아래는 통행 가능한 길. 운동장 남쪽 옹벽과 본관 동쪽 계단 앞 참.
  patch(720,510,970,534,(_,z)=>grade(z,[[510,0],[512,-10],[526,-16]]))
  // 운동장의 남쪽 면과 구름다리 교각. 다리 아래 통로와 양옆 단차를 보존한다.
  patch(858,512,904,534,-16)

  patch(720,536,950,554,(_,z)=>mix(-16,-28.25,(z-536)/18))
  patch(940,526,976,540,-16)
  const eastSteps:Profile=[[976,-16],[1000,-29],[1006,-29],[1032,-42]]
  patch(976,526,1032,540,x=>grade(x,eastSteps))
  patch(976,502,1032,524,(x,z)=>mix(mix(0,-38,(x-996)/36),grade(x,eastSteps),(z-502)/24))
  patch(976,542,1032,574,(x,z)=>mix(grade(x,eastSteps),mix(-26,-44,(x-994)/16),(z-540)/34))
  patch(1032,526,1042,540,-42)
  // 007·17-44-56: 원통 북쪽을 도는 길과 동쪽으로 낮아지는 콘크리트 옹벽.
  patch(720,526,800,536,(x,z)=>mix(-16, mix(-11,-19,(x-724)/32), (z-526)/10))
  patch(720,538,800,554,-28.25)
  patch(732,546,780,576,(x,z)=>mix(-26,-28.25,(Math.hypot(x-756,z-567.7)-19)/2))
  patch(802,538,846,554,(x,z)=>mix(-28.25,mix(-16,-28.25,(z-536)/18),(x-800)/48))
  // 본관 후문 바닥은 -26, 뒤 계단 아래 길은 -28.25. 문 앞 2칸은 평탄하게 둔다.
  patch(688,546,732,560,(x,z)=>mix(-28.25,-26,clamp((z-546)/10)*clamp(Math.min(x-688,732-x)/6)))
  patch(694,560,730,640,-26)
  patch(936,640,968,664,-26)
  patch(936,688,968,700,-38)
  // 잔디와 서쪽 보행로, 벽돌 마당, 국기 마당. x=726~738 사이에 남았던 좁은 골을 없앤다.
  patch(780,338,814,500,x=>mix(2,0,(x-782)/32))
  patch(742,342,758,368,10)
  patch(692,376,780,410,10)
  patch(692,412,726,438,(_,z)=>mix(10,-3,(z-410)/28))
  patch(728,412,780,436,(_,z)=>mix(10,2,(z-410)/24))
  patch(692,438,726,488,-3)
  patch(728,438,738,488,x=>mix(-3,2,(x-726)/12))
  patch(738,438,780,504,2)
  patch(720,490,736,508,(x,z)=>mix(mix(-3,2,(x-726)/12),0,(z-488)/22))
  patch(742,368,780,374,(x,z)=>mix(mix(10,2,(x-758)/24),10,(z-368)/8))
  patch(748,376,778,398,10)
  patch(526,540,550,550,-18)
  patch(526,574,560,592,-28.25)
  for(const f of stairs) {
    patch(f.x,f.z,f.x+(f.east?f.length:f.width),f.z+(f.east?f.width:f.length),
      (x,z)=>flightHeight(f,f.east?x-f.x:z-f.z,f.east?z-f.z:x-f.x))
  }
  patch(rear.left,rear.top,rear.right,rear.bottom,rearHeight)
}

export type Wall = { x:number; z:number; east:boolean; length:number }
// 폭 한 칸짜리 옹벽. 운동장 서남쪽(지상 007·17-44-56), 연구센터 단차(EL 표기),
// 본관 동쪽 단차와 계단 옆선. 기존 학습관·식당의 건물 쪽 옹벽은 중복 생성하지 않는다.
export const walls: Wall[] = [
  { x:720,z:510,east:true,length:138 },
  { x:904,z:510,east:true,length:62 },
  { x:718,z:494,east:false,length:42 },
  { x:720,z:536,east:true,length:80 },
  { x:382,z:824,east:false,length:104 },
  { x:314,z:884,east:false,length:104 },
  { x:786,z:664,east:true,length:148 },
  { x:780,z:376,east:false,length:34 },
  { x:740,z:304,east:false,length:34 },
]
export function wallAt(x:number,z:number) {
  for (const w of walls) {
    const dx=x-w.x,dz=z-w.z
    if(dx>=0 && dz>=0 && dx<(w.east?w.length:2) && dz<(w.east?2:w.length)) return w
  }
}

// 옹벽 끝 2복셀은 기존 삼각형에 맞춰 넓히고, 안쪽은 폭 0.16복셀로 좁힌다.
export function wallFraction(u:number,v:number,length:number) {
  const a=.92*clamp(Math.min(u,length-u)/2)
  return clamp((v-a)/(2-2*a))
}
