import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AREAS } from '../../src/games/fishing/data.ts'
import { ALL_AREAS_OPEN, blockedBetween, isWalkable } from '../../src/games/fishing/map.ts'
import { ids, area, source } from '../areas.mjs'
import { canStep, walkGrid } from '../layout.mjs'
import { differences, places } from './places.mjs'
import { mechanics } from './mechanics.mjs'

test('each WorldScene field has one primary display owner',()=>{
  const src=readFileSync(new URL('../../src/games/fishing/scene.ts',import.meta.url),'utf8')
  const scene=src.split('export type WorldScene = {')[1].split('\n}')[0]
  const wanted=[...scene.matchAll(/^  (\w+)\??:/gm)].map(match=>match[1]).sort()
  const actual=mechanics().filter(row=>row.group==='장면 상태')
    .flatMap(row=>row.source.split(' · ')[1].split(', ')).sort()
  assert.deepEqual(actual,wanted)
})

test('walk report agrees with source and tour tiles, edges, and summary status',()=>{
  const masks=differences()
  const rows=places()
  assert.deepEqual(masks.map(m=>m.id),ids)
  assert.deepEqual(new Set(ids.map(id=>source(id).id)),new Set(AREAS.map(a=>a.id)))
  for (const {id,tiles,edges,width,height} of masks) {
    const map=source(id), grid=walkGrid(area(id,true))
    assert.equal(width,map.w)
    assert.equal(height,map.h)
    const dyn={tide:'low',holes:new Set()}
    const expected=[]
    let equal=true
    for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
      const tile=tiles[y][x]
      assert.equal('.-'.includes(tile),isWalkable(map,x,y,ALL_AREAS_OPEN,dyn))
      assert.equal('.+'.includes(tile),grid[y][x]!=null)
      if (tile==='-' || tile==='+') equal=false
      if (tile!=='.') continue
      for (const [u,v] of [[x+1,y],[x,y+1]]) {
        if (tiles[v]?.[u]!=='.') continue
        // Read back the reverse direction to check edge orientation.
        const allowed=!blockedBetween(map,u,v,x-u,y-v)
        if (allowed!==canStep(grid,u,v,x,y)) expected.push([x,y,u,v,allowed])
      }
    }
    assert.deepEqual(edges,expected,id)
    assert.equal(rows.find(row=>row.id==='walk/'+id).status,equal&&!edges.length?'exact':'partial',id)
  }
})
