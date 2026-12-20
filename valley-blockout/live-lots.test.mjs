import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MAPS} from '../src/games/fishing/maps/index.ts'
import {ALL_AREAS_OPEN as opened,TILE,interactionAt,castTarget,isWalkable} from '../src/games/fishing/map.ts'
import {FEET,feetBlocked} from '../src/games/fishing/walk.ts'
import {neighboursOf,seamAt} from '../src/games/fishing/neighbours.ts'
import {FOREST_CHOP_SPOTS} from '../src/games/fishing/maps/forest.ts'
import {liveWorld} from './live-world.mjs'
import {cells} from './layout.mjs'
import {nature} from './region-nature.mjs'
import {landmarks} from './region-landmarks.mjs'
import {regionShape} from './region-shape.mjs'
import {mountainScenery} from './range-sculpt.mjs'
import {footbridges,deckAt} from './watershed.mjs'

const featured={river:'mill',forest:'timber',lake:'camp',summit:'lodge',island:'shade',swamp:'watch',tideflat:'fishrack'}
const low={tide:'low',holes:new Set()}

test('source paths, harvest trees and casting targets stay clear of decorative lots at both tides',()=>{
  for(const [id,feature] of Object.entries(featured))for(const tide of ['low','high']){
    const map=MAPS[id],dyn={...low,tide}
    const {world}=liveWorld({map,opened,dyn})
    assert.ok(world.items.some(a=>a.type===feature),id)
    const sites=new Set()
    for(const a of world.items)for(const [x,z] of cells(a)){
      assert.ok(!isWalkable(map,x,z,opened,dyn),id+' '+a.name+' '+x+','+z)
      if(a.liveSite)sites.add(z*map.w+x)
    }
    if(id==='forest')for(const [x,z] of FOREST_CHOP_SPOTS)
      assert.ok(world.items.some(a=>a.name==='벌목 나무'&&a.x===x&&a.z===z))
    for(let z=0;z<map.h;z++)for(let x=0;x<map.w;x++){
      if(!isWalkable(map,x,z,opened,dyn))continue
      const p={x:(x+.5)*TILE,y:(z+.5)*TILE}
      for(const dir of ['left','right','up','down']){
        if(interactionAt(map,p,dir,opened,dyn)?.kind!=='fish')continue
        for(let i=0;i<=7;i++){
          const q=castTarget(map,p,dir,i/7,dyn)
          assert.ok(!sites.has(Math.floor(q.y/TILE)*map.w+Math.floor(q.x/TILE)),id+' '+x+','+z+' '+dir)
        }
      }
    }
  }
})

test('live trunks, boulders and projected landmark bases stand on blocked pixels',()=>{
  const matrix=new T.Matrix4(),point=new T.Vector3()
  for(const id of Object.keys(featured)){
    const map=MAPS[id],scene=new T.Scene(),shape=regionShape(id)
    const {world}=liveWorld({map,opened,dyn:low})
    nature(world,scene,{value:0})
    for(const mesh of scene.children)if(mesh.isInstancedMesh)for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const {x,z}=point.setFromMatrixPosition(matrix)
      if(x<0||z<0||x>=map.w||z>=map.h)continue
      assert.ok(feetBlocked(map,x*TILE,z*TILE,opened,low),id+' '+mesh.name+' '+x+','+z)
    }
    for(const m of landmarks(world,scene).models){
      const a=m.userData.item,u=a.x+a.w/2,v=a.z+a.d/2
      // projectRegion translates rigid models by the offset at the lot
      // centre. Convert vertices back through the curved walking surface.
      const [p,q]=shape.point(u,v)
      m.updateMatrixWorld()
      m.traverse(child=>{
        const attr=child.geometry.attributes.position
        for(let i=0;i<attr.count;i++){
          point.fromBufferAttribute(attr,i).applyMatrix4(child.matrixWorld)
          // Ground-level roots and overhanging canopies may extend farther.
          if(point.y<m.position.y+.14||point.y>m.position.y+.6)continue
          const [x,z]=shape.inverse(point.x+p-u,point.z+q-v)
          assert.ok(feetBlocked(map,x*TILE,z*TILE,opened,low),id+' '+a.name+' '+x+','+z)
        }
      })
    }
  }
})

test('live footbridge sides remain level with the deck wherever players can cross',()=>{
  for(const id of ['river','lake','summit']){
    const map=MAPS[id],scene=new T.Scene()
    const {world}=liveWorld({map,opened,dyn:low})
    mountainScenery(world,scene,{value:0})
    const p=scene.getObjectByName('산개울의 징검바위와 나무다리').geometry.attributes.position
    for(const [key,u,v,w,d] of footbridges)if(key===id){
      let samples=0
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i)
        if(Math.abs(x-u)>w/2||Math.abs(z-v)>d/2)continue
        if(feetBlocked(map,x*TILE,z*TILE,opened,low))continue
        assert.ok(p.getY(i)-deckAt(id,x,z)<.1,id+' '+x+','+z)
        samples++
      }
      assert.ok(samples>0)
    }
  }
})

test('all fourteen directed seams and their two-tile approaches retain the original gaps',()=>{
  for(const tide of ['low','high']){
    const dyn={...low,tide}
    let directions=0
    for(const map of Object.values(MAPS))for(const n of neighboursOf(map)){
      const {world}=liveWorld({map,opened,dyn})
      const W=map.w*TILE,H=map.h*TILE
      const side=n.ox===W||n.ox===-n.map.w*TILE
      const dx=side?Math.sign(n.ox):0,dy=side?0:Math.sign(n.oy)
      let open=0
      // seamAt allows every passable pixel of the edge, even outside
      // the marked road. Include the single-pixel gaps between trunks.
      for(let i=0;i<(side?H:W);i++){
        const p={x:dx<0?FEET.w/2:dx>0?W-FEET.w/2:i,y:dy<0?FEET.h/2:dy>0?H-FEET.h/2:i}
        if(feetBlocked(map,p.x,p.y,opened,dyn))continue
        if(seamAt(map,p,{x:dx,y:dy},opened,dyn)?.target!==n.map.id)continue
        open++
        for(let d=0;d<=2*TILE;d++){
          const x=p.x-dx*d,z=p.y-dy*d
          if(feetBlocked(map,x,z,opened,dyn))break
          // A tile can be partly passable. Only test its solid core.
          const hit=world.items.find(a=>Math.abs(x/TILE-a.x-a.w/2)<a.w/2-.14&&Math.abs(z/TILE-a.z-a.d/2)<a.d/2-.14)
          assert.ok(!hit,map.id+' → '+n.map.id+' '+x+','+z+' '+hit?.name)
        }
      }
      assert.ok(open>0,map.id+' → '+n.map.id)
      directions++
    }
    assert.equal(directions,14)
  }
})
