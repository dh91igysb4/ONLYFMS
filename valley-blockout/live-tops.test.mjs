import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {WEAR,DEFAULT_OUTFIT} from '../src/games/fishing/wardrobe.ts'
import {TOP_ART} from '../src/games/fishing/wearArt.ts'
import {makeCandidate} from './fitting.mjs'

const tops=WEAR.filter(w=>w.slot==='top').map(w=>w.id)
const palette=mesh=>{
  const {color}=mesh.geometry.attributes,c=new T.Color(),colors=new Set()
  for(let j=0;j<color.count;j++)colors.add('#'+c.fromBufferAttribute(color,j).getHexString())
  return colors
}

test('each shop and reward top uses its own body, dye, trim and sleeve palette on the articulated rig',()=>{
  assert.equal(tops.length,17)
  assert.deepEqual(new Set(tops),new Set(Object.keys(TOP_ART)))
  const distinct=new Set()
  for(const top of tops){
    const rig=makeCandidate('B',false,'game','outfit',null,{...DEFAULT_OUTFIT,top})
    try{
      const body=rig.pivot.getObjectByName('top:'+top)
      const dye=TOP_ART[top]??{body:'#eaa53c',shade:'#bf7a25',zip:'#fbf1d6'}
      const colors=palette(body)
      distinct.add([...colors].sort().join(','))
      for(const c of [dye.body,dye.shade,dye.collar,dye.hem,dye.alt?.[0],dye.zip]){
        if(c)assert.ok(colors.has(c),top+' missing '+c)
      }
      const sleeves=body.children.slice(1)
      assert.equal(sleeves.length,2)
      for(const sleeve of sleeves){
        const arm=palette(sleeve),wrist=palette(sleeve.children[0])
        assert.ok(arm.has(dye.sleeve?.[0]??dye.body),top)
        if(dye.sleeve)assert.ok(arm.has(dye.sleeve[1])||wrist.has(dye.sleeve[1]),top+' cuff')
        if(dye.pattern)assert.ok(dye.alt.every(c=>arm.has(c)),top+' sleeve pattern')
      }
    }finally{rig.dispose()}
  }
  assert.equal(distinct.size,tops.length)
})

test('both top resolutions keep the sleeves overlapping at the elbow and have finite unit normals',()=>{
  for(const top of tops)for(const quality of ['game','master']){
    const rig=makeCandidate('D',true,quality,'outfit',null,{...DEFAULT_OUTFIT,top})
    try{
      const body=rig.pivot.children[0],sleeves=body.children.slice(1)
      for(const mesh of [body,...sleeves,...sleeves.map(s=>s.children[0])]){
        const {index,attributes:{position,normal}}=mesh.geometry
        mesh.geometry.computeBoundingBox()
        assert.ok(position.array.every(Number.isFinite),top)
        assert.ok(index.array.every(i=>i<position.count),top)
        for(let i=0;i<normal.count;i++){
          const length=normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2
          assert.ok(Math.abs(length-1)<1e-5,top+' '+mesh.name)
        }
      }
      for(const mode of ['cast','tool','walk']){
        rig.pose(.41,.88,1.78,{mode,t:.5})
        rig.pivot.updateMatrixWorld(true)
        for(const arm of sleeves){
          const elbow=arm.children[0]
          const box=new T.Box3().copy(arm.geometry.boundingBox).applyMatrix4(arm.matrixWorld)
          const forearm=new T.Box3().copy(elbow.geometry.boundingBox).applyMatrix4(elbow.matrixWorld)
          assert.ok(box.intersectsBox(forearm),top+' '+mode)
        }
      }
    }finally{rig.dispose()}
  }
})
