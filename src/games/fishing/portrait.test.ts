import { describe, expect, test, vi } from 'vitest'
import { decodeFace, encodeFace, preset } from '../../../valley-blockout/portrait-settings.mjs'
import { logic, type Action, type State } from './logic.ts'
import { ENERGY_UNSET_AT } from './mine/actions.ts'
import { newMine } from './mine/state.ts'
import { VEST_NEED } from './patron.ts'
import { isFaceCode, readFaceLink } from './portrait.ts'
import { decodeAvatar, decodeOutfit } from './outfit.ts'
import { wearItem } from './wardrobe.ts'

const face = {
  ...preset('F'), shape: 'B', eyes: 'D', mouth: 'C', nose: 'E',
  hairColor: 0, irisColor: 0xffffff, beard: true, freckles: true, glasses: true,
  eyeSize: -5, noseY: 5, smile: -4,
} as const
const code = encodeFace(face)
const invalid = [
  '', code.slice(1), code + 'x', '2' + code.slice(1), '1A' + code.slice(2),
  code.slice(0, 9) + 'g' + code.slice(10), code.slice(0, 21) + '8' + code.slice(22),
  code.slice(0, -1) + 'b', code + '\n', 'face=' + code,
]
const ctx = { now: Date.UTC(2026, 11, 19), rng: () => 0.5, gold: 50_000, donated: VEST_NEED }

describe('3D 얼굴 편집기와 본편의 저장 코드', () => {
  test('공개 기록은 얼굴과 입은 옷, 선택한 칭호만 전달하며 기존 옷차림 형식도 읽는다', () => {
    const state: State = {
      ...logic.init(), wardrobe: ['hat:straw'], faceCode: code,
      achv: { tiers: { 'a-mythic': 3 }, title: 'a-mythic' },
    }
    const data = logic.avatar!(state)
    expect(JSON.parse(data)).toEqual({ ...state.outfit, title: '용을 낚은 자', faceCode: code })
    expect(decodeAvatar(data)).toEqual({ outfit: state.outfit, title: '용을 낚은 자', faceCode: code })
    expect(decodeOutfit(data)).toEqual(state.outfit)
    const old = decodeAvatar(JSON.stringify({ ...state.outfit, hat: 'straw' }))
    expect(old).toEqual({ outfit: { ...state.outfit, hat: 'straw' }, title: null, faceCode: undefined })
    for (const faceCode of invalid) {
      expect(decodeAvatar(JSON.stringify({ ...old.outfit, faceCode }))).toEqual(old)
      expect(JSON.parse(logic.avatar!({ ...state, faceCode }))).not.toHaveProperty('faceCode')
    }
  })

  test('편집기의 기본형과 피부·눈·슬라이더 한계값이 섞인 얼굴을 그대로 읽는다', () => {
    for (const f of [preset(), preset('D'), face]) {
      const value = encodeFace(f)
      expect(isFaceCode(value)).toBe(true)
      expect(decodeFace(value)).toEqual(f)
      expect(readFaceLink('  ' + value + '\n')).toBe(value)
      expect(readFaceLink('file:///tmp/wardrobe.html#?face=' + value + '&wear=%7B%7D')).toBe(value)
      expect(readFaceLink('file:///tmp/face.html?face=' + value + '&gear=1#walk')).toBe(value)
      expect(readFaceLink('https://example.com/face.html?from=B&face=' + value)).toBe(value)
    }
  })

  test('없는 값, 다른 버전, 깨진 선택지·색·비트·슬라이더와 잘못된 링크를 거절한다', () => {
    for (const value of invalid) {
      expect(isFaceCode(value)).toBe(false)
      expect(readFaceLink('file:///tmp/face.html?face=' + encodeURIComponent(value))).toBeNull()
    }
    for (const url of ['', '잘못된 링크', 'https://example.com/?body=' + code, 'file:///tmp/face.html#face=' + code])
      expect(readFaceLink(url)).toBeNull()
  })

  test('기존 저장에는 필드를 추가하지 않고 유효한 코드만 마이그레이션과 본인 화면에서 유지한다', () => {
    const original = { ...logic.init(), wardrobe: ['hat:straw'] }
    expect(original).not.toHaveProperty('faceCode')
    expect(logic.migrate(original, logic.version - 1)).not.toHaveProperty('faceCode')
    const migrated = logic.migrate(original, logic.version)
    const restored = logic.migrate(JSON.parse(JSON.stringify({ ...original, faceCode: code })), logic.version)
    expect(restored).toStrictEqual({ ...migrated, faceCode: code })
    expect(logic.migrate(restored, logic.version)).toStrictEqual(restored)
    expect(logic.view(restored, ctx).faceCode).toBe(code)
    for (const faceCode of [...invalid, null, false, 1, [code], { code }])
      expect(logic.migrate({ ...original, faceCode }, logic.version)).toStrictEqual(migrated)
  })

  test('잘못된 요청은 이전 얼굴을 지우지 않는다', () => {
    const state = Object.freeze({ ...logic.init(), faceCode: code })
    for (const value of [...invalid, undefined, null, false, 1, [code], { code }]) {
      const action = { type: 'setFace', code: value } as Action
      expect(logic.apply(state, action, ctx)).toEqual({ error: 'bad_action' })
      expect(state.faceCode).toBe(code)
    }
  })

  test('얼굴 변경만으로 금액·소지품·목표·광산 체력이 바뀌거나 업적 옷이 지급되지 않는다', () => {
    const before: State = {
      ...logic.init(), faceCode: encodeFace(preset()), wardrobe: ['hat:straw'],
      bag: [{ id: 1, origin: 'normal', species: 'anchovy', sizeCm: 10, perfect: true }],
      nextFishId: 2, mine: newMine(ENERGY_UNSET_AT),
    }
    const old = structuredClone(before)
    const rng = vi.fn(ctx.rng)
    const action = { type: 'setFace', code, wardrobe: ['hat:crown'], outfit: { hat: 'crown' }, gold: 9000 } as const
    const result = logic.apply(before, action, { ...ctx, rng })
    expect(result).toStrictEqual({ state: { ...old, faceCode: code } })
    expect(before).toStrictEqual(old)
    expect(rng).not.toHaveBeenCalled()
    if ('error' in result) throw Error(result.error)
    expect(logic.apply(result.state, { type: 'wear', slot: 'hat', id: 'crown' }, ctx)).toEqual({ error: 'not_owned' })
  })

  test('이후 일반 행동에서는 원래 가격, 장착, 후원 보상 지급이 보존되고 얼굴이 유지된다', () => {
    const state = logic.init()
    const action = { type: 'buyWear', slot: 'bottom', id: 'cargo' } as const
    const control = logic.apply(state, action, ctx)
    const bought = logic.apply({ ...state, faceCode: code }, action, ctx)
    if ('error' in control || 'error' in bought) throw Error('하의 구매 실패')
    expect(bought).toStrictEqual({ ...control, state: { ...control.state, faceCode: code } })
    expect(bought.gold).toBe(-wearItem(action.slot, action.id)!.price)
    expect(bought.state.outfit.bottom).toBe('cargo')
    expect(bought.state.wardrobe).toContain('bottom:cargo')
    expect(bought.state.wardrobe).toContain('top:patron-vest')
    const worn = logic.apply(bought.state, { type: 'wear', slot: 'top', id: 'patron-vest' }, ctx)
    if ('error' in worn) throw Error(worn.error)
    expect(worn.state.outfit.top).toBe('patron-vest')
    expect(worn.state.wardrobe).toEqual(bought.state.wardrobe)
    expect(worn.state.faceCode).toBe(code)
  })
})
