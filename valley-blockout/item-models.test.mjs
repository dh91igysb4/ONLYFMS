import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {ITEM_KEYS,ITEM_COLUMNS,ITEM_ROWS} from '../src/games/fishing/itemAtlas.ts'
import {RODS,SHOES,BAGS,BUFFS,TACKLES,FRIDGES} from '../src/games/fishing/data.ts'
import {FURNITURE} from '../src/games/fishing/home.ts'
import {DECOS} from '../src/games/fishing/deco.ts'
import {MAT_KEYS,TOOL_IDS} from '../src/games/fishing/isleEcon.ts'
import {CROPS,GOODS,RECIPES} from '../src/games/fishing/farm/data.ts'
import {GEM_IDS} from '../src/games/fishing/mine/data.ts'
import {POTION_IDS,MAT_AREAS} from '../src/games/fishing/gallery.ts'
import {BAIT_KINDS} from '../src/games/fishing/research.ts'
import {itemModel} from './item-models.mjs'

test('the baked index covers every registered item exactly once',()=>{
  const ids=['bomb','meal','mythic-badge']
  for(const [prefix,list] of Object.entries({rod:RODS,shoes:SHOES,bag:BAGS,fridge:FRIDGES,
    tackle:TACKLES,buff:BUFFS,tool:TOOL_IDS,mat:MAT_KEYS,gem:GEM_IDS,seed:Object.keys(CROPS),
    farm:Object.keys({...CROPS,...GOODS,...RECIPES}),deco:DECOS,furn:FURNITURE,
    potion:POTION_IDS,extract:MAT_AREAS,bait:BAIT_KINDS})){
    for(const item of list)ids.push(prefix+'-'+(item.id??item.tier??item))
  }
  assert.equal(new Set(ITEM_KEYS).size,ITEM_KEYS.length)
  assert.deepEqual(ids.sort(),[...ITEM_KEYS].sort())
  const file=readFileSync(new URL('./audit/item-tiles.webp',import.meta.url))
  assert.equal(file.toString('ascii',8,16),'WEBPVP8X')
  assert.ok(file[20]&16,'transparent WebP')
  assert.equal(file.readUIntLE(24,3)+1,128*ITEM_COLUMNS)
  assert.equal(file.readUIntLE(27,3)+1,128*ITEM_ROWS)
})
test('each icon has 3D volume and finite geometry in every direction',()=>{
  for(const key of ITEM_KEYS){
    const m=itemModel(key),box=new T.Box3().setFromObject(m,true)
    const size=box.getSize(new T.Vector3())
    assert.ok(size.toArray().every(v=>Number.isFinite(v)&&v>0),key)
    const resources=new Set()
    m.traverse(child=>{
      if(!child.isMesh)return
      const g=child.geometry
      assert.ok(g.attributes.position.array.every(Number.isFinite),key)
      assert.ok(g.attributes.normal.array.every(Number.isFinite),key)
      resources.add(g);resources.add(child.material)
    })
    resources.forEach(r=>r.dispose())
  }
})
