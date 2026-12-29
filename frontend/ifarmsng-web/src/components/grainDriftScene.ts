/**
 * Rice grains and leaves behind the home page, below the hero. They move from one
 * arrangement to the next as the visitor scrolls from section to section:
 *
 *   0 Who we are    falling loosely
 *   1 What we do    climbing in a spiral on each side
 *   2 How we work   a stream flowing from left to right, like the value chain
 *   3 Why iFarmsNG  a ring around the photo
 *   4 Our impact    heaped up in the bottom corners
 *   5 Partner       a turning globe in the space beside the text
 *   6 Contact       rice stalks standing on each side
 *   7 Footer        settled along its top edge
 */
import * as THREE from "three";
import { isSmallScreen, runScene, type SceneCallbacks } from "./sceneRunner";

const CAMERA_DISTANCE = 10;

/**
 * Opacity over the page content, for each arrangement. In the side margins it is always 1,
 * and so are the ring, the globe and the footer line where there is no text.
 */
const CONTENT_OPACITY = [0.16, 0.16, 0.5, 0.14, 0.2, 0.14, 0.14, 0.12];
const CONTENT_OPACITY_PHONE = [0.18, 0.18, 0.22, 0.14, 0.18, 0.22, 0.16, 0.12];

// Positions are worked out with the screen running from -1 to 1 in both directions.
const VERTEX = /* glsl */ `
  attribute vec4 iA,iB; // random numbers from 0 to 1
  uniform float uT,uStage,uScale; uniform vec2 uHalf,uMouse;
  uniform vec4 uRing; // centre and radius of the ring
  uniform vec3 uGlobe; // centre, and radius in scene units
  uniform float uFooter; // top edge of the footer
  varying vec3 vN; varying float vR; varying vec2 vP;

  vec3 arrange(int k){
    float phase=iB.x*6.2832,side=iA.x<.5?-1.:1.;
    if(k==0){
      float x=iA.y<.8?side*(.80+.26*iA.z):iA.z*2.-1.;
      return vec3(x+.03*sin(uT*.6+phase),1.2-2.4*fract(iB.y+uT*.022*(.5+iB.z)),iB.w*5.-3.5);
    }
    if(k==1){
      float y=2.4*fract(iB.y+uT*.018)-1.2,turn=y*5.+(iA.z<.5?0.:3.1416)+uT*.35;
      return vec3(side*(.93+.055*cos(turn)+.02*(iA.y-.5)),y,sin(turn)*.9);
    }
    if(k==2){
      float x=2.6*fract(iB.y+uT*.03*(.6+.6*iB.z))-1.3;
      return vec3(x,-.76+.13*sin(x*3.2+uT*.35)+(iA.z-.5)*(.16+.12*iA.y),iB.w*3.-2.);
    }
    if(k==3){
      float a=phase+uT*.1*(.7+.6*iB.z);
      vec2 r=uRing.zw*(1.+.09*(iA.z-.5));
      return vec3(uRing.x+cos(a)*r.x,uRing.y+sin(a)*r.y,sin(a*2.+iA.y)*.6);
    }
    if(k==4){
      float x=side*(1.08-.75*iA.y*iA.y);
      return vec3(x,-1.04+iB.y*.85*x*x,iB.w*2.-1.);
    }
    if(k==5){
      float y=iB.y*2.-1.,a=phase+uT*.16,r=sqrt(1.-y*y);
      vec3 ball=vec3(cos(a)*r,y,sin(a)*r)*uGlobe.z*(.97+.06*iA.z);
      return vec3(uGlobe.xy+ball.xy/uHalf,ball.z);
    }
    if(k==6){
      // Three stalks on each side; the grain hangs from the bending upper part.
      float stalk=floor(iA.z*2.99),t=iA.y,grain=(iB.z-.5)*.045*(1.-.5*t);
      float bend=(.05+.03*stalk)*t*t+.006*sin(uT*.9+stalk*2.+t*2.)*t;
      return vec3(side*(1.0-.055*stalk-bend)+grain,-1.1+(1.25+.28*stalk)*t-.22*t*t*t,stalk*.5-.5);
    }
    float x=iB.y*2.3-1.15;
    return vec3(x,uFooter+.012*sin(x*9.+uT*.3)+(iA.z-.5)*.055,iB.w-.5);
  }
  mat3 turn(vec3 axis,float a){
    axis=normalize(axis);float s=sin(a),c=cos(a),d=1.-c;
    return mat3(d*axis.x*axis.x+c,d*axis.x*axis.y+axis.z*s,d*axis.z*axis.x-axis.y*s,
                d*axis.x*axis.y-axis.z*s,d*axis.y*axis.y+c,d*axis.y*axis.z+axis.x*s,
                d*axis.z*axis.x+axis.y*s,d*axis.y*axis.z-axis.x*s,d*axis.z*axis.z+c);
  }
  void main(){
    int k=int(min(6.,floor(uStage)));
    // Each grain sets off at a slightly different moment.
    float m=smoothstep(0.,1.,clamp((uStage-float(k))*1.6-iA.w*.6,0.,1.));
    vec3 p=mix(arrange(k),arrange(k+1),m);
    vec2 away=(p.xy-uMouse)*uHalf;float l=length(away);
    p.xy+=away/(l+.001)*smoothstep(1.5,0.,l)*.6/uHalf;

    // Tumble while falling; lie flat in the stream and on the footer; point up on the stalks.
    float along=max(0.,1.-min(abs(uStage-2.),abs(uStage-7.)));
    float upright=max(0.,1.-abs(uStage-6.));
    mat3 r=turn(iA.yzw-.5+vec3(.01),mix(iB.z*6.2832+uT*(.25+.5*iB.w),(iB.z-.5)*1.1,along));
    r=r*(1.-upright)+turn(vec3(0.,0.,1.),1.57+(iB.z-.5)*1.5)*upright;
    vec3 q=r*position*uScale*(.7+.6*iA.z);
    vN=r*normal;vR=iB.w;
    vec4 clip=projectionMatrix*viewMatrix*vec4(p.xy*uHalf*(1.-p.z/${CAMERA_DISTANCE}.)+q.xy,p.z+q.z,1.);
    vP=clip.xy/clip.w;
    gl_Position=clip;
  }`;
const FRAGMENT = /* glsl */ `
  uniform vec3 uColor; uniform float uContent; uniform vec2 uMargin; // where the side margins start and are fully in
  uniform vec4 uPhoto,uRoom; // photo centre and half size; free space around it, and how solid the ring is
  uniform vec2 uOpen; // where the space beside the partner text starts, and how solid the globe is
  uniform vec3 uLine; // footer edge, half its clear height, and how solid the line is
  varying vec3 vN; varying float vR; varying vec2 vP;
  void main(){
    vec3 n=normalize(gl_FrontFacing?vN:-vN);
    float light=max(dot(n,normalize(vec3(.4,.8,.6))),0.);
    vec3 c=uColor*(.62+.16*vR+.42*light)+vec3(1.,.9,.6)*pow(light,12.)*.18;
    vec2 away=max(abs(vP-uPhoto.xy)-uPhoto.zw,0.)/uRoom.xy; // 0 at the photo, 1 where the text starts
    float nearPhoto=(1.-smoothstep(.75,1.,max(away.x,away.y)))*uRoom.z;
    float margin=smoothstep(uMargin.x,uMargin.y,abs(vP.x));
    float beside=smoothstep(uOpen.x,uOpen.x+.06,vP.x)*uOpen.y;
    float onLine=(1.-smoothstep(.7,1.,abs(vP.y-uLine.x)/uLine.y))*uLine.z;
    gl_FragColor=vec4(c,mix(uContent,1.,max(max(margin,nearPhoto),max(beside,onLine))));
  }`;

/** A grain of rice: a slim, pointed ellipsoid. */
function createGrain() {
  const grain = new THREE.SphereGeometry(1, 10, 8);
  grain.rotateZ(Math.PI / 2); // poles along x, so the ends come to a point
  grain.scale(0.15, 0.045, 0.045);
  grain.computeVertexNormals();
  return grain;
}

/** A leaf like the ones in the logo, slightly folded along the middle. */
function createLeaf() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.26, 0);
  shape.quadraticCurveTo(-0.05, 0.2, 0.26, 0);
  shape.quadraticCurveTo(-0.05, -0.2, -0.26, 0);
  const leaf = new THREE.ShapeGeometry(shape, 10);
  const points = leaf.attributes.position;
  for (let i = 0; i < points.count; i++) {
    points.setZ(i, Math.abs(points.getY(i)) * 0.5 - points.getX(i) ** 2 * 0.8);
  }
  leaf.computeVertexNormals();
  return leaf;
}

/** Runs behind the sections that follow `stage` in the page. Returns a function that cleans up. */
export function startGrainDrift(stage: HTMLElement, callbacks: SceneCallbacks) {
  THREE.ColorManagement.enabled = false; // before any colour is created
  const small = isSmallScreen();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 40);
  camera.position.z = CAMERA_DISTANCE;

  const OFF_SCREEN = 9;
  const uniforms = {
    uT: { value: 20 },
    uStage: { value: 0 },
    uScale: { value: small ? 0.75 : 1 },
    uContent: { value: 0 },
    uMargin: { value: new THREE.Vector2(0, 1) },
    uRing: { value: new THREE.Vector4(0, 0, 1, 1) },
    uPhoto: { value: new THREE.Vector4(0, 0, 1, 1) },
    uRoom: { value: new THREE.Vector4(1, 1, 0, 0) },
    uGlobe: { value: new THREE.Vector3(0, 0, 1) },
    uOpen: { value: new THREE.Vector2(1, 0) },
    uFooter: { value: -1 },
    uLine: { value: new THREE.Vector3(-1, 1, 0) },
    uHalf: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2(OFF_SCREEN, OFF_SCREEN) },
  };

  const addMany = (shape: THREE.BufferGeometry, color: string, count: number, side: THREE.Side) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = shape.index;
    for (const name in shape.attributes) geometry.setAttribute(name, shape.attributes[name]);
    for (const name of ["iA", "iB"]) {
      const values = Float32Array.from({ length: count * 4 }, Math.random);
      geometry.setAttribute(name, new THREE.InstancedBufferAttribute(values, 4));
    }
    geometry.instanceCount = count;
    const material = new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uColor: { value: new THREE.Color(color) } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      side,
      transparent: true,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false; // the shader places every copy
    scene.add(mesh);
  };
  addMany(createGrain(), "#e0aa3e", small ? 200 : 560, THREE.FrontSide);
  addMany(createLeaf(), "#2f9a55", small ? 16 : 46, THREE.DoubleSide);

  // How far each part after the first has come up the screen, added together.
  const page = stage.parentElement!;
  const parts = [...page.querySelectorAll<HTMLElement>("main > section:not(.field), .footer")];
  const getStage = () =>
    parts.slice(1).reduce((sum, part) => {
      const { top, height } = part.getBoundingClientRect();
      // The footer is short, so it has fully arrived once all of it is visible.
      const entered = (window.innerHeight - top) / Math.min(window.innerHeight, height);
      return sum + THREE.MathUtils.clamp(entered, 0, 1);
    }, 0);

  const content = page.querySelector<HTMLElement>(".container");
  const photo = page.querySelector<HTMLElement>(".why-photo");
  const partner = page.querySelector<HTMLElement>(".partnership");
  const footer = page.querySelector<HTMLElement>(".footer");
  let phone = false;

  let room = 0; // pixels between the photo and the text next to it

  /** Keeps the ring around the photo as the page scrolls. */
  function placeRing() {
    if (!photo) return;
    const { left, top, width, height } = photo.getBoundingClientRect();
    const [halfWidth, halfHeight] = [window.innerWidth / 2, window.innerHeight / 2];
    const x = (left + width / 2) / halfWidth - 1;
    const y = 1 - (top + height / 2) / halfHeight;
    const gap = room * 0.45;
    uniforms.uRing.value.set(x, y, (width / 2 + gap) / halfWidth, (height / 2 + gap) / halfHeight);
    uniforms.uPhoto.value.set(x, y, width / 2 / halfWidth, height / 2 / halfHeight);
    const solid = Math.max(0, 1 - Math.abs(current - 3));
    uniforms.uRoom.value.set(room / halfWidth, room / halfHeight, solid, 0);
  }

  let partnerTextEnd = 0; // right edge of the text, in pixels

  function measurePartnerText() {
    const range = document.createRange();
    partnerTextEnd = 0;
    for (const element of partner?.querySelectorAll("h2, .partnership-inner > p, .hero-actions > *") ?? []) {
      range.selectNodeContents(element);
      partnerTextEnd = Math.max(partnerTextEnd, range.getBoundingClientRect().right);
    }
  }

  /** Puts the globe in the space right of the text, or behind it if there is no space. */
  function placeGlobe() {
    if (!partner) return;
    const { top, height } = partner.getBoundingClientRect();
    const half = uniforms.uHalf.value;
    const start = (partnerTextEnd / window.innerWidth) * 2 - 1;
    const beside = start < 0.45;
    const x = beside ? (start + 1) / 2 - 0.02 : 0;
    const free = beside ? ((1 - start) / 2) * 0.82 : 0.85;
    const radius = Math.min(free * half.x, (height / window.innerHeight) * half.y * 0.8);
    uniforms.uGlobe.value.set(x, 1 - ((top + height / 2) / window.innerHeight) * 2, radius);
    uniforms.uOpen.value.set(start, beside ? Math.max(0, 1 - Math.abs(current - 5)) : 0);
  }

  /** Keeps the last arrangement on the top edge of the footer. */
  function placeFooterLine() {
    if (!footer) return;
    const y = 1 - (footer.getBoundingClientRect().top / window.innerHeight) * 2;
    uniforms.uFooter.value = y;
    uniforms.uLine.value.set(y, 100 / window.innerHeight, THREE.MathUtils.clamp(current - 6, 0, 1));
  }

  const mouse = new THREE.Vector2(OFF_SCREEN, OFF_SCREEN);
  let current = getStage();

  return runScene(stage, {
    ...callbacks,
    scene,
    camera,
    transparent: true,
    watch: parts,
    onResize(width, height) {
      const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAMERA_DISTANCE;
      uniforms.uHalf.value.set((halfHeight * width) / height, halfHeight);
      phone = width <= 720;
      measurePartnerText();
      if (photo) room = parseFloat(getComputedStyle(photo.parentElement!).columnGap) || 0;
      const edge = Math.min(0.96, (content?.clientWidth ?? width) / width);
      uniforms.uMargin.value.set(edge, edge + (1 - edge) * 0.6);
    },
    onPointer(x, y) {
      if (mouse.x === OFF_SCREEN) uniforms.uMouse.value.set(x, y);
      mouse.set(x, y);
    },
    onFrame(seconds, still) {
      if (still) {
        current = getStage();
      } else {
        const ease = 1 - Math.exp(-seconds * 5);
        uniforms.uT.value += seconds;
        current += (getStage() - current) * ease;
        uniforms.uMouse.value.lerp(mouse, ease);
      }
      uniforms.uStage.value = current;
      placeRing();
      placeGlobe();
      placeFooterLine();
      const opacity = phone ? CONTENT_OPACITY_PHONE : CONTENT_OPACITY;
      const i = Math.min(opacity.length - 2, Math.floor(current));
      uniforms.uContent.value = THREE.MathUtils.lerp(opacity[i], opacity[i + 1], current - i);
    },
  });
}
