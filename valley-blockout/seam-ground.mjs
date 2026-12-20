// Match the north bridge and coastal path. The river channel and estuary
// already have matching banks in watershed.mjs.
import * as T from 'three'

const {smoothstep:step,lerp}=T.MathUtils
const mix=(a,b,t)=>lerp(a,b,t)
function sandbank(z){
  return .74-.33*step(z,16.5,19.2)-.41*step(z,25.25,26.35)
}
// Keep the bridge level. The approach climbs the last few metres on the
// river side, before it reaches the village's rigid wooden deck.
const rise=x=>1-step(Math.abs(x-25.5),3.5,8)
export function seamHeight(id,x,z,y){
  if(id==='swamp')return mix(y,.74,step(x,46.2,47.85))
  if(id==='river')return y+1.01*rise(x)*step(z,28.5,33.85)
  if(id==='village'){
    const north=mix(y,.74,(1-step(z,.16,3))*(1-rise(x)))
    return mix(sandbank(z),north,step(x,.15,2.5))
  }
  if(id==='tideflat')return mix(y,sandbank(z+4),step(x,45,47.9))
  return y
}

// Move a whole prop by the change at its foot. The original rigid geometry,
// interaction cells, ship, offshore rocks and tiers of steps stay intact.
export function gradeShore(scene,world,coast){
  const id=world.id??'village'
  if(!['village','tideflat','river','swamp'].includes(id))return
  const village=id==='village'
  const near=(x,z)=>{
    if(village)return x<2.5&&z<26.4||z<3
    if(id==='river')return z>28.5&&Math.abs(x-25.5)<8
    return id==='swamp'?x>46.2:x>45&&z<22.4
  }
  const shift=(x,z)=>{
    if(!near(x,z))return 0
    const tile=world.tiles[Math.max(0,Math.floor(z))]?.[Math.max(0,Math.min(47,Math.floor(x)))]
    if(tile==='surf'||tile==='deep'||tile==='shore')return 0
    const base=village?(z<12?1.75:tile==='sand'?.35:tile==='down'?.67:1):
      tile==='beach'?.52:tile==='moss'?.7:.74
    return seamHeight(id,x,z,base)-base
  }
  const {position:p,coast:beach,mask}=coast.geometry.attributes
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    if(!near(x,z))continue
    p.setY(i,seamHeight(id,x,z,p.getY(i)))
    // Roll the same foam line down both halves of the sandbank. Without
    // this the west surf starts almost a tile before the village water.
    if(village||id==='tideflat'){
      const along=village?z:z+4,shore=beach??mask
      if(along>23.5){
        const edge=step(along,25.24,26.31)
        const weight=1-step(Math.abs(village?x:x-48),.14,2.46)
        shore.setX(i,mix(shore.getX(i),edge,weight))
      }
    }
  }
  coast.geometry.computeVertexNormals()
  coast.geometry.computeBoundingBox()
  coast.geometry.computeBoundingSphere()
  const matrix=new T.Matrix4()
  const children=scene.children.flatMap(obj=>obj.isGroup&&!obj.userData.item&&!obj.position.lengthSq()?obj.children:[obj])
  for(const obj of children){
    if(obj===coast||obj.geometry===coast.geometry)continue
    if(obj.isInstancedMesh){
      for(let i=0;i<obj.count;i++){
        obj.getMatrixAt(i,matrix)
        const m=matrix.elements
        const dy=shift(m[12],m[14])
        if(!dy)continue
        m[13]+=dy
        obj.setMatrixAt(i,matrix)
      }
      obj.boundingSphere=null
    }else if(obj.userData.item){
      const a=obj.userData.item
      obj.position.y+=shift(a.x+a.w/2,a.z+a.d/2)
    }else if(obj.isMesh&&!obj.position.lengthSq()&&(obj.geometry.attributes.paint||obj.userData.terrain||obj===coast.userData.detail)){
      // Merged retaining walls, tufts and paving use world coordinates.
      const pos=obj.geometry.attributes.position
      let moved=false
      for(let i=0;i<pos.count;i++){
        const dy=shift(pos.getX(i),pos.getZ(i))
        if(dy){pos.setY(i,pos.getY(i)+dy);moved=true}
      }
      if(!moved)continue
      obj.geometry.computeVertexNormals()
      obj.geometry.computeBoundingBox()
      obj.geometry.boundingSphere=null
    }
  }
}

// Use local coordinates in both passes: the painter offsets the camera.
// Trim the extended apron only on edges covered by a resident neighbour.
// Fade dirt, leaf litter and sand into a common band of ground at the join.
export function sharedEdgeMaterial(bundle,limits,origin){
  const material=bundle.coast.material
  const compile=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'|valley-border'
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.walkLimits={value:limits}
    shader.uniforms.walkOrigin={value:origin}
    shader.vertexShader='uniform vec2 walkOrigin;varying vec2 walkPoint;\n'+shader.vertexShader
      .replace('sin(position.x*2.1','sin((position.x+walkOrigin.x)*2.1')
      .replace('sin(position.z*3.1','sin((position.z+walkOrigin.y)*3.1')
      .replace('#include <begin_vertex>',
      '#include <begin_vertex>\nwalkPoint=position.xz;')
    shader.fragmentShader='uniform vec4 walkLimits;uniform vec2 walkOrigin;varying vec2 walkPoint;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`
        #include <clipping_planes_fragment>
        vec4 borders=vec4(walkPoint-walkLimits.xy,walkLimits.zw-walkPoint);
        float bankDist=min(min(borders.x,borders.z),min(borders.y,borders.w));
        // Subpixel overlap closes the gap between differently sampled
        // swells, particularly in the shallow-angle view across the bay.
        if(bankDist<-.044)discard;
      `)
      // A tree shadow ends with its local shadow map. Blend toward the same
      // warm sky contribution under both canopies in the last half-tile.
      .replace('#include <opaque_fragment>',`
        if(bankDist<.8){
          float leaf=coastNoise((walkPoint+walkOrigin)*2.3);
          float sharedLight=.79+leaf*.3;
          #if NUM_DIR_LIGHTS > 0
            sharedLight*=clamp(directionalLights[0].color.r/3.4,.35,1.);
          #endif
          float blend=1.-smoothstep(0.,.36+.44*leaf,bankDist);
          outgoingLight=mix(outgoingLight,diffuseColor.rgb*sharedLight,.85*blend*(1.-wet));
        }
        #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        if(bankDist<1.66){
          vec2 sharedPoint=walkPoint+walkOrigin;
          float grain=coastNoise(sharedPoint*2.5);
          float speck=coastNoise(sharedPoint*12.);
          float pathDist=min(min(abs(sharedPoint.x-25.)+max(0.,abs(sharedPoint.y-34.)-2.),
                                abs(sharedPoint.x+46.45)+max(0.,abs(sharedPoint.y-38.)-2.)),
                             min(abs(sharedPoint.y-7.)+max(0.,abs(sharedPoint.x)-2.),
                                 abs(sharedPoint.y-11.5)+max(0.,abs(sharedPoint.x+48.)-2.)));
          float beach=smoothstep(48.,53.2,sharedPoint.y);
          float track=1.-smoothstep(.39,1.,pathDist+.29*(grain-.5));
          vec3 bed=mix(vec3(.29,.46,.112),vec3(.694,.436,.218),track);
          bed=mix(bed,vec3(.87,.617,.353),beach)*(.80+.24*grain+.15*speck);
          float soften=1.-smoothstep(.01,1.08+grain*.57,bankDist);
          if(wet>0.){
            vec3 eye=normalize((isOrthographic?vec3(0.,0.,1.):vViewPosition)*mat3(viewMatrix));
            vec3 ripple=waveNormal(sharedPoint,seasonTime,footprint,eye.y);
            float shelf=1.-smoothstep(59.8,65.,sharedPoint.y);
            vec3 sea=mix(tile_ocean,tile_shoal,.81*shelf);
            vec3 water=seaPaint(sharedPoint,edge,aa,footprint,sea,shelf,.89,eye,ripple);
            bed=mix(bed,water,wet);
            wave=normalize(mix(wave,ripple,soften));
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,bed,soften);
        }
      `)
  }
}
