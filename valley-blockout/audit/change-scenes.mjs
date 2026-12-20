// 원작 데이터를 읽어 만든 비교용 장면. 게임 세션, 저장, 서버를 사용하지 않는다.
import {AREAS, CHALLENGES, ISLE_LAYOUTS, UNLOCKS, SPECIES} from '../../src/games/fishing/data.ts'
import {MAPS} from '../../src/games/fishing/maps/index.ts'
import {isWalkable, ALL_AREAS_OPEN} from '../../src/games/fishing/map.ts'
import {isleMap, canMoveTo, canDecorate} from '../../src/games/fishing/isle.ts'
import {homeMap,canPlace} from '../../src/games/fishing/home.ts'
import {facilityScene} from '../../src/games/fishing/facility.ts'
import {newFarm} from '../../src/games/fishing/farm/state.ts'
import {FACILITIES, CROPS} from '../../src/games/fishing/farm/data.ts'
import {farmScene} from '../../src/games/fishing/farmArt.ts'
import {forestMap, treeOfDay} from '../../src/games/fishing/chop.ts'
import {newMine} from '../../src/games/fishing/mine/state.ts'
import {genFloor} from '../../src/games/fishing/mine/gen.ts'
import {bomb} from '../../src/games/fishing/mine/actions.ts'
import {mineMapOf} from '../../src/games/fishing/mine/floors.ts'
import {newMats} from '../../src/games/fishing/isleEcon.ts'
import {SPECIAL_IDS} from '../../src/games/fishing/gallery.ts'
import {fameFrames} from '../../src/games/fishing/fame.ts'
import {DEFAULT_OUTFIT} from '../../src/games/fishing/wardrobe.ts'
import {galleryScene} from '../../src/games/fishing/scene.ts'
import {tideAt} from '../../src/games/fishing/clock.ts'

const name=id=>AREAS.find(a=>a.id===id).name
const cases=[]
const shot=(label,map,state={})=>({label,map,opened:ALL_AREAS_OPEN,...state})
function pair(group,title,note,preview,box,before,after){
  cases.push({group,title,note,preview,box,before,after})
}
export function walkable({map,opened,dyn}){
  let n=0
  for(let y=0;y<map.h;y++)for(let x=0;x<map.w;x++)if(isWalkable(map,x,y,opened,dyn))n++
  return n
}
const growth='개인 공간', unlock='지역 해금', nature='탐험과 시간', shared='마을과 회관'
const now=100000000
const farm=newFarm()
const grown={...farm,built:FACILITIES.map(f=>f.id),
  plots:Array.from({length:36},(_,i)=>{
    const crop=['radish','wheat','pumpkin','carrot','tomato','berry'][Math.floor(i/6)]
    return {crop,readyAt:now+CROPS[crop].minutes*60000*[0,.18,.5,0,.85,0][i%6]}
  }),
  animals:['chicken','chicken','cow','pig'].map((kind,id)=>({id:id+1,kind,fedAt:null,cycles:0,ready:0}))}
pair(growth,'농장 · 밭과 시설','밭은 수확한 날이 7일, 21일 쌓이면 비용을 내고 24칸, 36칸으로 확장한다. 설비 5곳과 우리 3곳은 표지판에서 건물로 바뀐다. 작물 성장, 가축 수, 가공 상태도 반영한다. 예정지까지 처음부터 통행이 막혀 있다.',
  '밭과 시설, 작물, 동물이 예시 배치로 고정돼 있다.',[2,2,36,21],
  shot('첫 방문 · 12칸',MAPS.farm,{farm:farmScene(farm,now)}),
  shot('확장 후 · 36칸과 시설 8곳',MAPS.farm,{farm:farmScene(grown,now)}))
for(const {id,name:layout} of ISLE_LAYOUTS){
  const counts=Array.from({length:9},(_,i)=>walkable(shot('',isleMap(id,i,0))))
  pair(growth,layout+' · 개간','개간 순서대로 나무와 바위가 풀밭으로 바뀐다. 집과 장식을 고정했을 때 0~8구역의 통행 가능 칸은 '+counts.join(' → ')+'칸이다. 개간 후 길을 막는 장식은 보관함으로 돌아간다.',
    '두 섬 모두 3구역 개간과 집 4단계로 고정돼 있다. 원작에서 4단계 집은 8구역 개간이 필요하다.',[0,0,48,36],
    shot('개간 전 · 텐트',isleMap(id,0,0,[],true)),shot('8구역 개간 · 텐트 유지',isleMap(id,8,0,[],true)))
}
const pos={house:{tx:14,ty:14},bench:{tx:20,ty:16}}
const shape={layout:'crescent',cleared:8,house:4,deco:[],farmDock:true}
if(!canMoveTo(shape,pos))throw Error('집 이동 불가')
Object.assign(shape,{housePos:pos.house,benchPos:pos.bench})
for(const [id,tx,ty] of [['fountain',20,19],['bench',14,20],['lamp',15,17],['flowers',18,18],['stonePath',16,18],['flowers',18,19],['stonePath',16,19]]){
  if(!canDecorate(shape,tx,ty,id))throw Error('배치 불가 '+id)
  shape.deco.push({id,tx,ty})
}
pair(growth,'내 섬 · 건축과 꾸미기','텐트에서 오두막을 지으면 실내 출입이 열린다. 집을 옮기면 문과 귀가 위치도 이동한다. 장식 14종 중 잔디밭·꽃밭·흙길·돌길은 밟을 수 있다. 주인만 꾸밀 수 있고 친구 섬에는 농장 배가 없다.',
  '완성된 집과 작업대가 고정돼 있고 소유자별 배치와 편집은 연결되지 않았다.',[9,9,20,16],
  shot('8구역 · 건축 전',isleMap('crescent',8,0,[],true)),shot('큰 집 · 이사와 장식 배치',isleMap('crescent',8,4,shape.deco,true,pos),{island:{deco:shape.deco,cleared:8}}))
const placed=[]
for(const [id,tx,ty] of [['bed',1,2],['table',5,4],['chair',5,5],['plant',8,2],['lamp',3,2],['wardrobe',12,2],['shelf',11,2],['stove',10,2]]){
  if(!canPlace(4,placed,tx,ty,id))throw Error('가구 배치 불가 '+id)
  placed.push({id,tx,ty})
}
pair(growth,'집 안 · 증축과 가구','바닥이 6×4, 8×5, 10×6, 12×7로 넓어진다. 가구 10종은 공간을 차지한다. 침대와 탁자는 회전할 수 있고 입구와 남은 바닥의 연결을 유지해야 한다.',
  '집 크기 4종은 있으나 내부 가구는 같은 예시 4개다.',null,
  shot('오두막 · 빈 방',homeMap('crescent',1)),shot('큰 집 · 가구 배치',homeMap('crescent',4,placed)))
const coast=isleMap('crescent',8,4,[],true)
pair(growth,'내 섬 · 해상 시설','전시관에서 기존 13종 전시를 마친 뒤 개인 목표로 사는 등대·온천 정원·해저 관측실이다. 섬마다 지정된 바다에 생기고 방문자에게도 보인다. 길이나 수입은 늘지 않는다.',
  '마을 금고 등대와 별개로 소유한 시설 목록을 반영해야 한다.',[0,0,48,36],
  shot('시설 없음',coast),shot('시설 3종 보유',coast,{facilities:facilityScene('crescent',['lighthouse','spring','observatory'])}))
const looks={'broken-bridge':'무너진 다리',rubble:'돌무더기',vines:'덩굴',driftwood:'통나무 더미',snowdrift:'눈더미'}
for(const map of Object.values(MAPS))for(const {area,tiles,look} of map.gates){
  const {name:item,price}=UNLOCKS[area]
  const opened=new Set(ALL_AREAS_OPEN)
  opened.delete(area)
  const x=Math.min(map.w-10,Math.max(0,tiles.tx-4)),y=Math.min(map.h-7,Math.max(0,tiles.ty-3))
  pair(unlock,name(map.id)+' → '+name(area),item+' 구입에 '+price.toLocaleString('ko-KR')+' JWD가 든다. 출발지의 '+looks[look]+' 구간 '+(tiles.w*tiles.h)+'칸을 통과할 수 있게 된다.'+(area==='tideflat'?' 숲 남쪽에서 들어가는 길도 같은 해금 상태를 따른다.':''),
    '산책 시안에서는 처음부터 통과할 수 있다.',[x,y,10,7],
    shot('해금 전 · '+looks[look],map,{opened}),shot('해금 후 · 통행 가능',map))
}
pair(unlock,'배로 여는 두 항로','마을에서 공용 섬은 배 50,000 JWD, 공용 섬에서 난파선 앞바다는 원양 어선 330,000 JWD와 낚싯대 5단계 이상이 필요하다. 배는 구입 전에도 보인다. 마을의 내 섬·친구 섬은 별도 선택지다.',
  '두 항로가 바로 연결되고 마을에서는 공용 섬과 내 섬 승선 위치를 분리했다. 친구 방문은 미연동이다.',[36,25,12,8],
  shot('마을 선착장 · 배 구입 전',MAPS.village,{opened:new Set([...ALL_AREAS_OPEN].filter(id=>id!=='island'&&id!=='wreck'))}),shot('구입 후 · 승선 권한만 변경',MAPS.village))
pair(unlock,'동굴 · 폐광 입구','동굴 개방과 내 섬 보유 후 나무 20개로 갱도를 보수한다. 입구 모습과 진입 메뉴가 바뀌고 문 앞에서 폐광으로 이동한다. 문 자체를 밟지는 않는다.',
  '보수 상태와 무관하게 폐광 1층으로 이어진다.',[15,0,10,6],
  shot('무너진 입구',MAPS.cave),shot('보수 완료',MAPS.cave,{mineOpen:true}))
const pads=Object.values(MAPS).filter(m=>m.teleporter)
pair(unlock,'순간이동기 '+pads.length+'곳','낚시 지역 '+CHALLENGES.length+'곳은 지역을 열고 해당 과제를 마치면 켜진다. 회관 1층은 별도 과제가 없다. 출발지와 목적지가 모두 켜져야 요금을 내고 이동할 수 있다. 이동기 자리는 계속 막혀 있다.',
  '산책용 지역 선택 창이 열리며 과제와 요금은 적용되지 않는다.',[31,17,10,7],
  shot('마을 · 과제 완료 전',MAPS.village),shot('부두의 명수 완료',MAPS.village,{teleporterOn:true}))

const day='2026-12-19'
const tree=treeOfDay(day)
pair(nature,'숲 · 오늘의 나무','한국 날짜를 기준으로 후보 31그루 중 한 그루가 정해진다. 내 섬이 있으면 반짝이는 나무를 벨 수 있다. 그날 벤 사람에게만 그루터기로 보이고 해당 칸은 계속 막혀 있다.',
  '벌목 후보 위치는 있지만 날짜와 개인 벌목 기록을 반영하지 않는다.',[tree.tx-4,tree.ty-4,9,7],
  shot('벌목 전',forestMap(day),{readyNodes:forestMap(day).nodes}),shot('벌목 후',forestMap(day,[tree.id])))
const minute=(gameMinute,weather='sun')=>({gameMinute,gameDay:1,season:'spring',weather})
const water=(gameMinute)=>({cond:minute(gameMinute),dyn:{tide:tideAt(gameMinute),holes:new Set()}})
pair(nature,'갯벌 · 썰물과 밀물','게임 시각 02~06시와 14~18시에는 진흙을 걸어 갯골 낚시를 할 수 있다. 밀물 30분 전에는 경고가 뜬다. 물이 찰 때 진흙 위에 있으면 하던 낚시를 마친 뒤 안전한 땅으로 옮겨진다.',
  '산책은 썰물 기준이다. 편집기에서 수동 전환할 수 있지만 게임 시각과 자동 대피는 미연동이다.',[1,4,46,30],
  shot('05시 50분 · 썰물',MAPS.tideflat,water(350)),shot('06시 · 밀물',MAPS.tideflat,water(360)))
pair(nature,'산정 호수 · 얼음낚시','1.2초간 뚫은 자리는 걸을 수 없고 낚시가 가능하다. 구멍은 3개까지 유지된다. 네 번째를 뚫으면 가장 오래된 곳이 다시 얼고 지역을 떠나면 모두 초기화된다.',
  '얼음 지형은 있지만 방문 중 뚫은 구멍을 반영하지 않는다.',[16,6,16,10],
  shot('뚫기 전',MAPS.summit),shot('구멍 3개',MAPS.summit,{dyn:{tide:'low',holes:new Set(['21,10','24,12','26,9'])}}))
pair(nature,'늪지 · 안개와 날씨','늪지는 밤과 비에 안개가 짙어진다. 야외 전반에는 밤 색조와 강수가 적용된다. 겨울 강수와 산정 호수의 강수는 눈으로 보인다. 시간·계절·날씨는 어종에도 영향을 준다.',
  '3D의 환경 연출은 원작의 시계와 날씨에 연결돼 있지 않다.',[3,0,24,15],
  shot('맑은 낮',MAPS.swamp,{player:MAPS.swamp.spawn}),shot('비 오는 밤',MAPS.swamp,{cond:minute(1320,'rain'),player:MAPS.swamp.spawn}))

// 원작의 층 생성과 폭탄 처리를 그대로 호출해 출구가 발견되는 한 사례를 고른다.
function mineExample(){
  let seed=5
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<100;i++){
    const here=genFloor(1,rng), at=here.up
    const result=bomb({...newMine(now),here,bombs:1},{mats:newMats()},{at,tx:at.tx,ty:at.ty},now,rng)
    if(result.result?.exit?.kind==='ladder'&&result.result.broke>1)return {here,result}
  }
  throw Error('출구 사례 없음')
}
const {here,result}=mineExample()
const pre=mineMapOf(here),post=mineMapOf(result.mine.here)
pair(nature,'폐광 · 채굴과 폭파','층마다 지형과 광물이 새로 정해진다. 채굴이나 폭파로 통로가 열리고 사다리 또는 구멍이 드러난다. 이 예시는 '+result.result.broke+'개를 파괴했고 출구 칸은 계속 막힌다. 5층마다 승강기가 있고 10·25·40층에는 낚시 수역이 있다.',
  '40개 예시 층에서 통로를 미리 뚫어 뒀다. 원작의 층 생성·잔여 광물·승강기 기록을 반영해야 한다.',[Math.max(0,here.up.tx-5),Math.max(0,here.up.ty-4),12,8],
  shot('1층 · 폭파 전',pre,{readyNodes:pre.nodes}),shot('폭파 후 · 아래 사다리 발견',post,{readyNodes:post.nodes}))
const avatar=JSON.stringify(DEFAULT_OUTFIT)
pair(shared,'바닷가 마을 · 금고 등대','공동 누계가 60만, 180만, 380만, 700만, 1,200만 JWD에 닿을 때마다 모습이 바뀐다. 기여 1위의 동상과 이름도 갱신된다. 공사 예정지와 완공 후의 통행 범위는 같다.',
  '완성된 등대와 고정 인물이 배치돼 있다. 개인 섬의 등대와 진행 조건이 다르다.',[2,15,13,12],
  shot('0단계 · 공사 예정지',MAPS.village,{vault:{stage:0,top:null}}),shot('5단계 · 점등과 기여자 동상',MAPS.village,{vault:{stage:5,top:{handle:'예시',avatar}}}))
const records=['biggest','total_earned','dex','challenges'].map(key=>({gameId:'fishing',key,rows:[{detail:SPECIES[0].name,avatar}]}))
pair(shared,'회관 1층 · 명예의 전당','최대어 박제, 낚시 기록 3종, 사이트 게임 기록 액자가 순위에 맞춰 갱신된다. 2층 전시관은 기능이 켜져 있으면 계단과 승강기로 이어진다. 준비 중인 방과 3·4층은 현재 해금 대상에 포함되지 않는다.',
  '액자는 장식으로 고정돼 있고 실제 게시판과 미연동이다.',[13,0,13,6],
  shot('기록 수신 전',MAPS.hall,{fame:fameFrames(null,'fishing')}),shot('낚시 기록 예시',MAPS.hall,{fame:fameFrames({records,site:[]},'fishing')}))
pair(shared,'회관 2층 · 전시와 확장','전설 13종과 신화 3종은 각각 재포획 2마리 기증과 전시료 납부 후 받침대에 나타난다. 첫 신화 전시 후 5단계에 걸쳐 공사 테이프가 걷힌다. 기존 13종을 모두 전시하면 테마 6종의 배경·바닥·조명을 살 수 있다.',
  '받침대 위치는 있지만 개인 전시 기록과 확장 단계, 테마는 반영되지 않는다.',[0,0,35,18],
  shot('빈 받침대 · 확장 전',MAPS.hall2,{gallery:galleryScene({exhibits:[],expansions:0,projects:[],theme:null})}),
  shot('전시 16종 · 5단계 · 심해 테마',MAPS.hall2,{gallery:galleryScene({exhibits:SPECIAL_IDS,expansions:5,projects:['abyss-bg','abyss-floor','abyss-light'],theme:'abyss'})}))
export {cases}
