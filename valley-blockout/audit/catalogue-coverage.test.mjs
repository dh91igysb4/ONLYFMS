import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {SPECIES, RODS} from '../../src/games/fishing/data.ts'
import {CROPS, RECIPES} from '../../src/games/fishing/farm/data.ts'
import {PROJECTS, POTION_IDS} from '../../src/games/fishing/gallery.ts'
import {TOOLS} from '../../src/games/fishing/tools.ts'
import {catalogue} from './catalogue.mjs'

const rows = catalogue()
const ids = (...groups) => rows.filter(r=>groups.includes(r.group)).map(r=>r.id).sort()

test('목록은 재현 가능하고 출처와 대상 파일이 존재한다', ()=>{
  assert.deepEqual(catalogue(), rows)
  assert.equal(new Set(rows.map(r=>r.group+'/'+r.id)).size, rows.length)
  for(const row of rows){
    assert.ok(Object.values(row).every(s=>typeof s==='string'&&!s.includes('undefined')))
    assert.ok(existsSync(new URL('../../src/games/fishing/'+row.source.split('#')[0], import.meta.url)), row.source)
    if(row.target) assert.ok(existsSync(new URL('../'+row.target.split('#')[0], import.meta.url)), row.target)
  }
})

test('어종, 작물, 씨앗, 제작법, 전시관 목표는 각각 원작 ID 기준으로 센다', ()=>{
  assert.deepEqual(ids('어종'), SPECIES.map(s=>s.id).sort())
  for(const group of ['작물','씨앗']) assert.deepEqual(ids(group), Object.keys(CROPS).sort())
  assert.deepEqual(ids('가공품','사료'), Object.keys(RECIPES).sort())
  assert.deepEqual(ids('전시관 테마 부품','섬 프로젝트'), PROJECTS.map(p=>p.id).sort())
  assert.deepEqual(ids('포션'), [...POTION_IDS].sort())
})

test('손 도구 모델과 구매한 낚싯대 성능 단계를 구분한다', ()=>{
  assert.deepEqual(ids('손 도구'), TOOLS.map(t=>t.id).sort())
  assert.deepEqual(ids('낚싯대 단계'), RODS.map(r=>String(r.tier)).sort())
  for(const row of rows){
    if(row.group==='손 도구') assert.equal(row.status, 'exact', row.name)
    if(row.group==='낚싯대 단계') assert.equal(row.status, 'ui', row.name)
  }
})
