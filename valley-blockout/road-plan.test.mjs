import test from 'node:test'
import assert from 'node:assert/strict'
import {area} from './areas.mjs'
import {walkGrid} from './layout.mjs'
import {navigation} from './navigation.mjs'
import {footbridges} from './watershed.mjs'
import {roads,gardens,roundJunctions} from './road-plan.mjs'
import {regionShape,trailField} from './region-shape.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {exits} from './travel.mjs'

// Extents of each deck including both landings, in the same coordinates as
// the logical travel grid. Test along the outer edges as well as the spine.
const spans={
  swamp:[[9,11,38,12],[14,5,15,11],[24,12,25,24],[32,27,36,28]],
  river:[[24,2,26,4],[31,12,33,17]],
  tideflat:[[3,3,7,4]],island:[[24,4,25,7],[30,29,31,31]],
  crescent:[[24,31,25,34]],twin:[[24,31,25,34]],farm:[[20,26,21,29]]
}
for(const [id,x,z,w,d] of footbridges)(spans[id]??=[]).push([x-w/2,z-d/2,x+w/2,z+d/2])
const near=(x,y,label)=>assert.ok(Math.abs(x-y)<1e-6,label+' '+x+' != '+y)
test('17 rigid decks, including forks and gangways, line up with their collision spans',()=>{
  assert.equal(Object.values(spans).flat().length,17)
  for(const [id,decks] of Object.entries(spans)){
    const world=area(id,true),s=regionShape(id),nav=navigation(walkGrid(world))
    const {coast,scene,player}=buildRegion(world,{value:0},exits(id,world))
    try{
      const g=coast.geometry,p=g.attributes.position
      if(id==='river'){
        const wet=(x,z)=>g.attributes.mask.getX(4*((z+6)*(g.parameters.widthSegments+1)+x+6))
        for(const [x,z0,z1] of [[25,2,4],[32,12,17]]){
          for(const z of [z0,z1])assert.ok(wet(x,z)<.08,'submerged landing at '+[x,z])
          assert.ok(wet(x,(z0+z1)/2)>.9,'river blocked under deck at '+x)
        }
      }
      for(const [l,t,r,b] of decks){
        const vertical=b-t>=r-l,m=(l+r)/2,n=(t+b)/2
        const start=vertical?[m,t+.5]:[l+.5,n],end=vertical?[m,b-.5]:[r-.5,n]
        assert.ok(nav.clear(start,end),id+' '+start+' → '+end)
        for(let z=t;z<=b;z+=.25)for(let x=l;x<=r;x+=.25){
          const i=4*((z+6)*(g.parameters.widthSegments+1)+x+6)
          near(p.getX(i),x,id)
          near(p.getZ(i),z,id)
        }
        for(let i=0;i<=100;i++)for(const offset of [-.08,0,.5,1,1.08]){
          const u=vertical?offset:i/100,v=vertical?i/100:offset
          const x=l+(r-l)*u,z=t+(b-t)*v
          const [a,c]=s.point(x,z)
          near(a,x,id);near(c,z,id)
        }
      }
    }finally{disposeRegion(scene,player)}
  }
})

test('painted roads stay on their centre lines and clear of objects',()=>{
  for(const id of Object.keys(roads)){
    const w=area(id,true),shape=regionShape(id),grid=walkGrid(w)
    const width=4*(grid[0].length+12)+1,height=4*(grid.length+12)+1
    const nav=navigation(grid)
    const inside=(a,b)=>a>=.22&&b>=.22&&a<grid[0].length-.22&&b<grid.length-.22
    const paths=roads[id].concat(gardens[id]||[])
    const mask=trailField(id,width,height,6,4,paths)
    for(const [,vertices,cut] of paths){
      const pts=roundJunctions(vertices,cut)
      for(let k=1;k<pts.length;k++){
        const [x,z]=pts[k-1],[u,v]=pts[k],n=Math.ceil(12*Math.hypot(x-u,z-v))
        // Ignore the non-playable apron outside the level boundary.
        if(inside(x,z)&&inside(u,v))assert.ok(nav.clear([x,z],[u,v]),id+' blocked curve at '+[x,z,u,v])
        if(k>1){
          const [p,q]=pts[k-2]
          const cosine=((x-p)*(u-x)+(z-q)*(v-z))/(Math.hypot(x-p,z-q)*Math.hypot(u-x,v-z))
          assert.ok(cosine>Math.cos(Math.PI/8),id+' abrupt turn at '+[x,z])
        }
        for(let j=0;j<=n;j++){
          const a=x+(u-x)*j/n,b=z+(v-z)*j/n
          const [X,Z]=shape.point(a,b)
          near(X,a,id);near(Z,b,id)
          if(inside(a,b))assert.ok(grid[Math.floor(b)][Math.floor(a)]!=null&&nav.clear([a,b],[a,b]),id+' blocked at '+[a,b])
          const key=width*Math.round(4*b+24)+Math.round(4*a+24)
          assert.ok(mask[key]>.6,id+' road gap at '+[a,b])
        }
      }
    }
    grid.forEach((row,j)=>row.forEach((h,i)=>{
      if(h==null)assert.ok(mask[width*(j*4+26)+i*4+26]<.46,id+' obstruction '+[i,j])
    }))
  }
})

test('terrain transitions retain positive triangle areas and invert off-grid clicks',()=>{
  for(const id of new Set([...Object.keys(roads),...Object.keys(spans)])){
    const s=regionShape(id),w=area(id,true)
    const orientation=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
    let m=Infinity,maxDistance=0
    for(let z=0;z<w.tiles.length;z+=.25)for(let x=0;x<w.tiles[0].length;x+=.25){
      const a=s.point(x,z),b=s.point(x+.25,z),c=s.point(x,z+.25),d=s.point(x+.25,z+.25)
      m=Math.min(m,orientation(a,b,c),orientation(d,c,b))
      maxDistance=Math.max(maxDistance,Math.hypot(a[0]-x,a[1]-z))
      const [u,v]=s.inverse(...s.point(x+.117,z+.171))
      near(u,x+.117,id);near(v,z+.171,id)
    }
    assert.ok(m>.001,id+' folded terrain')
    assert.ok(maxDistance>.45,id+' lost natural bends')
  }
})
