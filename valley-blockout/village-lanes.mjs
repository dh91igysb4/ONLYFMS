// Curves live in the road pigment, so a stair tread, bridge or building never
// moves. End tangents are horizontal where each run meets its landing.
const {abs,max,min}=Math
function hump(t){
  const a=max(0,1-t*t)
  return a*a
}
export function streetBend(x,z){
  if(z>6&&z<12)return -.36*hump((x-32.4)/5.5)*hump(max(0,abs(z-9)-1.3)/1.7)
  if(z>15&&z<22)return (.33*hump((x-18)/5.36)-.28*hump((x-33)/5.52))*hump(max(0,abs(z-18.5)-1.83)/1.6)
  return 0
}
// Convolve the *actual* road mask near junctions. The wider kernel at an
// inside corner fills in a fillet, while the outside corner loses its point.
// Taper before the ends of the stone bridge and the rigid landing courses.
export function laneCoverage(street,x,z){
  const u=x-.5,v=z-.5-streetBend(x,z)
  const a=street(u,v)
  if(z<6||z>21)return a
  const strength=max(hump((z-9.6)/3.1),hump((z-18.42)/2.38))
  if(!strength)return a
  const s=.76
  const diag=street(u-s,v-s)+street(u+s,v-s)+street(u-s,v+s)+street(u+s,v+s)
  const sides=street(u-s,v)+street(u+s,v)+street(u,v-s)+street(u,v+s)
  const total=diag+2*sides+4*a
  const blurred=total/16
  // Preserve both single-tile side lanes and the worn grass on the verge.
  const t=max(0,min(1,(blurred-.145)/.705))
  const rounded=t*t*(3-2*t)
  const coverage=a+(rounded-a)*strength
  if(x>35.75&&x<42.2&&z>7&&z<12&&street(38,9)>.95&&street(39,11)>.95){
    const blend=min(1,(x-35.75)/1.13,(12-z)*2)
    return coverage+(eastApproach(x,z)-coverage)*blend
  }
  return coverage
}

// The path from the oak tree to the east steps was three terrace tiles
// staggered sideways. Join its two tangents with a single swept curve.
const elbow=Array.from({length:19},(_,i)=>{
  const t=i/18,s=1-t
  return [s*s*35.7+(1-s*s)*39.5,9+t*t*3,1+.49*t*t+.261*Math.sin(Math.PI*t)]
})
function eastApproach(x,z){
  let d=10
  for(let i=1;i<elbow.length;i++){
    const [a,b,w]=elbow[i-1],[c,e,r]=elbow[i],u=c-a,v=e-b
    const t=min(1,max(0,((x-a)*u+(z-b)*v)/(u*u+v*v)))
    d=min(d,Math.hypot(x-a-u*t,z-b-v*t)-w-t*(r-w))
  }
  return min(1,max(0,.5-1.52*d))
}
