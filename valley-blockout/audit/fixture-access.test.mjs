import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ids} from '../areas.mjs'
import {CHOP_TREES} from '../../src/games/fishing/chop.ts'
import {fixtureAccess} from './fixture-access.mjs'
import {accessContext as context} from './access-context.mjs'

const rowsFor=id=>fixtureAccess(context(id))

test('모든 배치에서 앞칸과 방향을 확인하고 이동 시설을 제외한다',()=>{
  const keys=new Set()
  for(const id of ids){
    const ctx=context(id)
    for(const row of fixtureAccess(ctx)){
      assert.ok(row.key.startsWith('fixture/'+id+'/'))
      assert.ok(!keys.has(row.key))
      keys.add(row.key)
      assert.doesNotMatch(row.key,/elevator|mineDoor|mineLift|ladder/)
      for(const [x,z,dir] of row.points){
        assert.ok(ctx.reachable(x,z))
        assert.ok(['up','down','left','right'].includes(dir))
      }
    }
  }
})

test('장식 건물에 상점 기능을 부여하지 않고 등대 앞만 사용한다',()=>{
  const ctx=context('village')
  const rows=fixtureAccess(ctx)
  assert.equal(rows.length,1)
  assert.deepEqual(rows[0].points,[[7,25,'up']])
  const moved=ctx.world.items.map(a=>a.kind==='beacon'?{...a,x:a.x+1}:a)
  const movedRow=fixtureAccess(context('village',{...ctx.world,items:moved}))[0]
  assert.deepEqual(movedRow.points,[[8,25,'up']])
  assert.ok(movedRow.partial)
  ctx.world.items=ctx.world.items.filter(a=>a.kind!=='beacon')
  assert.deepEqual(fixtureAccess(ctx)[0].points,[])
})

test('회관의 안내는 실제 유리벽이 있어야 하며 옷 가게는 왼쪽을 본다',()=>{
  const ctx=context('hall')
  const rows=fixtureAccess(ctx)
  assert.deepEqual(rows.find(r=>r.key.endsWith('/wardrobe')).points,[[29,12,'left'],[29,13,'left'],[29,14,'left']])
  const forecast=rows=>rows.find(r=>r.key.endsWith('/forecast')).points
  assert.deepEqual(forecast(rows),[[5,1,'up'],[6,1,'up'],[7,1,'up']])
  const tiles=ctx.world.tiles.map(row=>row.slice())
  tiles[0][6]='floor'
  assert.deepEqual(forecast(fixtureAccess({...ctx,world:{...ctx.world,tiles}})),[])
  assert.ok(rows.filter(r=>r.kind==='안내').every(r=>r.partial&&r.points.length===2))
  const noWalls=fixtureAccess({...ctx,world:{...ctx.world,walls:[]}})
  assert.ok(noWalls.filter(r=>r.kind==='안내').every(r=>!r.points.length))
  assert.ok(fixtureAccess({...ctx,reachable:()=>false}).every(r=>!r.points.length))
})

test('농장 이랑·가구·벌목은 실제 대상 면적과 후보만 확인한다',()=>{
  const beds=rowsFor('farm').filter(r=>r.key.includes('/bed-'))
  assert.equal(beds.length,6)
  assert.ok(beds.every(r=>r.points.length===6 && r.partial))
  const furniture=rowsFor('home4')
  assert.equal(furniture.length,4)
  assert.ok(furniture.every(r=>r.points.length && r.partial))
  const trees=rowsFor('forest')
  assert.equal(trees.length,CHOP_TREES.length)
  assert.ok(trees.every(r=>r.points.length && r.partial))
})

test('채광은 산책 배치에 남아 있는 실제 광석만 앞칸으로 센다',()=>{
  const ctx=context('mine10')
  const rows=fixtureAccess(ctx)
  assert.equal(rows.length,new Set(ctx.map.nodes.map(n=>n.kind)).size)
  assert.ok(rows.some(r=>r.points.length>0))
  const world={...ctx.world,items:ctx.world.items.filter(a=>a.kind!=='ore')}
  assert.ok(fixtureAccess({...ctx,world}).every(r=>r.partial && !r.points.length))
})
