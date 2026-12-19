import * as T from 'three'
import {randomStream} from './scenery.mjs'
import {mobileProfile} from './render-budget.mjs'

// A flock uses a single surface, one instanced draw and the pausable
// scene clock. Positions are in world space after map projection.
const coast={
  village:[28,4.78,32.8,10,2.82],island:[28,5.12,34.7,8,3.34],
  tideflat:[18,3.61,25,8,3.94],wreck:[33,5.38,23,5.27,7.62],
  crescent:[12,3.61,29,6,3.4],twin:[32,4.1,31.6,7,3.63]
}
const flowerBeds={
  village:[[19,1.84,19.52],[30,1.98,11.18],[36,2.39,7.49]],
  forest:[[13,1.48,13],[26,1.66,12.7],[14,1.3,23.9],[35.5,1.16,14.8]],
  farm:[[9,1.75,12.3],[14,1.64,18.38],[21,1.5,15.86],[12,1.64,12.54]],
  river:[[21,1.93,5.77],[33.46,1.56,11.39],[23,1.18,20.92]],
  swamp:[[26,.87,10.2],[17,.84,12.15],[23,.9,16],[12,1.04,10]],
  lake:[[25,3.24,25],[19,2.95,23.6],[29,2.78,24.75]]
}
function flyer(gull){
  const positions=[],colors=[],joint=[],indices=[],color=new T.Color()
  function vertex(p,c,weight=0){
    const i=joint.push(weight)-1
    positions.push(...p);colors.push(...color.setHex(c).toArray())
    return i
  }
  // Lofts from the tail toward the head, with a separate tapered bill.
  const profile=gull?[
    [-.29,.045,.059,.012,0xa8bac2],[-.154,.002,.044,.039,0xdde7e7],
    [-.03,0,.076,.071,0xf1f6fc],[.095,.021,.058,.062,0xfffdf2],
    [.12,.065,.056,.051,0xffffff],[.179,.055,.032,.032,0xfffcf2],
    [.184,.051,.022,.017,0xffb134],[.254,.036,.003,.002,0xe28221]
  ]:[[-.088,.016,.009,.012,0x45373b],[0,0,.018,.018,0x49353a],[.079,.005,.01,.012,0x372d33]]
  const n=gull?8:4
  for(const [j,[z,y,w,h,c]] of profile.entries())for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n
    const p=vertex([w*Math.cos(a),y+h*Math.sin(a),z],c)
    if(j){
      const q=p+1-(i===n-1?n:0)
      indices.push(p-n,q-n,p,q-n,q,p)
    }
  }
  // Joint weights increase toward the wrist, then the primary feathers
  // fold downward again. Two contours form each butterfly wing.
  const rows=gull?[
    [.02,-.098,.082,.024,0xdde5ed],[.198,-.123,.104,.09,0xd7e1e7],
    [.308,-.116,.092,.135,0xa8bfcb],[.467,-.148,.009,.074,0x728997],
    [.533,-.163,-.076,.052,0x314258],[.579,-.189,-.182,.045,0x233749]
  ]:[
    [.008,-.038,.059,.007,0x773d25],[.065,-.087,.083,.047,0xfeab2e],
    [.092,-.07,.127,.054,0xffdb58],[.116,-.014,.116,.052,0x7a4533],
    [.126,.081,.112,.048,0x533432]
  ]
  for(const sign of [-1,1])for(const [j,[x,back,front,y,c]] of rows.entries()){
    const i=vertex([sign*x,y,back],c,1)
    vertex([sign*x,y+.019*(gull?1:.27),front],c,1)
    if(j)indices.push(i-2,i-1,i,i-1,i+1,i)
  }
  const g=new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('joint',new T.Float32BufferAttribute(joint,1))
  g.computeVertexNormals()
  return g
}
function flight(scene,clock,gull,locations,orbit){
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91})
  mat.customProgramCacheKey=()=>gull?'coast-flight':'flower-flight'
  mat.onBeforeCompile=s=>{
    s.uniforms.flightTime=clock
    s.uniforms.radii={value:new T.Vector2(...orbit)}
    s.vertexShader='attribute float joint; uniform float flightTime; uniform vec2 radii;\n'+s.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float seed=instanceMatrix[3].x*3.17+instanceMatrix[3].y;
        float a=flightTime*${gull?'.336':'1.32'}+seed;
        vec2 uv=vec2(cos(a),sin(a));
        vec2 tangent=normalize(vec2(-uv.y,uv.x)*radii);
        mat2 turn=mat2(tangent.y,-tangent.x,tangent.x,tangent.y);
        float flap=${gull?'.39*sin(11.8*flightTime+seed)*smoothstep(-.3,.7,sin(a*4.2))':'.41+.71*sin(flightTime*31.+seed)'};
        float angle=joint*sign(position.x)*flap+.21*sin(a*2.1);
        mat2 bank=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
        objectNormal.xy=bank*objectNormal.xy;
        objectNormal.xz=turn*objectNormal.xz;`)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed.xy=bank*transformed.xy;
        vec3 center=vec3(uv.x*radii.x,${gull?'.51*sin(a*3.12)+.173*cos(a*4.5)':'.187*cos(3.4*a)+.137*sin(5.3*a)'},uv.y*radii.y);
        transformed.xz=turn*transformed.xz;
        // Flying wildlife passes behind the near camera instead of filling
        // the lens or hiding a bite at a close fishing angle.
        float depth=-(modelViewMatrix*instanceMatrix*vec4(center,1.)).z;
        if(isPerspectiveMatrix(projectionMatrix))transformed*=smoothstep(${gull?'4.5,9.5':'1.1,2.4'},depth);
        transformed+=center;`)
  }
  const mesh=new T.InstancedMesh(flyer(gull),mat,locations.length)
  mesh.name=gull?'물가의 갈매기':'꽃밭의 나비'
  for(const [i,p] of locations.entries())mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(...p))
  mesh.computeBoundingSphere()
  mesh.boundingSphere.radius+=Math.max(...orbit)+.81
  scene.add(mesh)
}
function flurry(scene,clock){
  const rand=randomStream(532)
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{clock},
    vertexShader:`uniform float clock;varying vec2 uv0;varying float alpha;
      void main(){
        vec3 p=instanceMatrix[3].xyz;
        float t=fract(p.y-clock*(.064+.002*sin(p.z)));
        float a=p.x+clock*.81;
        p.xz+=vec2(1.1*sin(a)+3.8*(1.-t),.49*cos(a*.85));
        p.y=.74+10.6*t;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        alpha=smoothstep(.04,.26,t)*(1.-smoothstep(.71,1.,t))*.69*smoothstep(.37,1.62,-eye.z);
        eye.xy+=position.xy*(.072+.028*cos(p.x));
        uv0=position.xy*2.;gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`varying vec2 uv0;varying float alpha;
      void main(){gl_FragColor=vec4(.97,.983,1.,alpha*(1.-smoothstep(.04,1.,dot(uv0,uv0))));}`})
  const flakes=new T.InstancedMesh(new T.PlaneGeometry(),mat,mobileProfile?375:760)
  flakes.name='눈발'
  for(let i=0;i<flakes.count;i++)flakes.setMatrixAt(i,new T.Matrix4().makeTranslation(rand()*54-4,rand(),rand()*52))
  flakes.frustumCulled=false
  scene.add(flakes)
}
export function valleyAir(scene,id='village',clock){
  if(id==='summit')flurry(scene,clock)
  if(coast[id]){
    const [x,y,z,w,d]=coast[id]
    flight(scene,clock,true,[[x,y,z],[x+.32,y+.66,z+1],[x+1.78,y-.54,z-.84]],[w,d])
  }
  if(flowerBeds[id])flight(scene,clock,false,flowerBeds[id],[.87,.65])
}
