/**
 * The 3D rice field behind the top of the home page. One field is drawn with a few
 * thousand repeated blades; `getSeason` moves it from 0 (dawn) through 1 (planting)
 * and 2 (growing) to 3 (harvest). Loaded on demand because Three.js is large.
 */
import * as THREE from "three";

type Options = {
  /** Current point in the season, from 0 to 3. */
  getSeason: () => number;
  /** Called after the first frame is drawn. */
  onReady: () => void;
  /** Called if the device cannot show the scene smoothly; the scene has stopped. */
  onGiveUp: () => void;
};

const MIN_PIXEL_RATIO = 0.8;

// Shared by every shader.
const COMMON = /* glsl */ `
  uniform float uT,uGrow,uRipe; uniform vec3 uTop,uHor,uSunC,uSun,uMouse;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){return noise(p)*.5+noise(p*2.1)*.27+noise(p*4.3)*.15+noise(p*8.7)*.08;}
  vec3 soft(vec3 c){return c/max(1.,max(c.r,max(c.g,c.b)));}
  vec3 sky(vec3 d,float disc){
    float h=max(d.y,0.);
    vec3 c=mix(uHor,uTop,pow(smoothstep(0.,.5,h),.7));
    float s=max(dot(d,uSun),0.);
    float cl=smoothstep(.48,.78,fbm(vec2(d.x/(h+.12)*1.1+uT*.006,1.6/(h+.12))));
    c=mix(c,mix(uHor,vec3(1.),.35),cl*.42*smoothstep(.015,.12,h));
    c=soft(c+uSunC*(pow(s,60.)*.3+pow(s,7.)*.16));
    return mix(c,mix(uSunC,vec3(1.),.6),smoothstep(.9990,.9993,s)*disc);
  }
  vec3 haze(vec3 c,vec3 w){vec3 v=w-cameraPosition;float d=length(v);
    return mix(soft(c),soft(uHor+uSunC*pow(max(dot(v/d,uSun),0.),7.)*.16),1.-exp(-d*d*.0011));}
  vec2 wind(vec2 p){float g=noise(p*.16+vec2(-uT*.5,uT*.32));
    return vec2(.55,.28)*(g*1.25-.25)+.07*vec2(sin(uT*2.6+p.x*2.+p.y),cos(uT*2.2+p.y*2.3));}
  vec2 part(vec2 p){vec2 d=p-uMouse.xz;float l=length(d);return d/(l+.001)*smoothstep(1.7,0.,l)*.75;}
`;

const SKY_VERTEX = /* glsl */ `
  varying vec3 vD;
  void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const SKY_FRAGMENT = /* glsl */ `
  varying vec3 vD;
  void main(){gl_FragColor=vec4(sky(normalize(vD),1.),1.);}`;

const HILLS_VERTEX = /* glsl */ `
  varying float vH;
  void main(){vH=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const hillsFragment = (darkness: number, height: number) => /* glsl */ `
  varying float vH;
  void main(){
    vec3 c=mix(vec3(.07,.24,.17),vec3(.35,.33,.12),uRipe*.4);
    gl_FragColor=vec4(mix(uHor,c,${darkness.toFixed(2)}*smoothstep(-1.5,${(height * 0.8).toFixed(1)},vH)+.05),1.);
  }`;

// Water between the rows, drained to soil by harvest.
const GROUND_VERTEX = /* glsl */ `
  varying vec3 vW;
  void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const GROUND_FRAGMENT = /* glsl */ `
  varying vec3 vW;
  void main(){
    vec3 v=normalize(vW-cameraPosition);
    vec2 q=vW.xz*2.4;float e=.08,t=uT*.35;
    float a=noise(q+t),b=noise(q+vec2(e,0.)+t),c=noise(q+vec2(0.,e)+t);
    vec3 n=normalize(vec3((a-b)*.28,1.,(a-c)*.28));
    vec3 r=reflect(v,n);r.y=abs(r.y);
    float f=mix(.35,1.,pow(1.-max(dot(-v,n),0.),3.));
    vec3 wet=mix(vec3(.10,.17,.11),sky(r,0.),f);
    vec3 soil=mix(vec3(.23,.17,.08),vec3(.42,.31,.13),fbm(vW.xz*3.));
    vec3 g=mix(wet,soil,smoothstep(.15,.8,uRipe));
    vec3 crop=mix(vec3(.24,.50,.18),vec3(.80,.60,.19),uRipe);
    g=mix(g,crop,smoothstep(22.,42.,-vW.z)*mix(.45,1.,uGrow));
    gl_FragColor=vec4(haze(g,vW),1.);
  }`;

// iA = x, z, turn, random
const BLADE_VERTEX = /* glsl */ `
  attribute vec4 iA;varying float vY,vR;varying vec3 vW;
  void main(){
    float y=position.y,r=iA.w,far=smoothstep(4.,-30.,iA.y);
    float H=mix(.30,1.12,uGrow)*(.72+.45*r);
    float w=mix(.022,.034,uGrow)*(1.+far*2.6)*(1.-pow(y,2.2)*.93);
    float lean=(.16+.5*fract(r*7.3))*mix(.75,1.,uGrow)+uRipe*.12;
    float c=cos(iA.z),s=sin(iA.z);
    vec3 p=vec3(position.x*w,y*H*(1.-lean*lean*y*y*.35),lean*y*y*H);
    p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z);
    vec2 b=(wind(iA.xy)+part(iA.xy))*y*y*H*.62;
    p.xz+=b;p.y-=dot(b,b)*.45;
    p.xz+=iA.xy;vY=y;vR=r;vW=p;
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`;
const BLADE_FRAGMENT = /* glsl */ `
  varying float vY,vR;varying vec3 vW;
  void main(){
    vec3 young=mix(vec3(.30,.52,.14),vec3(.66,.86,.30),vY);
    vec3 full=mix(vec3(.05,.20,.08),vec3(.40,.60,.25),vY);
    vec3 ripe=mix(vec3(.34,.27,.08),vec3(.90,.70,.24),vY);
    vec3 c=mix(young,full,uGrow);
    c=mix(c,ripe,clamp(uRipe*1.35-vR*.4,0.,1.));
    c*=.82+.36*vR;
    vec3 v=normalize(vW-cameraPosition);
    c+=uSunC*c*pow(max(dot(v,uSun),0.),5.)*vY*.55;
    c*=mix(.45,1.,smoothstep(0.,.45,vY+(1.-uGrow)*.4));
    gl_FragColor=vec4(haze(c,vW),1.);
  }`;

const GRAIN_VERTEX = /* glsl */ `
  attribute vec4 iA;varying vec3 vN,vW;varying float vR;
  void main(){
    float on=smoothstep(.02,.45,uRipe),r=iA.w,H=mix(.30,1.12,uGrow)*(.86+.24*r);
    vec3 p=mix(vec3(.02,.72,0.),position,on);
    float y=clamp(p.y,0.,1.2);p*=H;
    float c=cos(iA.z),s=sin(iA.z);
    p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z);
    vec2 b=(wind(iA.xy)+part(iA.xy))*y*y*H*.66;
    p.xz+=b;p.y-=dot(b,b)*.45;p.xz+=iA.xy;
    vN=vec3(c*normal.x+s*normal.z,normal.y,-s*normal.x+c*normal.z);vW=p;vR=r;
    gl_Position=on<.01?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);
  }`;
const GRAIN_FRAGMENT = /* glsl */ `
  varying vec3 vN,vW;varying float vR;
  void main(){
    vec3 n=normalize(vN),c=mix(vec3(.62,.72,.26),vec3(.93,.68,.20),smoothstep(.2,.9,uRipe));
    c*=.72+.42*vR;
    float l=max(dot(n,normalize(uSun+vec3(0.,.6,.5))),0.);
    c=c*(.55+.6*l)+uSunC*c*pow(max(dot(normalize(vW-cameraPosition),uSun),0.),5.)*.7;
    gl_FragColor=vec4(haze(c,vW),1.);
  }`;

const color = (hex: string) => new THREE.Color(hex);
const vector = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Light, camera and crop for each point in the season. */
const createLooks = () => [
  { top: color("#0b3f42"), horizon: color("#f4b273"), sun: color("#ffca8a"), sunDirection: vector(0.3, 0.085, -1), position: vector(0, 0.95, 7.2), target: vector(0, 2.15, -8), grow: 0.12, ripe: 0 },
  { top: color("#17646b"), horizon: color("#cfe3bf"), sun: color("#fff0c4"), sunDirection: vector(0.42, 0.62, -1), position: vector(-1.6, 2.5, 4.6), target: vector(0.2, 1.35, -9), grow: 0.3, ripe: 0 },
  { top: color("#14606a"), horizon: color("#c4e0c2"), sun: color("#fff3cf"), sunDirection: vector(0.36, 0.66, -1), position: vector(1.1, 1.62, 1.8), target: vector(-0.6, 2.15, -10), grow: 1, ripe: 0 },
  { top: color("#2a5148"), horizon: color("#f3c070"), sun: color("#ffd084"), sunDirection: vector(0.26, 0.13, -1), position: vector(0, 1.5, -0.6), target: vector(0.3, 1.95, -12), grow: 1, ripe: 1 },
];

/** Seeds along a bending stem, as one small geometry to repeat. */
function createGrainHead(grains: number) {
  const curve = (t: number) => vector(0.02 + 0.34 * t * t, 0.82 + 0.42 * t - 0.4 * t * t, 0);
  const seed = new THREE.OctahedronGeometry(1, 0);
  const positions: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i < grains; i++) {
    const t = 0.3 + (0.7 * i) / (grains - 1);
    const angle = i * 2.4;
    const offset = vector(0, Math.cos(angle), Math.sin(angle)).multiplyScalar(0.026 * (1.15 - t * 0.5));
    const direction = curve(Math.min(1, t + 0.02)).sub(curve(t - 0.02)).normalize();
    direction.add(offset.clone().multiplyScalar(14)).normalize();
    const matrix = new THREE.Matrix4().compose(
      curve(t).add(offset),
      new THREE.Quaternion().setFromUnitVectors(vector(1, 0, 0), direction),
      vector(0.031, 0.0112, 0.0112),
    );
    const grain = seed.clone().applyMatrix4(matrix);
    positions.push(...grain.attributes.position.array);
    normals.push(...grain.attributes.normal.array);
  }
  const head = new THREE.BufferGeometry();
  head.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  head.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  return head;
}

/** Starts drawing into `stage` and returns a function that stops and cleans up. */
export function startRiceField(stage: HTMLElement, { getSeason, onReady, onGiveUp }: Options) {
  // The colours are mixed by hand in the shaders, so Three.js must not convert them.
  THREE.ColorManagement.enabled = false;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ antialias: !small, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, 1, 0.08, 400);
  const looks = createLooks();
  const uniforms = {
    uT: { value: 0 },
    uGrow: { value: 0 },
    uRipe: { value: 0 },
    uTop: { value: color("#000") },
    uHor: { value: color("#000") },
    uSunC: { value: color("#000") },
    uSun: { value: vector(0, 0, -1) },
    uMouse: { value: vector(0, 0, 99) },
  };
  const material = (vertex: string, fragment: string, extra?: THREE.ShaderMaterialParameters) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: COMMON + vertex, fragmentShader: COMMON + fragment, ...extra });

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(200, 40, 24),
    material(SKY_VERTEX, SKY_FRAGMENT, { side: THREE.BackSide, depthWrite: false }),
  );
  sky.renderOrder = -1;
  scene.add(sky);

  // Two rows of hills and a tree line: distance, height, roughness, darkness, seed.
  for (const [z, height, frequency, darkness, seed] of [
    [-95, 13, 0.09, 0.3, 4],
    [-72, 6.5, 0.16, 0.52, 19],
    [-54, 2.7, 0.75, 0.74, 41],
  ]) {
    const geometry = new THREE.PlaneGeometry(260, 1, 420, 1);
    const points = geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i);
      const n =
        Math.sin(x * frequency + seed) * 0.5 +
        Math.sin(x * frequency * 2.3 + seed * 2) * 0.28 +
        Math.sin(x * frequency * 6.1 + seed) * 0.1 +
        Math.sin(x * 0.071 + seed) * 0.55;
      points.setY(i, points.getY(i) > 0 ? height * (0.55 + n * 0.5) : -2);
    }
    const hills = new THREE.Mesh(geometry, material(HILLS_VERTEX, hillsFragment(darkness, height)));
    hills.position.z = z;
    scene.add(hills);
  }

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 120), material(GROUND_VERTEX, GROUND_FRAGMENT));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -48;
  scene.add(ground);

  // Repeatable randomness, so that the field looks the same on every visit.
  let state = 7;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;

  // Rice plants in straight rows, wider with distance.
  const plants: [x: number, z: number][] = [];
  const rowGap = small ? 0.52 : 0.44;
  const plantGap = small ? 0.5 : 0.4;
  for (let z = 7.5; z > -44; z -= plantGap * (z < -18 ? 1.5 : 1)) {
    const half = 4 + (8 - z) * (small ? 0.42 : 0.62);
    for (let row = -Math.floor(half / rowGap); row <= half / rowGap; row++) {
      plants.push([(row + 0.5) * rowGap + (random() - 0.5) * 0.08, z + (random() - 0.5) * 0.16]);
    }
  }

  const scatter = (shape: THREE.BufferGeometry, mat: THREE.Material, spread: number, countAt: (z: number) => number) => {
    const instances: number[] = [];
    for (const [x, z] of plants) {
      for (let i = countAt(z); i > 0; i--) {
        instances.push(x + (random() - 0.5) * spread, z + (random() - 0.5) * spread, random() * 6.283, random());
      }
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = shape.index;
    for (const name in shape.attributes) geometry.setAttribute(name, shape.attributes[name]);
    geometry.setAttribute("iA", new THREE.InstancedBufferAttribute(new Float32Array(instances), 4));
    geometry.instanceCount = instances.length / 4;
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.frustumCulled = false; // the shader moves every copy, so Three.js cannot tell what is visible
    scene.add(mesh);
  };

  const blade = new THREE.PlaneGeometry(1, 1, 1, 5);
  blade.translate(0, 0.5, 0);
  scatter(blade, material(BLADE_VERTEX, BLADE_FRAGMENT, { side: THREE.DoubleSide }), 0.07, (z) =>
    z > -5 ? 9 : z > -16 ? 5 : 3,
  );
  scatter(createGrainHead(small ? 14 : 22), material(GRAIN_VERTEX, GRAIN_FRAGMENT), 0.16, (z) =>
    z > -4 ? 2 : z > -13 ? 1 : z > -24 && random() < 0.45 ? 1 : 0,
  );

  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  function pose(season: number, mouseX: number, mouseY: number) {
    const i = Math.min(looks.length - 2, Math.floor(season));
    const [a, b] = [looks[i], looks[i + 1]];
    const mix = THREE.MathUtils.smoothstep(season - i, 0, 1);
    uniforms.uTop.value.copy(a.top).lerp(b.top, mix);
    uniforms.uHor.value.copy(a.horizon).lerp(b.horizon, mix);
    uniforms.uSunC.value.copy(a.sun).lerp(b.sun, mix);
    uniforms.uSun.value.copy(a.sunDirection).lerp(b.sunDirection, mix).normalize();
    uniforms.uGrow.value = THREE.MathUtils.lerp(a.grow, b.grow, mix);
    uniforms.uRipe.value = THREE.MathUtils.lerp(a.ripe, b.ripe, mix);
    position.copy(a.position).lerp(b.position, mix);
    target.copy(a.target).lerp(b.target, mix);
    camera.position.set(position.x + mouseX * 0.35, position.y - mouseY * 0.12, position.z);
    camera.lookAt(target.x + mouseX * 0.5, target.y, target.z);
    sky.position.copy(camera.position);
  }

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const FAR_AWAY = 99;
  const partGoal = vector(0, 0, FAR_AWAY);
  let season = getSeason();
  let needsDraw = true;
  let visible = true;
  let ready = false;
  let slowFrames = 0;
  let lastTime = 0;
  let frameId = 0;

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < height ? 58 : 46;
    camera.updateProjectionMatrix();
    needsDraw = true;
  }

  // The rice parts around the pointer.
  const raycaster = new THREE.Raycaster();
  const mousePlane = new THREE.Plane(vector(0, 1, 0), -0.5);
  const hit = new THREE.Vector3();
  function onPointerMove(event: PointerEvent) {
    if (reducedMotion.matches || !visible) return;
    mouse.targetX = (event.clientX / window.innerWidth) * 2 - 1;
    mouse.targetY = (event.clientY / window.innerHeight) * 2 - 1;
    raycaster.setFromCamera(new THREE.Vector2(mouse.targetX, -mouse.targetY), camera);
    if (raycaster.ray.intersectPlane(mousePlane, hit) && hit.distanceTo(camera.position) < 16) partGoal.copy(hit);
    else partGoal.set(0, 0, FAR_AWAY);
  }
  const onScroll = () => {
    needsDraw = true;
  };

  function frame(now: number) {
    frameId = requestAnimationFrame(frame);
    const elapsed = now - lastTime;
    lastTime = now;
    if (document.hidden || !visible) return;

    if (reducedMotion.matches) {
      if (!needsDraw) return;
      season = getSeason();
    } else {
      const seconds = Math.min(0.05, elapsed / 1000);
      const ease = 1 - Math.exp(-seconds * 5);
      uniforms.uT.value += seconds;
      season += (getSeason() - season) * ease;
      mouse.x += (mouse.targetX - mouse.x) * ease * 0.5;
      mouse.y += (mouse.targetY - mouse.y) * ease * 0.5;
      const part = uniforms.uMouse.value;
      if (part.z > 50 || partGoal.z > 50) part.copy(partGoal);
      else part.lerp(partGoal, ease);

      // Lower the resolution on a device that cannot keep up, then give up.
      slowFrames = elapsed > 30 && elapsed < 400 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 40) {
        slowFrames = 0;
        if (pixelRatio <= MIN_PIXEL_RATIO) {
          if (elapsed > 66) return giveUp();
        } else {
          pixelRatio = Math.max(MIN_PIXEL_RATIO, pixelRatio * 0.8);
          resize();
        }
      }
    }
    needsDraw = false;
    pose(season, mouse.x, mouse.y);
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      onReady();
    }
  }

  const resizeObserver = new ResizeObserver(resize);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    needsDraw = true;
  });

  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frameId);
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("pointermove", onPointerMove);
    renderer.domElement.removeEventListener("webglcontextlost", giveUp);
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  }
  function giveUp() {
    stop();
    onGiveUp();
  }

  resize();
  resizeObserver.observe(stage);
  visibilityObserver.observe(stage);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  renderer.domElement.addEventListener("webglcontextlost", giveUp);
  frameId = requestAnimationFrame(frame);
  return stop;
}
