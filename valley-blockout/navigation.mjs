import {canStep,route} from './layout.mjs'

export const center=([x,z])=>[x+.5,z+.5]
const cell=([x,z])=>[Math.floor(x),Math.floor(z)]

// Bake only the boundaries of the walkable surface. A walker has a small
// footprint but no alignment requirement inside the open areas.
export function navigation(grid){
  const edges=[],radius=.21
  for(let z=0;z<grid.length;z++)for(let x=0;x<grid[z].length;x++){
    if(grid[z][x]==null)continue
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(canStep(grid,x,z,x+dx,z+dz))continue
      const u=x+(1+dx)/2,v=z+(1+dz)/2
      const w=radius+Math.abs(dz)/2,h=radius+Math.abs(dx)/2
      edges.push([u-w,v-h,u+w,v+h])
    }
  }
  // Segment vs. expanded wall, including corners and thin cliff edges.
  function clear([x,z],[u,v]){
    const dx=u-x,dz=v-z
    const x0=Math.min(x,u),x1=Math.max(x,u),z0=Math.min(z,v),z1=Math.max(z,v)
    for(const [l,t,r,b] of edges){
      if(x1<=l||x0>=r||z1<=t||z0>=b)continue
      if(!dx||!dz)return false
      const enter=Math.max(0,((dx>0?l:r)-x)/dx,((dz>0?t:b)-z)/dz)
      const exit=Math.min(1,((dx>0?r:l)-x)/dx,((dz>0?b:t)-z)/dz)
      if(enter<exit)return false
    }
    return true
  }
  function slide(start,dx,dz){
    const end=[start[0]+dx,start[1]+dz]
    if(clear(start,end))return end
    const p=[...start]
    for(const axis of [0,1]){
      const delta=end[axis]-p[axis]
      if(!delta)continue
      let limit=end[axis]
      for(const box of edges){
        const across=p[1-axis]
        if(across<=box[1-axis]||across>=box[3-axis])continue
        if(delta>0&&p[axis]<=box[axis])limit=Math.min(limit,box[axis])
        if(delta<0&&p[axis]>=box[axis+2])limit=Math.max(limit,box[axis+2])
      }
      p[axis]=limit
    }
    return p
  }
  function path(start,goal){
    const [x,z]=cell(goal)
    if(grid[z]?.[x]==null)return []
    // Keep the exact click unless it would put the feet inside a wall.
    const target=clear(goal,goal)?goal:center([x,z])
    if(clear(start,target))return [target]
    const tiles=route(grid,cell(start),[x,z])
    if(!tiles.length)return []
    const points=tiles.map(center).concat([target]),result=[]
    let from=start
    for(let i=0;i<points.length;){
      let j=points.length-1
      while(j>=i&&!clear(from,points[j]))j--
      if(j<i)return []
      from=points[j];result.push(from);i=j+1
    }
    return result
  }
  return {clear,slide,path}
}
