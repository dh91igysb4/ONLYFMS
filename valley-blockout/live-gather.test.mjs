import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {buildLiveScene} from './live-render.mjs'
import {sceneKey} from './live-world.mjs'
import {sceneAvatar} from './audit/scene-avatar.mjs'
import {gatherSample,sequence,seed,kinds,hitsFor,fieldPick} from './audit/gather-sample.mjs'
import {GATHER_MS,IMPACT_MS,gatherFrame,hitCue} from '../src/games/fishing/gatherMotion.ts'
import {OBJ_HP,BOMB_R2,GEMS,pickNeeded} from '../src/games/fishing/mine/data.ts'
import {MAT_KEYS} from '../src/games/fishing/isleEcon.ts'
import {branchAt} from '../src/games/fishing/chopGame.ts'
import {logPose,branchStyle} from './chop-stage.mjs'
import {chopTrunk,logSection,cutY} from './timber-model.mjs'
import {specimen} from './gather-effects.mjs'
import {mineFixture} from './mine-fixtures.mjs'

test('39층 도구로 일곱 대상을 실제로 캐고 남은 내구도와 획득품을 표시한다',()=>{
  assert.equal(fieldPick,pickNeeded(39))
  for(const id of kinds)for(let i=0;i<hitsFor(id);i++){
    const before=sequence(id,i,IMPACT_MS-1).frame
    assert.equal(before.gathering,undefined)
    const {frame,result}=sequence(id,i,IMPACT_MS)
    const event=frame.gathering
    const hp=Math.max(0,OBJ_HP[id]-fieldPick*(i+1))
    assert.equal(result.hp,hp)
    assert.equal(event.broken,!hp)
    assert.equal(event.nodes[0].kind,id)
    assert.equal(frame.map.nodes.find(n=>n.id===event.nodes[0].id)?.hp??0,hp)
    assert.deepEqual(event.goods,result.got.map(d=>d.mat??d.gem))
    assert.equal(sceneKey(frame),sceneKey({...frame,gathering:undefined}))
    assert.equal(sequence(id,i,IMPACT_MS+GATHER_MS).frame.gathering,undefined)
  }
})

test('가방에 들어가지 않은 보상은 띄우지 않고 재료와 보석 각각에 유효한 모형이 있다',()=>{
  const node=sequence('goldOre',1,IMPACT_MS).frame.gathering.nodes[0]
  assert.deepEqual(hitCue(node,{broke:true,lost:true,got:[]}).goods,[])
  for(const id of [...MAT_KEYS,...Object.keys(GEMS)]){
    const m=specimen(id),p=m.geometry.attributes.position
    assert.ok(p.count>0&&p.array.every(Number.isFinite),id)
    m.geometry.dispose();m.material.dispose()
  }
})

test('발파 범위와 서버가 제거한 노드가 같고 남은 통로와 사다리는 원작 맵에 있다',()=>{
  const before=sequence('bomb',0,1999).frame
  const {frame,result}=sequence('bomb',0,2000)
  const {nodes,tx,ty,goods}=frame.gathering
  assert.deepEqual(nodes,before.map.nodes.filter(n=>(n.tx-tx)**2+(n.ty-ty)**2<=BOMB_R2))
  assert.equal(nodes.length,result.broke)
  assert.equal(result.exit.to,40)
  assert.deepEqual(frame.map.mineExit,{tx:result.exit.tx,ty:result.exit.ty,hole:false})
  assert.ok(frame.map.fixtures.some(({act})=>act.kind==='ladder'&&act.dir==='down'))
  assert.deepEqual(goods,Object.keys({...result.got.mats,...result.got.gems}))
})

test('벌목 미니게임의 가지 방향과 잘려 날아가는 통나무는 같은 마디 번호를 쓴다',()=>{
  for(const s of [seed,0,-73])for(let k=0;k<400;k++)
    assert.equal(Math.cos(logPose(s,k))<0?0:1,branchAt(s,k))
})

test('절단점에 선 나무의 표면과 밝기가 뿌리에서 줄기까지 이어진다',()=>{
  const parts=chopTrunk()
  function rim(mesh){
    const {position,normal,color}=mesh.geometry.attributes
    const points=[]
    for(let i=0;i<position.count;i++)if(Math.abs(position.getY(i)-cutY)<1e-6){
      points.push([position,normal,color].flatMap(a=>new Vector3().fromBufferAttribute(a,i).toArray()))
    }
    return points
  }
  const [base,trunk]=parts.map(rim)
  assert.ok(base.length>20)
  assert.deepEqual(base,trunk)
  for(const m of parts){m.geometry.dispose();m.material.dispose()}
})

test('매 네 마디마다 네 가지 수형이 섞이고 연속된 마디는 서로 다르다',()=>{
  for(const s of [seed,0,-73]){
    let last
    for(let k=0;k<400;k+=4){
      const styles=Array.from({length:4},(_,i)=>branchStyle(s,k+i))
      assert.notEqual(last,styles[0])
      last=styles[3]
      assert.deepEqual(styles.sort(),[0,1,2,3])
    }
  }
  const shapes=new Set()
  for(let style=0;style<4;style++){
    const branch=logSection(style,false),log=logSection(style)
    const limb=branch.geometry.attributes.position.array
    assert.ok(branch.geometry.boundingBox.min.x>0)
    assert.ok(limb.every(Number.isFinite))
    assert.deepEqual(log.geometry.attributes.position.array.slice(-limb.length),limb)
    shapes.add(branch.geometry.boundingBox.max.x)
    for(const m of [branch,log]){m.geometry.dispose();m.material.dispose()}
  }
  assert.equal(shapes.size,4)
})

test('창이 닫힌 뒤에만 나무 획득이 시작되고 빠른 채광 응답은 타격 시각을 기다린다',()=>{
  const {frame}=sequence('tree',0,325)
  const play={event:frame.gathering,map:frame.map}
  assert.ok(frame.map.stumps.some(p=>p.tx===play.event.tx&&p.ty===play.event.ty))
  assert.equal(gatherFrame(play,10,true),undefined)
  assert.equal(gatherFrame(play,20000,false).ms,0)
  assert.equal(gatherFrame(play,20000+GATHER_MS,false),undefined)
  const reply={event:sequence('goldOre',0,IMPACT_MS).frame.gathering,start:IMPACT_MS}
  assert.equal(gatherFrame(reply,10,false).ms,10-IMPACT_MS)
})

test('네 방향에서 곡괭이와 도끼의 날이 대상 표면에 닿는다',()=>{
  const rig=sceneAvatar()
  try{
    for(const held of ['axe','pick'])for(const [facing,[dx,dz]] of Object.entries({up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]})){
      rig.draw({held,swingMs:IMPACT_MS,player:{pos:{x:0,y:0},facing},phase:'idle'})
      const target=new Vector3(.8*dx,held==='axe'?.72:.416,.8*dz)
      rig.aimTool(target)
      const distance=rig.edgePosition(new Vector3()).distanceTo(target)
      assert.ok(distance<.15,held+' '+facing+' '+distance)
    }
  }finally{rig.dispose()}
})

test('광맥 균열은 결정적이며 내구도가 줄면 기하가 달라진다',()=>{
  function points(damage){
    const m=mineFixture({kind:'ore',name:'금광석',damage},{id:'mine39'})
    const a=m.geometry.attributes.position.array
    m.geometry.dispose();m.material.dispose()
    assert.ok(a.every(Number.isFinite))
    return a
  }
  assert.deepEqual(points(.75),points(.75))
  assert.notDeepEqual(points(0),points(.75))
})

test('파편은 한 묶음으로 재사용하고 효과가 끝나면 정리한다',()=>{
  const {frame}=sequence('bomb',0,2300)
  const live=buildLiveScene(frame)
  try{
    live.update(frame)
    const particles=live.scene.getObjectByName('채집 파편')
    assert.ok(particles?.isInstancedMesh)
    live.update({...frame,gathering:{...frame.gathering,ms:445}})
    assert.equal(live.scene.getObjectByName('채집 파편'),particles)
    live.update(gatherSample('bomb',1,3000).frame)
    assert.equal(live.scene.getObjectByName('채집 파편'),undefined)
    assert.ok(!live.scene.children.some(m=>m.name.startsWith('획득 · ')))
  }finally{live.dispose()}
})
