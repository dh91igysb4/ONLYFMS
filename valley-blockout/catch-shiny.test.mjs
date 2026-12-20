import test from 'node:test'
import assert from 'node:assert/strict'
import {SPECIES} from '../src/games/fishing/data.ts'
import {SPRITES} from '../src/games/fishing/sprites.ts'
import {SHINY_PALETTES,shinySpritePalette} from '../src/games/fishing/shinyPalette.ts'
import {catchModel} from './catch-model.mjs'

const specials=SPECIES.filter(s=>s.legend).map(s=>s.id)

test('색이 다른 전설·신화는 도감 그림의 원본과 투명 픽셀을 보존한다',()=>{
  assert.deepEqual(new Set(Object.keys(SHINY_PALETTES)),new Set(specials))
  for(const {id,legend} of SPECIES){
    const {rows,palette}=SPRITES['fish-'+id]
    const original={...palette}
    const shiny=shinySpritePalette(id,palette)
    assert.deepEqual(palette,original,id)
    if(!legend){
      assert.equal(shiny,palette,id)
      continue
    }
    assert.deepEqual(Object.keys(shiny),Object.keys(palette))
    assert.equal(shiny.k,palette.k)
    const pixels=[...rows.join('')].filter(p=>p!=='.')
    assert.ok(pixels.filter(p=>shiny[p]!==palette[p]).length>pixels.length*.23,id)
  }
})

test('색이 다른 개체와 일반색 개체는 두 정밀도에서 같은 형태와 동작을 유지하며 색·잔광을 공유하지 않는다',()=>{
  const colors=new Set()
  for(const id of specials)for(const detail of [false,true]){
    const base=catchModel(id,detail)
    const a=base.model.children[0].geometry.attributes
    const original=a.color.array.slice()
    const variant=catchModel(id,detail,true)
    try{
      assert.equal(variant.shiny,true)
      assert.equal(base.shiny,false)
      assert.equal(variant.model.name,'색이 다른 '+base.info.name)
      assert.equal(base.model.name,'어획 · '+base.info.name)
      assert.equal(variant.info,base.info)
      assert.equal(variant.motion,base.motion)
      assert.equal(variant.model.children.length,1)
      const b=variant.model.children[0].geometry.attributes
      assert.deepEqual(b.position.array,a.position.array,id)
      assert.deepEqual(b.finish.array,a.finish.array,id)
      assert.deepEqual(b.spine?.array,a.spine?.array,id)
      assert.deepEqual(a.color.array,original,id)
      assert.notDeepEqual(b.color.array,original,id)
      assert.ok(b.color.array.every(c=>Number.isFinite(c)&&c>=0),id)
      assert.notEqual(base.profile.tint.getHex(),variant.profile.tint.getHex())
      assert.notEqual(base.profile.flash.getHex(),variant.profile.flash.getHex())
      colors.add(variant.profile.tint.getHex())
    }finally{
      base.dispose()
      variant.dispose()
    }
  }
  assert.equal(colors.size,specials.length)
  const ordinary=catchModel('clownfish',true,true)
  assert.equal(ordinary.shiny,false)
  assert.equal(ordinary.profile,null)
  ordinary.dispose()
})
