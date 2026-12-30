import * as T from 'three'
import {mobileProfile} from './render-budget.mjs'
import {randomStream} from './scenery.mjs'

// Three intersecting stacks of sections through a light volume. Weight each
// stack by the sightline in local coordinates, so even looking straight up a
// shaft or walking inside one never reveals a single rotating billboard.
// Depth testing each section stops the light at furniture, rock and actors.
function sections(count){
  const position=[],axis=[],index=[]
  for(let i=0;i<3;i++)for(let j=0;j<count;j++){
    const base=position.length/3,t=(j+.5)*2/count-1
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      position.push(...(i===0?[t,u,v]:i===1?[v,t,u]:[u,v,t]))
      axis.push(i===0?1:0,i===1?1:0,i===2?1:0)
    }
    index.push(base,base+1,base+2,base,base+2,base+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('axis',new T.Float32BufferAttribute(axis,3))
  g.setIndex(index)
  return g
}

// Preserve the alpha channel used by the angler's visibility pass.
const additive={
  transparent:true,depthWrite:false,blending:T.CustomBlending,
  blendSrc:T.SrcAlphaFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor
}

export function shafts(scene,clock,beams,exposure={value:1}){
  if(!beams.length)return
  const layers=mobileProfile?4:7
  const mat=new T.ShaderMaterial({
    ...additive,side:T.DoubleSide,forceSinglePass:true,
    uniforms:{clock,exposure},
    vertexShader:`
      attribute vec3 axis;
      varying vec3 cell,tint;
      varying float seed;
      uniform float exposure;
      void main(){
        mat3 frame=mat3(instanceMatrix);
        vec3 centre=instanceMatrix[3].xyz;
        vec3 ray=isOrthographic?vec3(0.,0.,1.)*mat3(viewMatrix):cameraPosition-centre;
        vec3 view=vec3(dot(ray,cross(frame[1],frame[2])),dot(ray,cross(frame[2],frame[0])),dot(ray,cross(frame[0],frame[1])));
        vec3 weight=view*view;
        float share=dot(axis,weight)/max(.00001,dot(weight,vec3(1.)));
        cell=position;
        seed=centre.x*3.87+centre.z;
        tint=instanceColor*share*exposure/${layers}.;
        if(share<.01||exposure<.001)gl_Position=vec4(2.,2.,2.,1.);
        else gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 cell,tint;
      varying float seed;
      uniform float clock;
      void main(){
        float t=cell.z*.5+.5;
        vec2 pane=cell.xy/(.65+.35*t);
        float edge=1.-smoothstep(.43,1.,dot(pane,pane));
        float fade=smoothstep(0.,.115,t)*(1.-smoothstep(.43,1.,t));
        // Broad and fine streaks run parallel to the beam. A slow eddy
        // alters density, leaving the source fixed to its aperture.
        float u=cell.x*17.+seed;
        float eddy=sin(u*.41+clock*.41+cell.y*3.+t);
        float lobe=.78+.19*sin(u+eddy*.36)+.115*cos(1.73*u+.49*eddy);
        gl_FragColor=vec4(tint,edge*fade*lobe);
      }`
  })
  const mesh=new T.InstancedMesh(sections(layers),mat,beams.length)
  const rand=randomStream(9011),flecks=[]
  beams.forEach(({from,to,radius,vertical,color,strength},i)=>{
    const a=new T.Vector3(...from),b=new T.Vector3(...to)
    const [rx,ry]=radius
    const frame=new T.Matrix4().makeBasis(new T.Vector3(rx,0,0),vertical?new T.Vector3(0,0,ry):new T.Vector3(0,ry,0),
      b.clone().sub(a).multiplyScalar(.5))
    frame.setPosition(a.lerp(b,.5))
    mesh.setMatrixAt(i,frame)
    mesh.setColorAt(i,new T.Color(color).multiplyScalar(strength))
    for(let j=0;j<(mobileProfile?10:21);j++){
      const angle=rand()*Math.PI*2,r=Math.sqrt(rand())*.68
      const p=new T.Vector3(Math.cos(angle)*r,Math.sin(angle)*r,rand()*1.72-.84).applyMatrix4(frame)
      flecks.push([p,color,.017+.038*rand()])
    }
  })
  mesh.name='틈새 빛줄기'
  scene.add(mesh)

  const dust=new T.InstancedMesh(new T.PlaneGeometry(),new T.ShaderMaterial({
    ...additive,uniforms:{clock,exposure},
    vertexShader:`
      uniform float clock,exposure;
      varying vec2 v;
      varying vec3 tint;
      void main(){
        vec3 p=instanceMatrix[3].xyz;
        float seed=dot(p,vec3(5.1,67.4,2.29));
        float phase=seed+clock*(.37+.22*fract(seed));
        p+=vec3(.129*sin(phase),.156*cos(phase*1.4),.133*sin(.63*phase));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eye.xy+=position.xy*instanceMatrix[0].x;
        v=position.xy*2.;
        float fade=smoothstep(.35,1.44,-eye.z);
        tint=instanceColor*exposure*fade*(.48+.38*sin(phase*2.3));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 v;
      varying vec3 tint;
      void main(){
        float d=max(0.,1.-dot(v,v));
        gl_FragColor=vec4(tint,d*d*d);
      }`
  }),flecks.length)
  flecks.forEach(([p,c,r],i)=>{
    dust.setMatrixAt(i,new T.Matrix4().makeScale(r,r,r).setPosition(p))
    dust.setColorAt(i,new T.Color(c))
  })
  dust.computeBoundingSphere()
  dust.boundingSphere.radius+=.27
  dust.name='빛 속 먼지'
  scene.add(dust)
}
