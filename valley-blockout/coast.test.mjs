import {streetBend} from './village-lanes.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {village} from './layout.mjs'
import {makeCoast,dressing} from './coast.mjs'
import {makeProp,propLibrary} from './scenery.mjs'

test('village road edges line up with the stone bridge, stairs and storefronts',()=>{
  const world=village(),res=6
  for(const pad of [0,11]){
    const margin=Math.min(pad,4),stride=(48+2*margin)*res+1
    const mask=makeCoast(world,res,pad).geometry.attributes.coast
    const at=(x,z)=>mask.getW(Math.round((z+margin)*res)*stride+Math.round((x+margin)*res))
    // Intersect the half-coverage contour on both sides of each street.
    // Stop at the junctions, where the paths intentionally widen or turn.
    function street(vertical,from,to,lo,hi){
      for(let i=from*res;i<=to*res;i++){
        const sample=u=>vertical?at(u,i/res):at(i/res,u)
        function edge(u){
          u+=Math.round(bend*res)/res
          const a=sample(u-1/res),b=sample(u),c=sample(u+1/res)
          assert.ok((a-.5)*(c-.5)<0,'road edge '+u+' at '+i/res)
          return u+(.5-b)/(res*((a-.5)*(b-.5)<=0?b-a:c-b))
        }
        const bend=vertical?0:streetBend(i/res,(lo+hi)/2)
        const l=edge(lo),r=edge(hi)
        assert.ok(Math.abs((l+r-lo-hi)/2-bend)<(vertical?.035:.07),'street centre at '+i/res)
        assert.ok(Math.abs(r-l-(hi-lo))<(vertical?.07:.14),'street width at '+i/res)
      }
    }
    street(true,3.5,7.5,24,27)
    for(const x of [10,24,38])street(true,12.5,16.5,x,x+3)
    street(false,28.5,36,8,10)
    street(false,15,20,17,20)
    street(false,29.5,36.75,17,20)
  }
})

test('sparser off-map terrain retains every playable height, normal and contact stamp',()=>{
  const s=village()
  const live=makeCoast(s,6,11).geometry
  const near=makeCoast(s,6,4).geometry
  assert.ok(live.index.count/3<180000)
  assert.equal(live.boundingBox.min.x,-91)
  assert.equal(live.boundingBox.max.z,36+91)
  const {position:p,normal:n,flow:f}=live.attributes
  const ref=near.attributes
  assert.equal(p.count,ref.position.count)
  for(let i=0;i<p.count;i++){
    if(p.getX(i)<0||p.getX(i)>48||p.getZ(i)<0||p.getZ(i)>36)continue
    assert.ok(Math.abs(p.getY(i)-ref.position.getY(i))<1e-5)
    assert.ok(Math.abs(n.getY(i)-ref.normal.getY(i))<1e-5)
    assert.equal(f.getZ(i),ref.flow.getZ(i))
  }
})

test('the flow contour moves with the berth, centred on the actual piles',()=>{
  const s=village()
  const jetty=s.items.find(a=>a.kind==='pier'&&a.d===7)
  const field=()=>makeCoast(s).geometry.attributes.flow
  const sample=(x,z)=>Math.round(z*6)*(48*6+1)+Math.round(x*6)
  const left=sample(jetty.x,jetty.z+.203)
  const right=sample(jetty.x+.336,jetty.z+.203)
  const before=field()
  assert.ok(before.getX(left)<0&&before.getX(right)>0)
  assert.ok(before.getZ(left)>.7&&before.getZ(right)>.7)
  jetty.x+=4
  const after=field()
  assert.equal(after.getZ(left),0)
  assert.equal(after.getZ(right),0)
  assert.ok(after.getZ(left+24)>.7&&after.getZ(right+24)>.7)
})

test('each exposed rock fragment has a closed skin, including both sides of each fault',()=>{
  for(let i=0;i<4;i++){
    const g=makeProp('rocks',15019+2347*i).geometry
    const {position:p}=g.attributes
    const points=Array.from({length:p.count},(_,j)=>[p.getX(j),p.getY(j),p.getZ(j)].join(','))
    const seams=new Map()
    const indices=g.index.array
    for(let j=0;j<indices.length;j+=3)for(let k=0;k<3;k++){
      const a=points[indices[j+k]],b=points[indices[j+(k+1)%3]]
      assert.notEqual(a,b)
      const key=a<b?a+'|'+b:b+'|'+a
      seams.set(key,(seams.get(key)||0)+(a<b?1:-1))
    }
    assert.ok([...seams.values()].every(n=>n===0))
  }
})

test('swimming schools follow the shared clock and only appear in deep open water',()=>{
  const s=village(),time={value:0}
  const group=dressing(s,propLibrary(),time).getObjectByName('shoal')
  assert.ok(group.isInstancedMesh&&group.count>0)
  assert.equal(group.material.uniforms.clock,time)
  const {position,school}=group.geometry.attributes
  assert.equal(school.count,position.count)
  assert.ok(school.array.every(Number.isFinite))
  for(let i=0;i<school.count;i++){
    const radius=Math.hypot(position.getX(i)-school.getX(i),position.getZ(i)-school.getY(i))
    assert.ok(radius<.36,'all vertices belong to the correct fish')
  }
  for(const row of s.tiles)for(let i=0;i<row.length;i++)if(row[i]==='deep')row[i]='surf'
  assert.equal(dressing(s,propLibrary(),time).getObjectByName('shoal'),undefined)
})
