import * as T from 'three'

// A single school is one instanced model. Forked tails, the peduncle and
// the thicker shoulders have their own contours in the exported mesh.
const school=[[.41,.59,.86],[.92,1.14,.71],[1.283,.34,.64],[1.621,.784,.89],
  [2.08,1.294,.832],[2.5,.756,1.05],[1.373,1.534,.61]]
function minnow(){
  const points=[],index=[]
  const rings=[
    [-.304,.099,.005],[-.217,.032,.009],[-.177,.024,.014],
    [-.062,.065,.022],[.055,.079,.031],[.135,.06,.025],[.2,.034,.017],[.22,.008,.005]
  ]
  for(const [i,[x,w,h]] of rings.entries()){
    for(let j=0;j<8;j++){
      const a=Math.PI*j*.25
      points.push(x+(i===0?.042*(1-Math.abs(Math.sin(a))):0),h*Math.cos(a),w*Math.sin(a))
      const u=i*8+j,v=i*8+(j+1)%8
      if(i)index.push(u-8,v-8,u,u,v-8,v)
    }
  }
  const last=(rings.length-1)*8
  for(let i=1;i<7;i++)index.push(0,i+1,i,last,last+i,last+i+1)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(index);g.computeVertexNormals()
  return g
}
const fish=minnow()
// Keep the same vertex count for every fin. The normal foliage helper
// changes tessellation at a size threshold, which would split a fish
// across two different animation anchors.
const fin=new T.OctahedronGeometry(1)
export function shoal(k){
  for(const [x,z,s] of school){
    k.piece(fish,0x075570,x,.047,z,s,s,s)
    for(const side of [-1,1]){
      k.piece(fin,0x236a7a,x+.006*s,.046,z+side*.066*s,.054*s,.007,.035*s)
      k.piece(fin,0x67c4c0,x+.038*s,.047+.023*s,z+side*.039*s,.098*s,.006,.012*s)
    }
  }
}
export function swimming(mesh,time){
  const geometry=mesh.geometry
  const positions=geometry.attributes.position
  const anchors=new T.BufferAttribute(new Float32Array(positions.count*3),3)
  // Identical indexed anatomy for each fish allows one rest anchor per
  // vertex, independent of the tessellation of the individual pieces.
  for(let i=0;i<positions.count;i++){
    const [x,z,s]=school[Math.floor(i*school.length/positions.count)]
    anchors.setXYZ(i,x,z,s)
  }
  geometry.setAttribute('school',anchors)
  geometry.computeBoundingSphere()
  geometry.boundingSphere.radius+=1.45
  const m=new T.ShaderMaterial({
    uniforms:{clock:time},transparent:true,depthWrite:false,vertexColors:true,
    vertexShader:`
      uniform float clock;
      attribute vec3 school;
      varying vec3 pigment;
      varying float submerged;
      void main(){
        float phase=dot(instanceMatrix[3].xz,vec2(2.17,1.51));
        float swim=.39*clock+phase+.69*school.x+.25*school.y;
        vec2 extent=vec2(1.07+.15*school.y,.46+.09*school.x);
        vec2 anchor=school.xy+extent*vec2(sin(swim),cos(swim));
        vec2 tangent=normalize(extent*vec2(cos(swim),-sin(swim)));
        float beat=sin(clock*8.6+school.x*5.9+phase);
        vec2 delta=position.xz-school.xy;
        delta.y+=beat*(.008+.072*smoothstep(.032,.289,-delta.x));
        vec2 point=anchor+mat2(tangent,vec2(-tangent.y,tangent.x))*delta;
        vec4 p=instanceMatrix*vec4(point.x,position.y,point.y,1.);
        p.y=.045+.35*(position.y-.047);
        gl_Position=projectionMatrix*modelViewMatrix*p;
        pigment=color;
        submerged=.37+.092*sin(1.76*swim)+.12*school.z;
      }`,
    fragmentShader:`
      varying vec3 pigment;
      varying float submerged;
      void main(){
        gl_FragColor=vec4(pigment,submerged);
        #include <colorspace_fragment>
      }`
  })
  mesh.material=m
}
