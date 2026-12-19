import * as T from 'three'
const {cos,sin,sqrt,abs,exp,min,max}=Math

// Long crests, not separate cones. Every drainage hollow on a high face
// pulls the snow line down with it. A lower parallel spur hides the skirt
// where the high country meets the bedrock at the northern boundary.
export function skyline(k,id){
  const cold=id==='summit',low=id==='river'
  function face(offset,back,scale,seed){
    const cols=164,rows=14,p=[],tri=[],shade=[],snow=[]
    const peaks=Array.from({length:14},(_,i)=>[i*7.8-24+2.6*sin(i*13.5+seed),
      3+5*(.5+.5*sin(i*7.1+seed))+(i%3===0?2:0),4+2*cos(i*2.73)])
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=j/rows,x=i*.65-29
      const t=1-u
      const s=x+1.63*sin(.79*x+seed)*t
      let ridge=1
      for(const [a,h,r] of peaks)ridge=max(ridge,h*max(0,1-(sqrt((s-a)**2+.23)-.48)/(r*1.83)))
      const buttress=sin(.94*s+seed)+.57*cos(1.77*s)+.216*sin(s*4.33+u*11)
      const path=id==='lake'?46:25
      const valley=1-.53*exp(-((s-path)**2)/32)
      const z=offset+back*t+buttress*(.6+2.7*t)+2.2*sin(.32*x+seed)+.35*sin(2*u+x)
      const y=(5+ridge*scale)*valley*(1-t**1.15)+.57*buttress-3.4*t
      p.push(x+sin(u*3+seed)*.54,y,z)
      const line=(.55+.053*sin(x*.79)+.117*buttress+.052*sin(2.7*x))
      const frost=low?0:Math.max(0,Math.min(1,(u-line)*5))*(cold?.97:.84)
      snow.push(frost)
      shade.push(.47+.47*u+.12*buttress)
      if(i&&j){
        const d=p.length/3-1,a=d-cols-2,b=a+1,c=d-1
        tri.push(a,b,c,c,b,d)
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(tri);g.computeVertexNormals()
    const stone=new T.Color(cold?0x7385a5:low?0x607b72:0x6a797e)
    const c=new T.Color(),ice=new T.Color(0xd9e6f3)
    // Cover the face in material bands. Each band samples precisely the
    // same grid so the toe of a drift never floats over its supporting rock.
    const bands=Array.from({length:5},()=>[])
    for(let i=0;i<tri.length;i+=3){
      const weight=(snow[tri[i]]+snow[tri[i+1]]+snow[tri[i+2]])/3
      bands[Math.round(4*weight)].push(tri[i],tri[i+1],tri[i+2])
    }
    for(const [n,indices] of bands.entries()){
      if(!indices.length)continue
      const map=new Map(),positions=[],normals=[],light=[]
      const index=indices.map(i=>{
        if(!map.has(i)){
          map.set(i,positions.length/3)
          positions.push(p[i*3],p[i*3+1],p[i*3+2])
          const attr=g.attributes.normal
          normals.push(attr.getX(i),attr.getY(i),attr.getZ(i))
          light.push(shade[i])
        }
        return map.get(i)
      })
      const geom=new T.BufferGeometry()
      geom.setAttribute('position',new T.Float32BufferAttribute(positions,3))
      geom.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geom.setIndex(index)
      k.piece(geom,c.copy(stone).lerp(ice,n/4).getHex(),0,0,0,1,1,1,undefined,6,i=>light[i])
    }
  }
  face(-19,11,cold?1.83:low?.79:1.46,8)
  face(-10.7,7.3,cold?.96:low?.51:.81,1.2)
}
