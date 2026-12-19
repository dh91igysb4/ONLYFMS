// Keep the server's slot-prefixed IDs. A hair colour, trousers and rod skin
// can all have the same bare id. No inventory or ownership is synthesized.
import { WEAR, SLOT_NAMES, wearKey } from '../../src/games/fishing/wardrobe.ts'
import { POSE_FRAMES } from '../../src/games/fishing/outfit.ts'

const modelBySlot = {
  hat: 'audit/wardrobe-models.mjs#makeWearable',
  top: 'live-tops.mjs#topStyle',
  bottom: 'live-bottoms.mjs#bottomStyle',
  hair: 'live-hair.mjs#drawHair',
  hairColor: 'live-hair.mjs#hairFace',
  rodSkin: 'audit/equipment.mjs#makeEquipment',
}
const direction = { down:'정면', up:'후면', side:'측면', dr:'앞 대각선', ur:'뒤 대각선' }
const action = { idle:'대기', walk:'걷기', cast:'던지기', reel:'감기' }

export function wardrobe() {
  const rows = WEAR.map(({ slot, id: raw, name, price, unlock }) => {
    const id = wearKey(slot, raw)
    const income = unlock ? '업적 보상' : price ? '상점 구매' : '기본 지급'
    const target = id === 'hat:none' ? 'audit/scene-avatar.mjs#sceneAvatar' : modelBySlot[slot]
    const note = '원작 옷장 ID를 본편 캐릭터와 3D 미리보기에 적용'
    return { group:'옷장 · '+SLOT_NAMES[slot], id, name, source:'wardrobe.ts#WEAR',
      status:'exact', target, note:income+' · '+note }
  })
  for (const [id, { dir }] of Object.entries(POSE_FRAMES)) {
    const [, mode] = id.split('-')
    const variant = mode === 'walk' ? ' '+(Number(id.at(-1))+1) : id === 'player-idle' ? ' (기본)' : ''
    const fishing = mode === 'reel' || mode === 'cast'
    rows.push({ group:'캐릭터 동작', id, name:direction[dir]+' '+action[mode]+variant,
      source:'outfit.ts#POSE_FRAMES', status:'partial',
      target:fishing?'fishing-motion.mjs#fishingMotion':'shore-walker.mjs#makeAngler',
      note:fishing?'낚시 단계와 게이지, 감기 입력에 맞춰 팔과 낚싯대를 움직임':'본편 이동과 도구에 맞춰 자세를 표시' })
  }
  // Original actors are players. Peers, the donor statue and the framed
  // records all use their outfits. There is no separate shopkeeper NPC ID.
  const group = '캐릭터 표시'
  rows.push(
    { group, id:'peer', name:'같은 지역 친구', source:'scene.ts#drawPeer', status:'partial', target:'live-render.mjs',
      note:'같은 지역 친구의 위치, 얼굴, 옷차림, 도구, 낚시 대기와 자랑 어종을 반영. 다른 사람의 세부 투척 시각과 찌 위치는 미전송' },
    { group, id:'statue-figure', name:'후원자 동상 인물', source:'scene.ts#drawStatueAt', status:'partial', target:'scenery.mjs#monument',
      note:'고정된 낚시꾼 동상만 존재, 후원 1위의 프로필과 연결 전' },
    { group, id:'fame-face', name:'명예의 전당 액자 속 얼굴', source:'scene.ts#faceOf', status:'missing', target:'',
      note:'기록 보유자의 얼굴을 액자에 표시하는 연결 필요' },
    { group, id:'profile', name:'프로필 전신과 얼굴', source:'Avatar.tsx#Avatar', status:'ui', target:'Avatar.tsx#Avatar',
      note:'기존 옷차림으로 합성하는 프로필과 칭호 유지' },
  )
  return rows
}
