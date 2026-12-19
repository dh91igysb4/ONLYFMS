import assert from 'node:assert/strict'
import {test} from 'node:test'
import {Vector3} from 'three'
import {TILE,ALL_AREAS_OPEN,interactionAt} from '../../src/games/fishing/map.ts'
import {stepWalk} from '../../src/games/fishing/walk.ts'
import {screenDir8} from '../../src/games/fishing/rotView.ts'
import {DEFAULT_OUTFIT,WEAR} from '../../src/games/fishing/wardrobe.ts'
import {TOOLS,swingPhase,SWING_BEAT_MS,toolFor} from '../../src/games/fishing/tools.ts'
import {ids,source} from '../areas.mjs'
import {sceneAvatar,visualState} from './scene-avatar.mjs'
import {makeEquipment} from './equipment.mjs'
import {report} from './report.mjs'
import {wearableIds} from './wardrobe-models.mjs'

const frozen=Object.freeze
const player=frozen({pos:frozen({x:128,y:80}),facing:'down',moving:false,walkMs:0})
test('게임 이동 함수의 좌표와 8방향을 모든 배치에서 그대로 표시한다',()=>{
  const rig=sceneAvatar()
  for(const id of ids){
    const map=source(id)
    let p={...map.spawn,moving:false,walkMs:0}
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4
      p=stepWalk(map,p,{x:Math.cos(a),y:Math.sin(a)},42,ALL_AREAS_OPEN)
      frozen(p.pos)
      rig.draw(frozen({map,phase:'idle',player:frozen(p),outfit:frozen({...DEFAULT_OUTFIT})}),.26)
      assert.deepEqual(rig.pivot.position.toArray(),[p.pos.x/TILE,.26,p.pos.y/TILE])
      assert.equal(rig.pivot.rotation.y,Math.PI/2-p.heading*Math.PI/4)
    }
  }
  rig.dispose()
})
test('자동으로 돌아선 뒤에는 마지막 걸음보다 원작의 시선을 우선한다',()=>{
  for(const facing of ['right','down','left','up']){
    for(const heading of [undefined,0,1,2,3,4,5,6,7]){
      const actor=frozen({...player,facing,heading})
      const state=visualState({phase:'idle',player:actor})
      assert.equal(state.yaw,Math.PI/2-screenDir8(facing,heading,0)*Math.PI/4)
    }
  }
})
test('벌목·채굴·투척·얼음 뚫기는 대각선 걸음과 시점 회전에 관계없이 대상 칸을 본다',()=>{
  const rig=sceneAvatar()
  const actions=[
    {held:'axe',swingMs:42},{held:'axe',swingMs:202},
    {held:'pick',swingMs:42},{held:'pick',swingMs:202},
    {drill:{tx:2,ty:3,ms:600}},
    ...['charging','waiting','bite','fighting','caught','lost'].map(phase=>({phase})),
  ]
  try{
    for(const action of actions){
      for(const [facing,x,z] of [['right',1,0],['down',0,1],['left',-1,0],['up',0,-1]]){
        for(let heading=0;heading<8;heading++){
          const actor=frozen({...player,facing,heading})
          rig.draw(frozen({phase:'idle',player:actor,rot:{deg:heading*45},...action}))
          const forward=rig.pivot.getWorldDirection(new Vector3())
          assert.ok(forward.x*x+forward.z*z>.999999)
        }
      }
    }
  }finally{
    rig.dispose()
  }
})
test('장착품을 바꿀 때 원작 수치와 소유권을 읽거나 변경하지 않는다',()=>{
  const rig=sceneAvatar()
  const skins=WEAR.filter(w=>w.slot==='rodSkin')
  const choices=[...skins.map(s=>['rod',s.id]),...TOOLS.filter(t=>t.id!=='rod').map(t=>[t.id,'bamboo'])]
  for(const {id:hat} of WEAR.filter(w=>w.slot==='hat')){
    for(const [held,rodSkin] of choices){
      const outfit=frozen({...DEFAULT_OUTFIT,hat,rodSkin})
      const data=frozen({player,held,outfit,phase:'idle',get wardrobe(){throw Error('소유권 접근')},get rodTier(){throw Error('등급 접근')}})
      rig.draw(data)
      assert.equal(rig.hat?.name??'hat:none','hat:'+hat)
      assert.equal(rig.pivot.children[0].children.filter(o=>o.name.startsWith('얼굴')&&o.visible).length,1)
      assert.equal(rig.tool.userData.id,held==='rod'?'rodSkin:'+rodSkin:held)
      assert.equal(rig.tool.parent.children.length,1)
      assert.equal(rig.tool.children.length,2)
      const tool=rig.tool
      rig.draw(data)
      assert.equal(tool,rig.tool)
    }
  }
  for(const id of wearableIds)assert.ok(WEAR.some(w=>w.slot+':'+w.id===id))
  assert.equal(makeEquipment('rod','unknown'),null)
  assert.equal(makeEquipment('unknown'),null)
  rig.dispose()
})
test('원작 휘두르기 경계와 낚시 및 이동의 표시 우선순위를 따른다',()=>{
  const scene={phase:'idle',player,held:'pick'}
  const b=SWING_BEAT_MS
  for(const swingMs of [-1,0,1,b-1,b,b+1,2*b-1,2*b]){
    assert.equal(visualState({...scene,swingMs}).motion,swingPhase(swingMs)??'idle')
  }
  for(const [phase,motion] of Object.entries({idle:'walk',charging:'cast',waiting:'cast',bite:'cast',fighting:'reel',caught:'walk',lost:'walk'})){
    assert.equal(visualState({phase,player:{...player,moving:true},swingMs:b}).motion,motion)
  }
})
test('모든 낚시와 얼음 뚫기 표시는 실제 서 있는 좌표와 방향에서 다시 판정한다',()=>{
  const {maps,totals}=report()
  let fishing=0,lost=0
  for(const m of maps){
    const map=source(m.id)
    for(const {x,y,facing,kind,blocked,spot} of m.casts){
      const action=interactionAt(map,{x:(x+.5)*TILE,y:(y+.5)*TILE},facing,ALL_AREAS_OPEN,{tide:'low',holes:new Set()})
      assert.equal(action.kind,kind)
      assert.equal(toolFor(action),'rod')
      assert.equal(blocked,m.tiles[y][x]==='-')
      if(kind==='fish'){
        assert.equal(spot,action.spot)
        fishing++;lost+=Number(blocked)
      }
    }
  }
  assert.equal(fishing,totals.fishing);assert.equal(lost,totals.lost)
})
