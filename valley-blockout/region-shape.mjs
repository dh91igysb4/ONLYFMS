import {regionOn} from '../src/games/fishing/regions.ts'
import {roads,gardens,foundations,roundJunctions} from './road-plan.mjs'
// Map logical positions to continuous world coordinates. Alternating shears
// taper to the shared boundary at river mouths and mountain passes.
const {sin,cos,abs}=Math
function outside(v,r,w){
  const t=Math.max(0,Math.min(1,(abs(v)-r)/w))
  return t*t*(3-2*t)
}
const bends={
  gorge:[z=>.84*sin(.32*z)+.24*cos(.67*z),x=>.76*cos(.29*x)],
  cape:[z=>.88*sin(.39*z+.54),x=>.69*cos(.35*x)+.21*sin(.64*x)],
  floe:[z=>.69*sin(.43*z+.71),x=>.88*cos(.32*x)],
  forest:[z=>1.36*sin(.29*z-.5)+.45*cos(z*.568),x=>1.08*cos(.246*x-.7)+.44*sin(x*.48)],
  river:[z=>1.36*sin(.244*z+.9)+.57*sin(z*.43-1),x=>1.45*cos(.27*x-.62)+.49*sin(.42*x)],
  swamp:[z=>2.2*sin(.24*z+.18)+.47*cos(.49*z),x=>2.56*sin(.195*x-.74)+.58*sin(.38*x-1.32)],
  lake:[z=>1.28*sin(.226*z-.28)+.32*cos(.54*z),x=>1.64*sin(.195*x-.5)+.64*cos(x*.464+.5)],
  summit:[z=>1.54*sin(.229*z)+.51*sin(.49*z),x=>1.34*cos(.267*x-.5)+.62*cos(x*.419)],
  tideflat:[z=>1.81*sin(.239*z-.72)+.83*cos(.37*z-1.45),x=>1.48*sin(.24*x-.58)+.39*sin(.52*x)],
  island:[z=>1.05*sin(z*.314)+.61*cos(z*.457),x=>1.21*sin(x*.24+.6)+.76*sin(.382*x)],
  farm:[z=>outside(z-15,7,6)*1.1*sin(z*.36),x=>outside(x-20,10,9)*1.04*sin(.458*x)],
  crescent:[z=>outside(z-19,2,6)*1.66*sin(z*.32),x=>outside(x-22,3,7)*1.6*sin(x*.4)],
  twin:[z=>outside(z-16,2,6)*1.46*cos(z*.327),x=>outside(x-21,3,7)*1.83*cos(x*.294)],
  cave:[z=>1.18*sin(z*.39)+.35*cos(z*.64),x=>.67*sin(.42*x-.78)],
  mine:[z=>.41*sin(.47*z),x=>.37*cos(.37*x)]
}
// Mark roadbeds before applying either shear. Bake the weight at half-tile
// intervals once per map. Away from the apron the original coastline and
// canopy keep their natural curves. At the crossing both shears are zero.
const fields=new Map()
function grading(id){
  const scale=2,pad=12,n=2*(50+pad*2)+1
  const field=new Float32Array(n*n)
  const south={river:34,lake:48,summit:50,forest:38}[id]
  const north=['river','lake','summit','tideflat'].includes(id)
  // Reciprocal walking edges must share a straight coordinate axis,
  // including the unmarked footpaths through gaps in the trees.
  const west=id==='gorge'||id==='cape'||id==='river'||id==='forest'
  const east=(id==='river'&&regionOn('gorge'))||id==='forest'||id==='swamp'||id==='tideflat'
  const ramp=id==='swamp'?7.5:5.25
  for(let j=0;j<n;j++){
    const z=j/scale-pad
    const fade=(north?outside(z,.6,8):1)*(south?outside(z-south,.6,8):1)
    for(let i=0;i<n;i++){
      const x=i/scale-pad
      field[j*n+i]=fade*(west?outside(x,.6,8):1)*(east?outside(x-48,.6,8):1)
    }
  }
  for(const [width,points,cut] of [...roads[id]||[],...gardens[id]||[],...foundations[id]||[]]){
    const hard=width+.92
    segments(roundJunctions(points,cut),scale,n,n,pad,hard+ramp,(k,d)=>{
      field[k]=Math.min(field[k],outside(d,hard,ramp))
    })
  }
  function weight(x,z){
    const i=Math.min(n-1.001,Math.max(0,(x+pad)*scale))
    const j=Math.min(n-1.001,Math.max(0,(z+pad)*scale))
    const a=Math.floor(i),b=Math.floor(j),k=b*n+a
    const u=i-a,v=j-b
    return (field[k]*(1-u)+field[k+1]*u)*(1-v)+(field[k+n]*(1-u)+field[k+n+1]*u)*v
  }
  return weight
}

// With the other axis held constant, the projected coordinate increases
// monotonically and is linear between the same half-tile samples. Invert
// by bracketing the containing interval, then interpolating once. This keeps
// ray picks and free movement aligned even beside a graded section.
function undo(value,shift,other,along,weight){
  const factor=t=>along?weight(other,t):weight(t,other)
  if(!shift||!factor(value))return value
  if(factor(value-shift)===1)return value-shift
  const project=t=>t+shift*factor(t)
  let a=Math.floor(2*(value-Math.max(shift,0)))/2
  let b=Math.ceil(2*(value-Math.min(shift,0)))/2
  while(b-a>.5){
    const m=Math.floor(a+b)/2
    if(project(m)<value)a=m
    else b=m
  }
  const u=project(a)
  return a+.5*(value-u)/(project(b)-u)
}
export function regionShape(id){
  const pair=bends[id?.startsWith('mine')?'mine':id]
  if(!pair)return null
  const [bend,along]=pair
  if(!roads[id]&&!foundations[id])return {
    point(x,z){x+=bend(z);return [x,z+along(x)]},
    inverse(x,z){z-=along(x);return [x-bend(z),z]}
  }
  if(!fields.has(id))fields.set(id,grading(id))
  const weight=fields.get(id)
  return {
    point(x,z){
      const f=weight(x,z)
      if(!f)return [x,z]
      x+=bend(z)*f
      return [x,z+along(x)*weight(x,z)]
    },
    inverse(x,z){
      z=undo(z,along(x),x,true,weight)
      return [undo(x,bend(z),z,false,weight),z]
    }
  }
}

// Only touch grid cells in the expanded bounds of each chord. The same
// curve drives the sand / loam mask and the grading beneath the track.
function segments(points,n,width,height,pad,radius,visit){
  const bound=(v,r)=>Math.floor((v+r+pad)*n)
  for(let k=1;k<points.length;k++){
    const [x,z]=points[k-1],[u,v]=points[k],dx=u-x,dz=v-z,len2=dx*dx+dz*dz
    if(!len2)continue
    const x0=Math.max(0,bound(Math.min(x,u),-radius)),x1=Math.min(width-1,bound(Math.max(x,u),radius))
    const z0=Math.max(0,bound(Math.min(z,v),-radius)),z1=Math.min(height-1,bound(Math.max(z,v),radius))
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const a=i/n-pad-x,b=j/n-pad-z,t=Math.min(1,Math.max(0,(a*dx+b*dz)/len2))
      visit(j*width+i,Math.hypot(a-t*dx,b-t*dz))
    }
  }
}
export function trailField(id,width,height,pad,n,paths=gardens[id]?roads[id].concat(gardens[id]):roads[id]){
  if(!paths)return null
  if(id==='cave'||id.startsWith('mine'))return pitFootpaths(width,height,pad,n,paths)
  // Merge distances per branch, not per chord. Walkers cut the inside of
  // a fork, leaving a soft apron. Extra samples on a bend must not widen it.
  const field=new Float32Array(width*height).fill(-2)
  const branch=new Float32Array(field.length).fill(-2),touched=[]
  for(const [radius,points,cut] of paths){
    segments(roundJunctions(points,cut),n,width,height,pad,radius+.97,(i,d)=>{
      if(d>radius+.97)return
      if(branch[i]===-2)touched.push(i)
      branch[i]=Math.max(branch[i],radius-d)
    })
    for(const i of touched){
      const a=field[i],b=branch[i],overlap=Math.max(0,.65-abs(a-b))
      field[i]=Math.max(a,b)+overlap*overlap/2.6
      branch[i]=-2
    }
    touched.length=0
  }
  for(let i=0;i<field.length;i++){
    const d=field[i]
    if(d<=-.42){field[i]=0;continue}
    const x=i%width/n-pad,z=Math.floor(i/width)/n-pad
    const wear=.054*sin(x*1.37+z*.69)+.034*cos(z*2.21-x*.41)
    field[i]=Math.min(1,Math.max(0,.5+(d+wear)*1.56))
  }
  return field
}
function pitFootpaths(width,height,pad,n,paths){
  const weight=new Float32Array(width*height)
  for(const [radius,points] of paths){
    let knots=points
    for(let pass=0;pass<3;pass++){
      const next=[knots[0]]
      for(let i=1;i<knots.length;i++){
        const [x,z]=knots[i-1],[u,v]=knots[i]
        next.push([.78*x+.22*u,.78*z+.22*v],[.22*x+.78*u,.22*z+.78*v])
      }
      next.push(knots.at(-1));knots=next
    }
    for(let k=1;k<knots.length;k++){
      const [x,z]=knots[k-1],[u,v]=knots[k],dx=u-x,dz=v-z
      const count=Math.ceil(7*Math.hypot(dx,dz))
      for(let j=0;j<count;j++){
        const a=x+dx*j/count,b=z+dz*j/count
        const r=radius*(1+.12*sin(a*1.69+b*.86)+.07*cos(b*2.83-a))
        const X=(a+pad)*n,Z=(b+pad)*n,R=(r+.46)*n
        for(let y=Math.floor(Z-R);y<=Z+R;y++)for(let xx=Math.floor(X-R);xx<=X+R;xx++){
          const index=y*width+xx
          weight[index]=Math.max(weight[index],Math.min(1,.5+(r-Math.hypot(xx-X,y-Z)/n)*1.56))
        }
      }
    }
  }
  return weight
}
