// In-memory game for the single-file HUD review. No account or network.
import { logic, newIsle, type Fish, type State } from '../../src/games/fishing/logic.ts'
import { TILE, pierEnd } from '../../src/games/fishing/map.ts'
import { VILLAGE } from '../../src/games/fishing/maps/village.ts'
import { islePlaces } from '../../src/games/fishing/isle.ts'
import { grantAchievements } from '../../src/games/fishing/achievements.ts'
import { availableHouse, garden } from './isle-sample.mjs'
import { boards, guests, site } from './profile-sample.ts'
import { GAME_DAY_MS, SEASON_ANCHOR_MS, weatherAt } from '../../src/games/fishing/clock.ts'
export { startPosition } from '../../src/games/fishing/position.ts'

const start = Date.now()
let morning = SEASON_ANCHOR_MS + 10 * 60_000 + 20_000
const weather = location.hash === '#rain' ? 'rain' : location.hash === '#snow' ? 'snow' : 'sun'
if (location.hash === '#snow') morning += 21 * 86_400_000
for (let i=0; i<420 && weatherAt(morning)!==weather; i++) morning += GAME_DAY_MS
const bag: Fish[] = ['red-seabream', 'mackerel', 'olive-flounder', 'horse-mackerel', 'anchovy'].map((species,i) =>
  ({ species, id:i+1, origin:'normal', sizeCm:[73,34,66,30,12][i], perfect:i===0 }))
const dex = Object.fromEntries(bag.map(f => [f.species, { count:1, maxCm:f.sizeCm }]))
const isle = newIsle('crescent')
let state: State = { ...logic.init(), bag, dex, nextFishId:6, rodTier:3, isle:{...isle, tools:{axe:2, pick:3, shovel:1}} }
if (location.hash === '#shop') {
  state = {...state, tackles:['cork','barbed','curious'], equipped:['cork'], buffs:['imugi-scale','dragon-pearl'],
    isle:{...state.isle!,mats:{wood:25,stone:12,iron:6,crystal:3,goldOre:1}}}
}
if (location.hash === '#ice' || location.hash === '#fog' || location.hash.startsWith('#at-')) {
  state.areas = [...new Set<State['areas'][number]>([...state.areas,'forest','swamp','river','lake','summit'])]
  state = grantAchievements(state).state
}
let balance = 18450
// Start from the same dock or bench used by the live interaction checks.
const clearing = /^#clear-(crescent|twin)-([1-8]|done)$/.exec(location.hash)
if (location.hash === '#isles') state.isle = null
if (clearing) {
  const layout = clearing[1] === 'twin' ? 'twin' : 'crescent'
  const cleared = clearing[2] === 'done' ? 8 : Number(clearing[2]) - 1
  const house = cleared ? availableHouse(cleared) : 0
  const { deco } = garden(layout, cleared, house, cleared > 0)
  state.isle = { ...newIsle(layout), cleared, house, deco,
    tools: { axe: 2, pick: 2, shovel: 2 }, mats: { wood: 350, stone: 300, iron: 100, crystal: 0, goldOre: 0 } }
  if (cleared) state.gallery.projects = ['lighthouse', 'spring', 'observatory']
  // Existing progress has already earned its badges. Only a new action
  // should generate an achievement notification in the workbench demo.
  state = grantAchievements(state).state
  balance = 250_000
}
export class ApiError extends Error { constructor(public code:string) { super(code) } }
export const errorMessage = () => '체험판에서는 온라인 기능을 사용할 수 없어요.'
export async function world(body:{action:string; payload?:unknown}) {
  const now = morning + Date.now() - start
  let result: unknown = null
  if (body.action === 'act') {
    const r = logic.apply(state, body.payload, {now, rng:Math.random, gold:balance})
    if ('error' in r) throw new ApiError(r.error)
    state = r.state
    result = r.result
    balance += (r.gold ?? 0) + (r.rewardGold ?? 0) + (r.baseGold ?? 0)
  }
  return {view:logic.view(state, {now, gold:balance}), result, server_now:now, gold:balance}
}
export const useAuth = () => ({profile:{id:'hud-offline', handle:''}})
export function loadPosition() {
  const at = /^#at-([a-z]+)-([\d.]+)-([\d.]+)$/.exec(location.hash)
  if (at) return {area:at[1], pos:{x:Number(at[2])*TILE, y:Number(at[3])*TILE}, facing:'up'}
  if (location.hash === '#ice') return {area:'summit', pos:{x:21.5*TILE, y:17.5*TILE}, facing:'right'}
  if (location.hash === '#fog') return {area:'swamp', pos:{x:24.5*TILE, y:11.5*TILE}, facing:'up'}
  if (location.hash === '#isles') {
    const {tx, ty, facing} = VILLAGE.docks[0].front
    return { area: 'village', pos: { x: (tx+.5)*TILE, y: (ty+.5)*TILE }, facing }
  }
  if (clearing && state.isle) {
    const {tx, ty} = islePlaces(state.isle).bench
    return { area: 'isle', pos: { x: (tx+.5)*TILE, y: (ty+1.5)*TILE }, facing: 'up' }
  }
  if (location.hash === '#shop') return {area:'hall', pos:{x:2.5*TILE, y:2.5*TILE}, facing:'left'}
  if (location.hash === '#fame') return {area:'hall', pos:{x:18.5*TILE, y:2.5*TILE}, facing:'up'}
  if (location.hash === '#patron') return {area:'village', pos:{x:11.5*TILE, y:25.5*TILE}, facing:'left'}
  if (location.hash === '#village') return null
  const {tx,ty} = pierEnd(VILLAGE)!
  return {area:'village', pos:{x:(tx+.5)*TILE, y:(ty+.5)*TILE}, facing:'down'}
}
// 시험용: 멈춘 자리를 창에 남긴다(이동 방향 측정, `#at-<맵>-<칸 x>-<칸 y>`로 시작 자리를 고른다)
export function savePosition(_id: string, p: {area: string; pos: {x: number; y: number}}) {
  (window as unknown as {__pos?: unknown}).__pos = {area: p.area, x: p.pos.x, y: p.pos.y}
}
export const worldPlayers = async () => []
export const getWorld = () => null
export const loadVault = async () => location.hash === '#patron' ? {
  stage:5, total:12_000_000, floor:55_000, next:null, me:{gift:0,auto:0}, stages:[],
  top:{...guests[0],sum:5_000_000}, ranks:guests.map((g,i)=>({...g,gift:5_000_000-i*1_000_000,auto:0})),
} : null
export const refreshWallet = async () => balance
export const loadHallOfFame = async () => location.hash === '#fame' ? {site,records:boards} : {site:[],records:[]}
const unavailable = () => { throw new ApiError('offline') }
export { unavailable as worldVisit, unavailable as donate, unavailable as joinWorldRoom, unavailable as joinWorldPresence }
