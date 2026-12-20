import * as T from 'three'
import {mkdirSync} from 'node:fs'
import {area} from './areas.mjs'
import {buildRegion,disposeRegion} from './region-world.mjs'
import {exits} from './travel.mjs'
import {portable,save,pack} from './model-export.mjs'

process.chdir(import.meta.dirname)
const dir='proof/ranges/source'
mkdirSync(dir,{recursive:true})
const plans={
  river:{mill:'강변 물레방아'},lake:{camp:'호숫가 야영지',falls:'산 호수 · 두 갈래 물보라'},
  summit:{lodge:'눈길 대피소',spring:'온천 물받이'},swamp:{watch:'늪지 관찰대'},
  island:{shelter:'야자 그늘막',arch:'석호 너머 · 파도가 뚫은 바위문'},
  tideflat:{rack:'해안 덕장'},wreck:{stern:'난파선 · 열린 선미'},hall:{tailor:'옷 가게'},
  hall2:{exhibit:'전시대'},home4:{bed:'침대'},crescent:{house:'내 집'},
  farm:{coop:'닭장',pump:'돌우물'}
}
const paths=[]
for(const [id,plan] of Object.entries(plans)){
  const w=area(id,true),copies=[]
  const {scene,player}=buildRegion(w,{value:0},exits(id,w),raw=>{
    for(const [key,name] of Object.entries(plan)){
      const m=raw.children.find(m=>m.name===name)
      if(!m)throw Error(id+' '+name)
      // Snapshot before packing the gameplay normals/colours or changing
      // levels of detail. Preserve child pivots (wheel and wind rotor).
      const root=m.clone()
      root.position.set(0,0,0)
      root.traverse(piece=>{
        if(!piece.isMesh)return
        const g=piece.geometry.clone()
        portable(g);piece.geometry=g
        piece.material=new T.MeshStandardMaterial({vertexColors:true,side:piece.material.side,
          roughness:piece.material.roughness??.79})
        piece.userData={source:id,unit:'tile'}
      })
      // Island rockwork and the cataract are continuous map geometry.
      // Give isolated exports a local pivot, with the arch facing the viewer.
      if(['falls','arch','stern'].includes(key)){
        const bounds=new T.Box3().setFromObject(root),pivot=bounds.getCenter(new T.Vector3())
        pivot.y=bounds.min.y
        root.geometry.translate(-pivot.x,-pivot.y,-pivot.z)
        root.userData.mapPivot=pivot.toArray()
        if(key==='arch')root.rotation.y=-Math.PI/2
      }
      copies.push([key,root])
    }
  })
  for(const [key,root] of copies)paths.push(await save(root,dir+'/'+key+'.glb'))
  disposeRegion(scene,player)
}
pack('proof/ranges/ranges-source.zip',paths)
