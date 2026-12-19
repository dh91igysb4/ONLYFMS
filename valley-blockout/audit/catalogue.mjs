// Node 22.18+ reads these TS modules directly, as in ../areas.mjs. No saved
// game, account, random daily quest draw, or hand-copied list of fish IDs.
import {AREAS, SPECIES, RARITY_NAMES, RODS, TACKLES, BAGS, FRIDGES, SHOES, BUFFS, UNLOCKS, CHALLENGES} from '../../src/games/fishing/data.ts'
import {SPRITES} from '../../src/games/fishing/sprites.ts'
import {TOOLS} from '../../src/games/fishing/tools.ts'
import {TOOL_ART} from '../../src/games/fishing/toolArt.ts'
import {BAIT_KINDS, newEcon} from '../../src/games/fishing/research.ts'
import {MAT_AREAS, POTION_IDS, POTIONS, ADV_POTIONS, PROJECTS, FACILITIES, SPECIAL_IDS, EXPANSIONS} from '../../src/games/fishing/gallery.ts'
import {CROPS, GOODS, ANIMALS, ANIMAL_LABELS, RECIPES, FACILITIES as FARM_FACILITIES} from '../../src/games/fishing/farm/data.ts'
import {FARM_SITE_IDS} from '../../src/games/fishing/maps/farm.ts'
import {OBJ_HP, GEMS} from '../../src/games/fishing/mine/data.ts'
import {newMine} from '../../src/games/fishing/mine/state.ts'
import {MAT_KEYS, MAT_LABEL, TOOL_MAX} from '../../src/games/fishing/isleEcon.ts'
import {DECOS} from '../../src/games/fishing/deco.ts'
import {FURNITURE} from '../../src/games/fishing/home.ts'
import {HOUSE_SPRITES} from '../../src/games/fishing/isle.ts'
import {HOUSE_NAMES} from '../../src/games/fishing/valley.ts'
import {ACHIEVEMENTS, CAT_NAMES} from '../../src/games/fishing/achievements.ts'
import {CANDIDATES, taskText, rewardText} from '../../src/games/fishing/daily.ts'
import {PATRON_TITLES} from '../../src/games/fishing/patron.ts'
import {EMOTES} from '../../src/games/fishing/show.ts'
import {area} from '../areas.mjs'
import {makeEquipment} from './equipment.mjs'
import {catchIds} from '../catch-model.mjs'

// A row is a content key within one group, not a count of unique models.
// Do not multiply it by animation poses, fish variants, recipes for the same
// potion, title tiers, or crop stages. PROJECTS itself exports the part IDs.
const oreNames = {rock:'돌', hard:'단단한 돌', iron:'철광석', crystal:'수정', goldOre:'금광석', gem:'보석', weed:'잡초'}
const potionNames = {luck:'행운 포션', gold:'금전 포션', calm:'안정 포션'}
const difficulty = {easy:'쉬움', normal:'보통', hard:'어려움'}
const poseName = {hold:'들기', raise:'들어 올리기', strike:'내리치기'}
const areaNames = Object.fromEntries(AREAS.map(a => [a.id, a.name]))

// Only claim an ID match if it resolves to actual geometry. The default
// rod is the same bamboo model also listed under wardrobe skins.
function hasToolModel(id){
  const model = makeEquipment(id)
  if(!model) return false
  const key = id==='rod'?'rodSkin:bamboo':id
  const found = model.userData.id===key && model.children.some(m => m.geometry?.attributes.position.count>0)
  model.traverse(m => {
    m.geometry?.dispose()
    m.material?.dispose()
  })
  return found
}

export function catalogue(){
  const rows = [], seen = new Set()
  function add(group, ref, key, name, status, note, target=''){
    const id = String(key), uid = group + '/' + id
    if(key == null || !id || !name || !note || seen.has(uid)) throw Error('목록 ID·이름 확인 ' + uid)
    seen.add(uid)
    rows.push({group, id, name, source:ref, status, target, note})
  }
  function ui(group, ref, id, name, note){
    add(group, ref, id, name, 'ui', note)
  }

  for(const {id, name, area, rarity} of SPECIES){
    const art = SPRITES['fish-'+id] ? '원작 그림 있음' : '원작 그림 확인 필요'
    const display = SPECIAL_IDS.includes(id) ? ' · 전시관에서도 도감 모델 사용' : ''
    const hasModel=catchIds.includes(id)
    add('어종', 'data.ts#SPECIES', id, name, hasModel?'exact':'missing',
      `${areaNames[area]} · ${RARITY_NAMES[rarity]}${display} · ${art}. ${hasModel?'어획, 자랑, 발견 도감에 같은 3D 모델 사용.':'3D 모델 없음.'}`,
      hasModel?'catch-model.mjs#catchModel':'')
  }
  for(const {id, name} of TOOLS){
    const model = hasToolModel(id)
    const note = id==='rod' ? '옷장의 낚싯대 외형에 따라 모델을 바꾸고 휘어진 끝에 줄을 연결.' :
      `원작 동작(${Object.keys(TOOL_ART[id]).map(p=>poseName[p]).join(' · ')})과 실제 게임 연결 전. 강화 한도 ${TOOL_MAX}단계.`
    add('손 도구', 'tools.ts#TOOLS', id, name, model?'exact':'missing', model?note:'도구 모델 없음.', model?'audit/equipment.mjs#makeEquipment':'')
  }
  for(const {tier, name} of RODS) ui('낚싯대 단계', 'data.ts#RODS', tier, name, '구매와 낚시 성능 단계. 외형은 옷장의 낚싯대 스킨이 결정.')
  for(const {tier, name, speed} of SHOES) ui('신발 단계', 'data.ts#SHOES', tier, name, `구매와 이동 속도 단계. 원작 속도 배율 ${speed}배.`)
  for(const {tier, size} of BAGS) ui('가방 단계', 'data.ts#BAGS', tier, `가방 ${size}칸`, '소지 한도와 구매 화면.')
  for(const {tier, size} of FRIDGES) ui('냉장고 단계', 'data.ts#FRIDGES', tier, `냉장고 ${size}칸`, '보관 한도. 배치된 냉장고와 별도.')
  for(const {id, name, desc} of TACKLES) ui('낚시 채비', 'data.ts#TACKLES', id, name, desc)
  for(const {id, name, desc} of BUFFS) ui('신화 강화', 'data.ts#BUFFS', id, name, desc)
  for(const [id, {name}] of Object.entries(UNLOCKS)) ui('지역 해금', 'data.ts#UNLOCKS', id, name, areaNames[id]+' 해금 조건과 구매 화면.')
  for(const id of BAIT_KINDS) ui('미끼', 'research.ts#BAIT_KINDS', id,
    rewardText({baits:{[id]:1}}).replace(/ 1$/, ''), '제작 수량과 다음 투척에 쓸 미끼 선택.')
  const econ = newEcon()
  if('meal' in econ) ui('낚시 연구', 'research.ts#newEcon', 'meal', '어분', '미끼 제작 재료.')
  if('license' in econ) ui('낚시 연구', 'research.ts#newEcon', 'license', '연구 해금', '전설·신화 어종 연구 조건.')
  for(const id of MAT_AREAS) ui('지역 재료', 'gallery.ts#MAT_AREAS', id, areaNames[id]+' 재료', '물고기 추출과 재료 보관 수량.')
  for(const id of POTION_IDS){
    if(!POTIONS[id] || !ADV_POTIONS[id]) throw Error('포션 제작법 확인 '+id)
    ui('포션', 'gallery.ts#POTION_IDS', id, potionNames[id], '일반·고급 제작법에서 공유하는 효과 ID. 보관 수량과 남은 시간 표시.')
  }
  for(const {id, name} of PROJECTS){
    const facility = FACILITIES.some(f => f.id===id)
    add(facility?'섬 프로젝트':'전시관 테마 부품', 'gallery.ts#PROJECTS', id, name, 'exact',
      facility?'현재 섬 주인의 구매 내역과 섬 모양별 해상 위치를 적용.':'적용한 테마에서 구매한 배경·바닥·조명 부품에 따라 표시.',
      facility?'live-homes.mjs#liveCoast':id.endsWith('-light')?'live-town.mjs#galleryLights':'region-interiors.mjs#room')
  }
  EXPANSIONS.forEach((_,i) => add('전시관 확장', 'gallery.ts#EXPANSIONS', i+1, `전시관 ${i+1}단계`, 'exact',
    '원작의 확장 순서대로 바닥 공사 테이프를 제거하고 기존 통행을 유지.', 'region-interiors.mjs#galleryProgress'))

  const farm = area('farm', true).items
  for(const {id, label} of FARM_FACILITIES){
    const facility = FARM_SITE_IDS.includes(id)
    const preview = farm.some(a => facility ? a.name===label : a.kind==='bed')
    add('농장 시설', 'farm/data.ts#FACILITIES', id, label, preview?'exact':'missing',
      facility?'보유한 시설과 가축 또는 설비 상태를 반영.':'개방한 이랑과 예정지를 구분.', preview?'live-homes.mjs#applyHomes':'')
  }
  for(const [id, {label}] of Object.entries(CROPS)){
    add('작물', 'farm/data.ts#CROPS', id, label, 'exact', '이랑의 칸별로 씨앗, 새싹, 자람, 수확기를 구분.', 'farm-plants.mjs#sowRow')
    ui('씨앗', 'farm/data.ts#CROPS', id, label+' 씨앗', '작물과 ID를 공유하는 씨앗 재고.')
  }
  for(const id of Object.keys(ANIMALS)) add('가축', 'farm/data.ts#ANIMALS', id, ANIMAL_LABELS[id],
    'exact', '실제 보유 수, 먹이와 생산 상태에 따른 행동과 생산물 표시.', 'farm-stock.mjs#dressFarm')
  for(const [id, {label}] of Object.entries(GOODS)) add('축산물','farm/data.ts#GOODS',id,label,'exact','수령 가능한 생산물과 설비 재료.', 'farm-plants.mjs#produce')
  for(const [id, {label, feed}] of Object.entries(RECIPES)) add(feed?'사료':'가공품','farm/data.ts#RECIPES',id,label,
    'exact','설비에서 완료 후 수령할 때까지 품목별 모형 표시.', 'farm-stations.mjs#serving')

  for(const id of Object.keys(OBJ_HP)){
    add('폐광 채굴 대상', 'mine/data.ts#OBJ_HP', id, oreNames[id], 'exact',
      '종류와 내구도에 맞는 모형. 채굴 후 지도에서 제거.', 'mine-fixtures.mjs#mineFixture')
  }
  for(const [id, {name}] of Object.entries(GEMS)) add('보석', 'mine/data.ts#GEMS', id, name, 'exact',
    '채광·발파에서 실제로 획득한 보석만 표시.', 'gather-effects.mjs#specimen')
  if('bombs' in newMine(0)) add('폐광 소모품', 'mine/state.ts#newMine', 'bombs', '폭탄', 'exact',
    '배치, 점화, 폭발 반경과 파편.', 'live-land.mjs')
  for(const id of MAT_KEYS) add('건축 재료', 'isleEcon.ts#MAT_KEYS', id, MAT_LABEL[id], 'exact',
    '벌목·채광·발파로 얻은 재료의 품목별 모형. 수량과 비용은 기존 화면에 표시.', 'gather-effects.mjs#specimen')
  HOUSE_SPRITES.forEach((id,i) => add('섬 주택 외관','isle.ts#HOUSE_SPRITES',id,HOUSE_NAMES[i],
    'exact','보유 단계와 옮긴 집 위치에 맞춰 문 앞 칸에 정렬.', 'live-homes.mjs#liveHouse'))
  for(const {id,name} of DECOS) add('섬 꾸미기','deco.ts#DECOS',id,name,'exact',
    '저장된 위치, 차지하는 칸과 회전 반영. 바닥부터 울타리 연결까지 표시.', 'isle-garden.mjs')
  for(const {id,name} of FURNITURE) add('가구','home.ts#FURNITURE',id,name,'exact',
    '저장한 배치와 회전, 편집 중 미리보기에 같은 모형 사용.', 'region-life.mjs#lotModel')

  for(const {id, title, desc} of CHALLENGES) ui('지역 도전', 'data.ts#CHALLENGES', id, title, desc)
  for(const {id, tier} of CANDIDATES){
    const name = id==='d-species'?'오늘의 어종 잡기':id==='d-deep'?'지정 낚시터에서 N마리':
      taskText({id, target:'N'}).trim().replace(/^에서/, '지정 지역에서')
    ui('일일 과제', 'daily.ts#CANDIDATES', id, name, `${difficulty[tier]} 후보. 수량과 대상은 원작이 결정.`)
  }
  for(const {id, name, cat, title, tiers} of ACHIEVEMENTS) ui('업적', 'achievements.ts#ACHIEVEMENTS', id, name,
    `${CAT_NAMES[cat]} · ${tiers.length}단계 · 칭호 ${title}`)
  for(const {id, title} of PATRON_TITLES) ui('후원 칭호', 'patron.ts#PATRON_TITLES', id, title, '후원금에 따른 칭호.')
  for(const {id, char} of EMOTES) ui('감정 표현', 'show.ts#EMOTES', id, char, '캐릭터 위에 표시하는 감정 표현.')
  return rows
}
