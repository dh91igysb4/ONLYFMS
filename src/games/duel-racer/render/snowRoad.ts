// 노면의 눌린 깊이와 튀어 오른 눈을 한 높이장으로 만든다. 길을 따라가는 단위는 m.
// 눈 위에 남은 자국은 길의 곡률과 함께 휘고, 차선 하나마다 위치와 깊이가 조금씩 다르다.
export const PACKED_SNOW = /* glsl */ `
  vec2 road = vRoad.xy;
  float shoulder = vRoad.z - abs(road.x);
  float bank = 1.0 - smoothstep(0.0, 3.2, shoulder);
  float drift = texture2D(roadGrain, road * vec2(0.0026, 0.00085)).r - 0.5;
  float clumps = texture2D(roadGrain, road * vec2(0.020, 0.013)).r - 0.5;
  float crystals = texture2D(roadGrain, road * 0.148).r - 0.5;
  float grain = texture2D(roadGrain, road * 0.43).r - 0.5;
  float furrows = texture2D(roadGrain, road * vec2(0.128, 0.008)).r - 0.5;
  float sleet = texture2D(roadGrain, road * vec2(0.048, 0.002)).r - 0.5;

  // 가운데와 양쪽에 남은 타이어 자국. 단단한 바닥과 눈이 밀려난 턱 사이에 먼지가 쌓인다.
  float lane = floor(road.x / 4.7 + 0.5);
  float yaw = sin(road.y * 0.11 + lane * 2.1) * 0.16 + sin(road.y * 0.064 - lane) * 0.23;
  float offset = road.x - lane * 4.7 + yaw + 0.032 * clumps;
  float path = abs(abs(offset) - 0.81);
  float aa = min(length(vViewPosition) * 0.0015, 0.4);
  float imprint = 1.0 - smoothstep(0.08, 0.235 + aa, path + 0.05 * crystals);
  float lip = 1.0 - smoothstep(0.014, 0.116 + aa, abs(path - 0.245) + 0.07 * crystals);
  float wear = 1.0 - smoothstep(0.2, 0.94, path + 0.13 * clumps);
  float depth = (1.0 - smoothstep(0.1, 0.42, aa)) *
    (1.0 - 0.29 * abs(lane)) * clamp(1.08 + drift + 0.39 * sleet, 0.24, 1.0);
  float rut = imprint * depth;
  float compactSnow = wear * depth;
  float tread = abs(fract(road.y * 7.4 - path * 2.1) - 0.5);
  float treadMark = (1.0 - smoothstep(0.08, 0.26, tread)) * rut *
    (1.0 - smoothstep(0.016, 0.068, aa * max(1.0, length(vViewPosition) * 0.42)));

  // 긴 구간마다 표면이 얼어붙는다. 빙판은 눈 결이 옅고 반사가 길어진다.
  float ice = smoothstep(0.17, 0.4, drift + 0.145 * sleet + 0.072 * clumps) * (1.0 - bank);
  float lake = smoothstep(34.0, 47.0, road.y + drift * 6.0) * (1.0 - smoothstep(76.0, 86.0, road.y + drift * 8.0));
  ice = max(ice, lake * (1.0 - bank) * (0.85 + 0.3 * sleet));
  float powder = (1.0 - 0.9 * ice) * (1.0 - 0.68 * compactSnow);
  float relief = (0.035 + 0.105 * bank) * clumps + 0.005 * crystals + 0.0013 * grain;
  float height = relief * powder - 0.044 * rut - 0.02 * compactSnow + 0.023 * lip * depth
               + 0.0038 * furrows + 0.0028 * treadMark;
  normal = roadNormal(normal, height);

  vec3 snow = diffuseColor.rgb * vec3(1.14, 1.085, 1.045);
  snow *= (1.0 + 0.13 * drift + 0.095 * clumps + 0.13 * crystals + 0.105 * grain) * (1.0 - 0.24 * bank);
  snow *= 1.0 + 0.15 * lip * depth - 0.075 * treadMark;
  float dirt = clamp(0.39 * compactSnow + rut * (0.47 - 0.33 * furrows) + 0.14 * sleet, 0.0, 1.0);
  diffuseColor.rgb = mix(snow, vec3(0.34, 0.318, 0.325), dirt) * (1.0 - 0.39 * ice);

  // 눈이 밀려난 턱과 가루층에 퍼지는 푸른 간접광.
  totalEmissiveRadiance += vec3(0.084, 0.094, 0.12) * (0.51 + 0.49 * powder + 0.23 * lip * depth);
`

// Lambert가 그림자와 조명을 계산한 다음 직사광 부분에만 광택을 더한다.
export const SNOW_LIGHT = /* glsl */ `
  vec3 roadRay = reflect(-geometryViewDir, normal);
  float polish = 0.14 * compactSnow + 0.22 * rut + 0.60 * ice;
  float grazing = pow3(1.0 - saturate(dot(normal, geometryViewDir)));
  float glaze = ice * (0.34 + 0.66 * grazing);
  vec3 coldSky = mix(vec3(0.4, 0.51, 0.72), vec3(1.0, 0.85, 0.72), grazing);
  outgoingLight = mix(outgoingLight, coldSky, polish * (0.12 + 0.26 * grazing));
  #if NUM_DIR_LIGHTS > 0
    float shine = saturate(dot(roadRay, directionalLights[0].direction));
    float lobe = pow(shine, 17.0) * (0.16 + polish) + pow(shine, 108.0) * (0.24 + 3.0 * polish);
    float sparkle = smoothstep(0.31, 0.49, grain) * pow(shine, 4.0);
    outgoingLight += reflectedLight.directDiffuse * (lobe + sparkle * 1.8);
  #endif
`
