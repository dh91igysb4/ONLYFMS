// 브라우저 전용 게임 화면 등록부.
// games/index.ts는 Edge Function(Deno)도 가져오므로 React 컴포넌트를 거기에 넣지 않고 여기서 따로 잇는다 (§4.7).
import { lazy, type ComponentType, type ReactNode } from 'react'
import { Game as WhoAreYaGame } from './who-are-ya/Game.tsx'
import { Game as ToothbrushGame } from './toothbrush/Game.tsx'
import { Game as YachtGame } from './yacht/Game.tsx'
import { Game as StickmanGame } from './stickman-battle/Game.tsx'
import { RacerGame } from './duel-racer/RacerGame.tsx'
import { FemTrapGame } from './fem-trap/Game.tsx'
import { RacerCarPick } from './duel-racer/RacerCarPick.tsx'
import { Game as TikiTakaToeGame } from './tiki-taka-toe/Game.tsx'
import { Game as TwoPlayerFootballGame } from './two-player-football/Game.tsx'
import { Game as BallRunGame } from './ball-run/Game.tsx'
import { Game as SneakExamGame } from './sneak-exam/Game.tsx'
import { Game as FishingGame } from './fishing/Game.tsx'
import { Avatar as FishingAvatar } from './fishing/Avatar.tsx'
import { Preview as FishingPreview } from './fishing/Preview.tsx'
import type { OnlinePeer } from '../platform/world/presence.ts'
import type { RealtimeLink } from '../platform/duel/realtime/peer.ts'
import { Game as NeonRiderGame } from './neon-rider/Game.tsx'
import { CarPreview } from './neon-rider/CarPreview.tsx'
import { Game as CareerQuizGame } from './career-quiz/Game.tsx'
import { Game as Missing11Game } from './missing-11/Game.tsx'
import { Game as AimRangeGame } from './aim-range/Game.tsx'
import { Game as TreeChopGame } from './tree-chop/Game.tsx'
import { Game as Campus3dGame } from './campus-3d/Game.tsx'
import { Game as GoalkeeperGame } from './goalkeeper/Game.tsx'
import { PublicView as Campus3dPublic } from './campus-3d/PublicView.tsx'

/** 게임 화면이 받는 props. 플랫폼(PlayRunner)이 상태를 쥐고, 화면은 그리기와 입력만 맡는다 (§4.2). */
export type GameProps = {
  publicState: unknown
  finished: boolean
  score: number | null
  reveal?: unknown
  busy: boolean
  error: string | null
  onAction(action: unknown): void
  remainingMs: number | null
}

/** 새 게임은 manifest·logic을 index.ts에, 화면을 여기에 한 줄씩 등록한다. */
const components: Record<string, ComponentType<GameProps>> = {
  'who-are-ya': WhoAreYaGame,
  toothbrush: ToothbrushGame,
  'ball-run': BallRunGame,
  'sneak-exam': SneakExamGame,
  'neon-rider': NeonRiderGame,
  'career-quiz': CareerQuizGame,
  'missing-11': Missing11Game,
  'aim-range': AimRangeGame,
  'tree-chop': TreeChopGame,
  'campus-3d': Campus3dGame,
  goalkeeper: GoalkeeperGame,
}

export function getGameComponent(id: string): ComponentType<GameProps> | undefined {
  return components[id]
}

/** 로그인 없는 공개 보기 화면 등록부(manifest `publicView`와 함께, 주소 `/view/:game`). 서버를 부르지 않는 화면만 둔다. */
const publicViews: Record<string, ComponentType> = {
  'campus-3d': Campus3dPublic,
}

export function getPublicView(id: string): ComponentType | undefined {
  return publicViews[id]
}

/** 대전 게임 화면이 받는 props (대전 설계 §9). 플랫폼(DuelMatchPage)이 서버 상태·차례·요청을 쥔다. */
export type DuelGameProps = {
  /** 서버 logic.view 결과 */
  view: unknown
  mySeat: 0 | 1 | null
  toMove: 0 | 1 | null
  finished: boolean
  busy: boolean
  error: string | null
  /** 내 차례가 아니면 플랫폼이 요청을 보내지 않는다 */
  onAction(action: unknown): void
  /** 좌석 순서의 아이디 */
  names: [string, string]
  /** 플랫폼 내용(선수·시간·결과). 화면은 맨 앞(넓은 화면에서는 조작 열 맨 위)에 그대로 그린다 */
  header?: ReactNode
  /** 플랫폼 내용(차례 안내·기권). 화면은 맨 뒤(넓은 화면에서는 조작 열 맨 아래)에 그대로 그린다 */
  footer?: ReactNode
  /** 같은 화면 대전(한 기기에서 번갈아)이면 true. mySeat이 차례마다 바뀌므로 좌석 기준으로 화면을 뒤집는 게임은 이 값을 본다 */
  local?: boolean
}

/** 대전 게임 화면 등록부. 새 대전 게임 화면을 여기에 한 줄씩 등록한다. */
const duelComponents: Record<string, ComponentType<DuelGameProps>> = {
  yacht: YachtGame,
  'tiki-taka-toe': TikiTakaToeGame,
  'stickman-battle': StickmanGame,
  'two-player-football': TwoPlayerFootballGame,
}

export function getDuelComponent(id: string): ComponentType<DuelGameProps> | undefined {
  return duelComponents[id]
}

/** 솔로 화면은 대전 홈에서 목록만 확인하고 게임을 열 때 불러온다. */
export type DuelSoloProps = { playerId: string; onExit(): void }

const duelSoloComponents: Record<string, ComponentType<DuelSoloProps>> = {
  yacht: lazy(() => import('./yacht/YachtSolo.tsx').then(({ YachtSolo }) => ({ default: YachtSolo }))),
}

export function getDuelSoloComponent(id: string): ComponentType<DuelSoloProps> | undefined {
  return duelSoloComponents[id]
}

/**
 * 실시간 대전 화면이 받는 props (레이싱 설계 §7). manifest `duel.realtime`이 있는 게임만.
 * 1단계는 혼자 연습(`practice`)만 있다. 온라인 대국(`match`)은 2단계가 더한다.
 */
/** 서버가 판정한 실시간 대국 결과. void: 무효(판돈 환불) */
export type RealtimeResult = { winner: 0 | 1 | null; void: boolean; scores: [number, number] | null }

/**
 * 실시간 대전 화면 props. practice: 혼자 연습. match: 대국 화면(DuelMatchPage)이 연결과 서버 판정을 넘긴다.
 * startAt·serverNow는 서버 시각(ms). report는 duel 함수 report를 부르고, 판정이 나면 result가 채워진다.
 */
export type RealtimeGameProps =
  | { gameId: string; mode: 'practice'; onExit(): void }
  | {
      gameId: string
      mode: 'match'
      onExit(): void
      matchId: string
      mySeat: 0 | 1
      names: [string, string]
      /** 출발 시각(서버 시각 ms) */
      startAt: number
      /** 서버 시각 지금(ms) */
      serverNow(): number
      link: RealtimeLink
      result: RealtimeResult | null
      report(r: unknown): void
      /** 게임 상태(로직 view). 레이싱은 여기서 서버가 정한 맵을 읽는다 */
      view: unknown
      /** 랭크 대국인지(친선이면 false). 레이싱은 랭크에서 차를 고정한다 */
      rated?: boolean
    }

/** 실시간 대전 화면 등록부. 화면 코드는 레이스 화면에서만 무거운 모듈(물리·3D)을 불러온다. */
const realtimeComponents: Record<string, ComponentType<RealtimeGameProps>> = {}

export function getRealtimeComponent(id: string): ComponentType<RealtimeGameProps> | undefined {
  return realtimeComponents[id]
}

/** 멀티 판(2~6명) 연결: 모두에게 보내고, 받을 때 보낸 좌석을 안다. status(좌석): 그 좌석과의 연결 */
export type MultiLink = {
  send(data: ArrayBuffer, urgent?: boolean): void
  onMessage(cb: (data: ArrayBuffer, fromSeat: number) => void): () => void
  status(seat: number): 'connecting' | 'direct' | 'relay' | 'closed'
}

/** 서버가 판정한 멀티 판 결과. void: 무효(판돈 환불). ticks: 좌석별 완주 틱(미완주 null), gold: 좌석별 받은 JWD */
export type MultiResult = { void: boolean; ticks: (number | null)[]; gold: number[] }

/** 타임어택 기록 제출 결과(best: 내 최고 틱, improved: 이번이 신기록) */
export type TimeAttackResult = { best: number; improved: boolean }

/** 코스별 1위·내 기록. ghost·mineGhost: 그 기록에 고스트가 있는지 */
export type TimeAttackBoard = { course: string; top: { handle: string; ticks: number; ghost?: boolean } | null; mine: number | null; mineGhost?: boolean }[]
/** 고스트 하나(data: 게임이 정한 문자열) */
export type TimeAttackGhost = { handle: string; ticks: number; data: string }

/**
 * 멀티 게임 화면 props (멀티 설계 §2.3·§2.4).
 * practice: 혼자 달리기(타임어택). submitTime이 있으면 완주 기록을 올리고(플랫폼이 RPC), board는 코스별 1위·내 기록.
 * match: 방 화면(MultiRoomPage)이 판 연결과 서버 판정을 넘긴다. startAt·serverNow는 서버 시각(ms).
 */
export type MultiGameProps =
  | {
      gameId: string
      mode: 'practice'
      onExit(): void
      /** ghost: 이번 주행 고스트(게임이 정한 문자열, 기록이 갱신될 때만 저장된다) */
      submitTime?(course: string, rev: number, ticks: number, ghost?: string): Promise<TimeAttackResult | null>
      board?: TimeAttackBoard
      /** 고스트 내려받기: 'top' 코스 1위, 'mine' 내 기록. 없으면 null */
      loadGhost?(course: string, who: 'top' | 'mine'): Promise<TimeAttackGhost | null>
    }
  | {
      gameId: string
      mode: 'match'
      onExit(): void
      roundId: string
      mySeat: number
      names: string[]
      startAt: number
      serverNow(): number
      link: MultiLink
      result: MultiResult | null
      report(r: unknown): void
      /** 판 상태(로직 view). 레이싱은 맵·차 설정을 읽는다 */
      view: unknown
    }

/** 멀티 게임 화면 등록부. 화면 코드는 레이스 화면에서만 무거운 모듈(물리·3D)을 불러온다. */
const multiComponents: Record<string, ComponentType<MultiGameProps>> = {
  'duel-racer': RacerGame,
  'fem-trap': FemTrapGame,
}

export function getMultiComponent(id: string): ComponentType<MultiGameProps> | undefined {
  return multiComponents[id]
}

/**
 * 멀티 고르기 단계 화면(manifest `multi.pick`, 차 고르기 설계 2026-12-08). 방 화면이 고르기 단계에서 띄운다.
 * options: 방 설정. value: 내가 고른 값(아직 없으면 null). locked: 준비했거나 고정이라 바꿀 수 없다.
 * onPick: 고르면 부른다(서버에 보낸다). 값이 null이면 게임이 기본값(예: 지난번 차)을 골라 onPick해도 된다
 */
export type MultiPickProps = { options: Record<string, string>; value: string | null; locked: boolean; onPick(value: string): void }
const multiPickComponents: Record<string, ComponentType<MultiPickProps>> = {
  'duel-racer': RacerCarPick,
}
export function getMultiPickComponent(id: string): ComponentType<MultiPickProps> | undefined {
  return multiPickComponents[id]
}

/**
 * 지속형(world) 게임 화면이 받는 props. 저장·행동 요청은 화면이 플랫폼 데이터 계층으로 직접 한다.
 * onOpenGames: 플랫폼의 게임 목록 화면으로 간다(게임 안의 출구, 예: 낚시 마을회관 노트북).
 */
export type WorldGameProps = { gameId: string; onOpenGames?: () => void }

/** 지속형 게임 화면 등록부. 새 지속형 게임 화면을 여기에 한 줄씩 등록한다. */
const worldComponents: Record<string, ComponentType<WorldGameProps>> = {
  fishing: FishingGame,
}

export function getWorldComponent(id: string): ComponentType<WorldGameProps> | undefined {
  return worldComponents[id]
}

/** 프로필 캐릭터 화면이 받는 props. data는 서버 `WorldLogic.avatar` 문자열(game_records 키 avatar의 detail) */
export type AvatarProps = { data: string; scale: number; /** 'head'면 얼굴 부분만(머리글 동그라미용) */ crop?: 'head' }

/** 프로필 캐릭터 등록부(manifest `avatar`가 있는 지속형 게임). 새 게임은 여기에 한 줄씩 등록한다. */
const avatarComponents: Record<string, ComponentType<AvatarProps>> = {
  fishing: FishingAvatar,
}

export function getAvatarComponent(id: string): ComponentType<AvatarProps> | undefined {
  return avatarComponents[id]
}

/** 메인 화면 밸리 미리보기가 받는 props(메인 미리보기 설계 §5.1). records는 user_records 중 이 게임의 행 */
export type WorldPreviewProps = {
  userId: string
  records: { key: string; detail: string | null }[]
  /** 정사각형 한 변(CSS px) */
  size: number
  /** 그리기를 못 하면 한 번 부른다(부모가 대체 버튼을 그린다) */
  onFail: () => void
  /** 접속 중 친구(나 제외, 온라인 2단계-1). 요약 문구는 게임이 만든다 */
  online: OnlinePeer[]
}

/** 메인 미리보기 등록부(manifest `preview`가 있는 지속형 게임). 새 게임은 여기에 한 줄씩 등록한다. */
const previewComponents: Record<string, ComponentType<WorldPreviewProps>> = {
  fishing: FishingPreview,
}

export function getWorldPreview(id: string): ComponentType<WorldPreviewProps> | undefined {
  return previewComponents[id]
}

/** 상점 품목 미리보기가 받는 props. itemId는 그 게임 상점의 품목 id, size는 가로 px. */
export type ShopPreviewProps = { itemId: string; size: number }

/** 상점 미리보기 등록부. 상점에 그림이 필요한 게임을 여기에 한 줄씩 등록한다. */
const shopPreviews: Record<string, ComponentType<ShopPreviewProps>> = {
  'neon-rider': CarPreview,
}

export function getShopPreview(gameId: string): ComponentType<ShopPreviewProps> | undefined {
  return shopPreviews[gameId]
}
