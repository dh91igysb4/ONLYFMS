import * as T from 'three'

// Reflected sky, point highlights and the colour of the deeper water.
// In the shallows we keep the same pigments as the field guide.
const hues={
  'moon-eoreumchi':[0xa4c2ff,0xffefa3,0x352664],
  'storm-kingfish':[0x59ceff,0xffd34a,0x111947],
  'glacier-king':[0x7ffaff,0xffea79,0x142969],
  'white-dragon': [0x7adeff,0xf6edff,0x163461],
  imugi:          [0x31efbf,0xffdd72,0x083841],
  'dragon-king':  [0xff9638,0xffdf88,0x231639],
  'fire-dragonfish':[0xff5326,0xffd257,0x402139],
  'rainbow-marlin':[0x6fbfff,0xff98f7,0x182f67],
  oarfish:        [0xff7682,0x94eeff,0x1d3355],
  'thousand-turtle':[0x5be9ac,0xffdf71,0x08353c],
  'golden-mandarin':[0xffad39,0xffef83,0x204153],
  'century-snakehead':[0xa0ee50,0xe9fb7e,0x113a35],
  'king-croaker': [0xff8e55,0xffe59d,0x2b3357],
  grouper:        [0xffaf5b,0x85f2eb,0x13384c],
  'silver-king-trout':[0x70c9ff,0xffe7b7,0x173257],
  'snowwhite-taimen':[0x59ddff,0xd3faff,0x214366],
}
export function regalia(info){
  if(info.rarity!=='legend'&&info.rarity!=='mythic')return null
  const [tint,flash,sea]=hues[info.id]
  return {tint:new T.Color(tint),flash:new T.Color(flash),sea:new T.Color(sea),mythic:info.rarity==='mythic'}
}

// Finish codes are per surface, packed into the same indexed mesh. Keep the
// game's hemisphere, shadows and key light. Approximate a curved reflector
// and a narrow strip of sky analytically instead of adding a cubemap.
export function enamel(material,profile,seconds){
  const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-enamel-v1'
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer)
    shader.uniforms.coatTime=seconds
    shader.uniforms.skyHue={value:profile.tint}
    shader.uniforms.crestHue={value:profile.flash}
    shader.vertexShader='attribute float finish; varying vec4 vCoat;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
        vCoat=vec4(position,finish);
        #include <project_vertex>`)
    shader.fragmentShader=`
      varying vec4 vCoat;
      uniform float coatTime;
      uniform vec3 skyHue,crestHue;
      float enamelClass(float id){return 1.0-smoothstep(.15,.86,abs(vCoat.a-id));}
    `+shader.fragmentShader
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        float gilt=enamelClass(1.),pearl=enamelClass(2.),silk=enamelClass(3.);
        float gem=enamelClass(4.),lumen=enamelClass(5.),ink=enamelClass(6.);
        float lamina=gilt+pearl;
        roughnessFactor=clamp(.399-.124*gilt-.079*pearl-.06*silk-.175*gem+.28*ink,.205,.8);
        metalnessFactor=.055+.58*gilt+.145*pearl+.074*gem;
      `)
      .replace('#include <opaque_fragment>',`
        vec3 look=geometryViewDir;
        vec3 r=reflect(-look,normal);
        float grazing=1.-clamp(dot(look,normal),0.,1.);
        float rim=grazing*grazing;
        // A warm curved strip with a dark horizon on polished edges.
        float band=r.y+.24*r.x-.14*sin(coatTime*1.37)+.13*vCoat.x;
        float strip=1.-smoothstep(.021,.154,abs(band-.32));
        float bounce=1.-smoothstep(.014,.08,abs(band+.58));
        float facets=pow(max(0.,dot(r,normalize(vec3(.45,.71,.55)))),12.);
        float gloss=strip*.75+bounce*.32+facets*.62;
        vec3 base=diffuseColor.rgb;
        vec3 prism=mix(skyHue,crestHue,.5+.5*sin(6.4*grazing+3.7*vCoat.x+vCoat.y*4.));
        outgoingLight+=gilt*base*(.18+.21*max(r.y,0.)+1.35*gloss);
        outgoingLight+=gloss*(.034+.065*lamina+.08*gem+.015*silk)*(1.-ink);
        outgoingLight+=prism*(.073*pearl+.082*silk+.15*gem)*(.09+grazing);
        outgoingLight+=mix(skyHue,vec3(1.),.35)*rim*(.18+.18*lamina+.044*silk)*(1.-ink);
        outgoingLight+=lumen*(base+.14*crestHue)*(.71+.28*sin(2.2*coatTime+vCoat.x*8.));
        float wave=fract(.222*coatTime+.32)*1.84-.92;
        float sparkle=1.-smoothstep(0.,.09,abs(vCoat.x+.32*vCoat.y-wave));
        outgoingLight+=sparkle*(.04+.63*gloss)*(.065+.8*lamina+.47*gem+.23*silk)*mix(crestHue,vec3(1.),.48);
        #include <opaque_fragment>`)
  }
}
