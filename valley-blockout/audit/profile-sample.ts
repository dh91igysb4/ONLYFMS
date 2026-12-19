// Stand-ins for public records only. No account, money or inventory changes.
import type { FameBoard } from '../../src/platform/world/hallOfFame.ts'
import { DEFAULT_OUTFIT } from '../../src/games/fishing/wardrobe.ts'
import { preset, encodeFace } from '../portrait-settings.mjs'

export const guests = [
  { handle:'바다솔', title:'마을의 기둥', hat:'captain', top:'patron-vest', bottom:'cargo', hairColor:'ash', face:{...preset('D'), glasses:true, smile:2} },
  { handle:'노을', title:'용을 낚은 자', hat:'none', top:'marine', bottom:'wave', hairColor:'red', hair:'bob', face:{...preset('C'), irisColor:0x315855, smile:4} },
  { handle:'여울', title:null, hat:'beanie-coral', top:'windbreaker', bottom:'jeans', hairColor:'black', face:{...preset('F'), eyes:'B' as const, eyeTilt:3} },
].map(({handle, face, ...worn})=>({ handle, avatar:JSON.stringify({...DEFAULT_OUTFIT,...worn, faceCode:encodeFace(face)}) }))
export const boards: FameBoard[] = [
  {key:'total_earned',label:'누적 수익', scores:['985,400 JWD','721,500 JWD','648,920 JWD']},
  {key:'biggest',label:'최대어',scores:['238cm','104cm','87cm']},
  {key:'dex',label:'도감', scores:['162종','131종','82종']},
  {key:'challenges',label:'도전과제',scores:['12개','9개','5개']},
].map(({key,label,scores},i)=>({
  gameId:'fishing', group:'record', title:'펨타듀 밸리',key,label,
  rows:scores.map((text,n)=>({...guests[((key==='challenges'?1:i)+n)%3],text,detail:i===1?['참다랑어','방어','참돔'][n]:null})),
}))

// The fifteenth game hangs on the north wall rather than a floor cabinet.
export const site: FameBoard[] = Array.from({length:15},(_,i)=>({
  gameId:'demo-'+i, group:'free', key:'free', title:'예시 게임 '+(i+1), label:'최고 점수',
  rows:[{...guests[i%guests.length], text:(950-i*10)+'점',detail:null}],
}))
