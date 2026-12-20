import {terrainHeight,deckAt} from './watershed.mjs'
import {seamHeight} from './seam-ground.mjs'
import {canStep} from './layout.mjs'
import {groundAxes} from './shore-camera.mjs'

export const speed=4.5
const bindings=new Map(Object.entries({
  ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],
  KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]
}))
const fallback={w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD','ㅈ':'KeyW','ㅁ':'KeyA','ㄴ':'KeyS','ㅇ':'KeyD'}
export function moveKey({code,key}){
  if(bindings.has(code))return code
  if(bindings.has(key))return key
  return fallback[key?.toLowerCase()]||null
}
export {center,navigation} from './navigation.mjs'
const distance=([x,z],[u,v])=>Math.hypot(u-x,v-z)

export function walkingHeight(world,grid,[x,z]){
  const i=Math.floor(x),j=Math.floor(z),h=grid[j][i]
  if(world.id){
    const deck=deckAt(world.id,x,z)
    if(deck!==null)return deck
    if(!['plank','deck','jetty','quay','breakwater','basalt'].includes(world.tiles[j][i])){
      const ground=terrainHeight(world,x,z)
      if(ground!==null)return ground
    }
    // Interpolate between centres on graded paths, never into an adjacent wall.
    let y=h
    for(const [u,v,t] of [[i+Math.sign(x-i-.5),j,Math.abs(x-i-.5)],[i,j+Math.sign(z-j-.5),Math.abs(z-j-.5)]]){
      if(t&&canStep(grid,i,j,u,v))y+=(grid[v][u]-h)*t*t*(3-2*t)
    }
    return y
  }
  if(h==null)return null
  const tile=world.tiles[j][i]
  if(tile==='step'||tile==='down'){
    const base=tile==='step'?1:.35,drop=tile==='step'?.75:.65
    return seamHeight('village',x,z,base+drop*Math.min(1,1-(z-j)+.1)+.016)
  }
  return seamHeight('village',x,z,h)+(tile==='bridge'?.136:tile==='court'?.016:0)
}

export function motion(nav,start,shape=null){
  let pos=start,path=[],stride=0,angle=0,last=0
  const held=new Set()
  let stick=null,view=null
  function advance(dt){
    let budget=Math.min(dt,.12)*speed,walked=0
    const before=shape&&shape.point(...pos)
    if(stick||held.size){
      let x=0,z=0
      for(const key of held){
        const [dx,dz]=bindings.get(key)
        x+=dx;z+=dz
      }
      if(stick){
        x=stick.x;z=stick.z
        budget*=Math.min(1,Math.hypot(x,z))
      }
      // Store the original screen input so a held key or thumb keeps its
      // screen direction while the other hand orbits the camera.
      if(view)[x,z]=groundVector({x,y:z},view.pitch,view.yaw,view.first)
      const length=Math.hypot(x,z)
      if(length){
        const start=pos
        while(budget>1e-8){
          const step=Math.min(.06,budget)
          let dx=x*step/length,dz=z*step/length
          if(shape){
            const [a,b]=shape.point(...pos)
            const [u,v]=shape.inverse(a+dx,b+dz,pos)
            dx=u-pos[0];dz=v-pos[1]
          }
          const p=nav.slide(pos,dx,dz)
          walked+=distance(p,pos);pos=p;budget-=step
        }
        // Follow the actual trajectory even when a wall removes one component.
        if(walked>1e-8)angle=Math.atan2(pos[0]-start[0],pos[1]-start[1])
      }
    }else while(path.length&&budget>0){
      const next=path[0]
      let d=distance(pos,next)
      if(shape&&d>1e-8){
        const t=Math.min(1,.1/d)
        const sample=[pos[0]+t*(next[0]-pos[0]),pos[1]+t*(next[1]-pos[1])]
        d=distance(shape.point(...pos),shape.point(...sample))/t
      }
      const dx=next[0]-pos[0],dz=next[1]-pos[1]
      if(d>1e-8)angle=Math.atan2(dx,dz)
      walked+=Math.min(d,budget)
      if(d<=budget)pos=path.shift()
      else pos=[pos[0]+dx*budget/d,pos[1]+dz*budget/d]
      budget-=d
    }
    if(shape&&walked>1e-8){
      const after=shape.point(...pos)
      angle=Math.atan2(after[0]-before[0],after[1]-before[1])
      walked=distance(before,after)
    }
    stride=walked>1e-8?stride+walked:0
  }
  function tick(now){
    // Integrate through input edges too, so even taps between two frames count.
    if(now<=last)return
    advance((now-last)/1000)
    last=now
  }
  function stop(){held.clear();stick=null;path=[];stride=0}
  return {
    get pos(){return pos},get angle(){return angle},get stride(){return stride},
    get active(){return !!(stick||held.size||path.length)},
    tick,stop,
    setView(yaw,pitch,first=false){view={yaw,pitch,first}},
    steer(x,z,now){
      tick(now);path=[]
      stick=x||z?{x,z}:null
    },
    press(key,now){
      if(held.has(key))return
      tick(now);path=[];held.add(key)
    },
    release(key,now){if(held.has(key)){tick(now);held.delete(key)}},
    go(goal,now){
      tick(now)
      const points=nav.path(pos,goal)
      if(!points.length)return 0
      stop();path=points
      return points.reduce((sum,p,i)=>sum+distance(i?points[i-1]:pos,p),0)
    }
  }
}

// Undo the foreshortening of the ground plane while preserving stick pressure.
export function groundVector({x,y},pitch,yaw=0,first=false){
  // The walking plane stays horizontal even when looking up or at the horizon.
  if(first)return groundAxes(x,y,yaw)
  const z=y/Math.sin(pitch),mag=Math.hypot(x,z)
  if(!mag)return [0,0]
  const scale=Math.hypot(x,y)/mag
  return groundAxes(x*scale,z*scale,yaw)
}

// Match the fishing game's proportional stick without bundling its map data.
export function joystickVector(dx,dy,radius){
  const r=Math.hypot(dx,dy)
  if(radius<=0||r<radius*.15)return {x:0,y:0}
  const span=Math.max(radius,r)
  return {x:dx/span,y:dy/span}
}
