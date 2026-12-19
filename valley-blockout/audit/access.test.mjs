import assert from 'node:assert/strict'
import {test} from 'node:test'
import {center,navigation} from '../navigation.mjs'
import {canStep} from '../layout.mjs'
import {area} from '../areas.mjs'
import {accessContext,allContexts,travelAccess} from './access-context.mjs'
import {inspectAccess} from './access.mjs'
import {AREAS} from '../../src/games/fishing/data.ts'

const contexts=allContexts()
test('실제 산책 출발점부터 후보 자리까지 모든 예시 경로의 발 충돌을 재검사한다',()=>{
  for(const [id,ctx] of contexts){
    const visible=navigation(ctx.grid)
    const {entries}=inspectAccess(ctx,contexts)
    assert.ok(entries.length,id)
    for(const key of AREAS.find(a=>a.id===id)?.spots||[]){
      assert.ok(entries.some(r=>r.key==='fish/'+key&&r.points.length),id+' '+key)
    }
    for(const r of entries){
      if(!r.front){assert.equal(r.state,'check');continue}
      const graph=r.later?accessContext(id,{...ctx.world,items:ctx.world.items.filter(a=>a.kind!=='ore')}):ctx
      const nav=r.later?navigation(graph.grid):visible
      assert.deepEqual(r.route[0],ctx.start)
      assert.deepEqual(r.route.at(-1),r.front.slice(0,2))
      for(let i=1;i<r.route.length;i++){
        const from=r.route[i-1],to=r.route[i]
        assert.ok(canStep(graph.grid,...from,...to))
        assert.ok(nav.clear(center(from),center(to)))
      }
    }
  }
})
test('건물을 옮겨도 동일한 기능에 접근할 수 있으면 인정하고 출구의 목적지 변경은 구분한다',()=>{
  const old=area('village',true)
  const world={...old,items:old.items.map(a=>a.kind==='beacon'?{...a,x:a.x+1}:a)}
  const town=inspectAccess(accessContext('village',world),contexts)
  assert.equal(town.entries.find(r=>r.key==='fixture/village/vault').state,'ready')
  const mine=contexts.get('mine2')
  assert.equal(travelAccess(mine,contexts).find(r=>r.key==='travel/up').issue,'목적지 다름')
  const correct=contexts.get('mine1').links.find(l=>l.to==='cave')
  const moved={...mine,links:[{...correct,x:mine.start[0],z:mine.start[1]}]}
  const exit=travelAccess(moved,contexts).find(r=>r.key==='travel/up')
  assert.equal(exit.issue,undefined)
  assert.ok(exit.points.length)
})
test('예시 폐광의 정적 누락과 선행 채굴 경로를 구분하고 원본을 바꾸지 않는다',()=>{
  const ctx=contexts.get('mine39'),copy=structuredClone(ctx.world)
  const rows=inspectAccess(ctx,contexts).entries
  assert.equal(rows.find(r=>r.key.endsWith('/node/rock')).state,'check')
  assert.deepEqual(ctx.world,copy)
  const mine=contexts.get('mine13')
  assert.ok(inspectAccess(mine,contexts).entries.some(r=>r.state==='conditional'&&r.points.length))
})
