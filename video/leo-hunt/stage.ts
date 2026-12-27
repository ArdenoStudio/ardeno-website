// The stage: a small WebGL 2 renderer for one dark hall. Up to five lamps, the first of which throws real shadows and shows its beam in the dust.
// It draws gift boxes, cushions (the felt mascots), solid lettering, cards, cloth and plain blocks. Colours are worked out in linear light.
import { createTarget, Program, type Target, type Uniforms } from '../film/gl';
import { measure } from '../film/type';
import { FACES, inflate, makeSheet, type Cushion, type Face, type Sheet } from './letters';

export const WIDTH = 1920, HEIGHT = 1080;
// Every moment is drawn at this part of the full size, each a fraction of a pixel to one side, and they are gathered at full size: together they
// know more than a full picture's worth of points, for a little over half the work.
let PART = 0.75;
export const setPart = (part: number) => { PART = part; };

// ---------------------------------------------------------------- where things are
// A pose is a thing's x, y and z axes, then its origin.
export type Pose = number[];
export type V3 = number[];
export const at = (x = 0, y = 0, z = 0, s = 1): Pose => [s, 0, 0, 0, s, 0, 0, 0, s, x, y, z];
export const mul = (a: Pose, b: Pose): Pose => {
  const o: number[] = [];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2] + (c === 3 ? a[9 + r] : 0));
  return o;
};
export const chain = (...list: Pose[]) => list.reduce(mul);
export const turn = (x = 0, y = 0, z = 0): Pose => {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  const Y = [cy, 0, -sy, 0, 1, 0, sy, 0, cy, 0, 0, 0], X = [1, 0, 0, 0, cx, sx, 0, -sx, cx, 0, 0, 0], Z = [cz, sz, 0, -sz, cz, 0, 0, 0, 1, 0, 0, 0];
  return mul(Y, mul(X, Z));
};
export const size = (x: number, y = x, z = x): Pose => [x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0];
export const pose = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): Pose => { const p = mul(turn(rx, ry, rz), size(s)); p[9] = x; p[10] = y; p[11] = z; return p; };
export const point = (a: Pose, p: V3): V3 => [0, 1, 2].map(r => a[r] * p[0] + a[3 + r] * p[1] + a[6 + r] * p[2] + a[9 + r]);
export const sub = (a: V3, b: V3) => a.map((v, i) => v - b[i]), add = (a: V3, b: V3) => a.map((v, i) => v + b[i]), scale = (a: V3, k: number) => a.map(v => v * k);
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3) => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
export const mix = (a: V3, b: V3, p: number) => a.map((v, i) => v + (b[i] - v) * p);

export type Colour = number[];
export const hex = (s: string): Colour => [1, 3, 5].map(i => { const v = parseInt(s.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

// ---------------------------------------------------------------- what is drawn
export interface Lamp { pos: V3; aim: V3; wide: number; soft?: number; colour: Colour; air?: number } // `wide` is half the beam's angle in degrees, `air` how much of the beam shows.
export interface World { lamps: Lamp[]; low: Colour; high: Colour; sparkle?: number; fog?: number[] } // Fog is a colour and how thick it is.
export type Wrap = 'red' | 'cream' | 'gold' | 'green';
export interface Gift { pose: Pose; wrap: Wrap; lift?: number; tilt?: number; glow?: number; dim?: number }
export interface Block { pose: Pose; colour: Colour; gloss?: number; metal?: number; fuzz?: number; glow?: number }
export interface Dot { p: V3; r: number; colour: Colour; a?: number; lit?: boolean; star?: number } // A round speck, or a star with points when `star` is above 0.
export interface Rect { pose: Pose; w: number; h: number; r: number; colour: Colour; alpha?: number; soft?: number }
export interface Written {
  size: number; face?: Face; tracking?: number; deep?: number; colour?: Colour; gloss?: number; metal?: number; glow?: number; align?: number; quiet?: boolean; // Quiet words throw no shadow.
  each?: (i: number, x: number, count: number) => Pose | null;
}
export interface Cloth { pose: Pose; w: number; h: number; colour: Colour; folds?: number; deep?: number; gather?: number; sway?: number; damask?: number; gloss?: number; hem?: number }

const GOLD = hex('#f0b54a');
const WRAPS: Record<Wrap, { paper: Colour; style: number; ribbon: Colour; silk: number }> = {
  red: { paper: hex('#7a0f22'), style: 1, ribbon: hex('#e0a53c'), silk: 1 }, cream: { paper: hex('#e9dcc4'), style: 0, ribbon: hex('#7d0a20'), silk: 0 },
  gold: { paper: hex('#f2b03a'), style: 2, ribbon: hex('#f3dcb8'), silk: 1 }, green: { paper: hex('#14532e'), style: 1, ribbon: hex('#e0a53c'), silk: 1 },
};

// ---------------------------------------------------------------- shaders
const LAMPS = 6;
const PLACE = /* glsl */ `
uniform mat4 uView; uniform vec3 uEye; uniform float uFloor;
// In a polished floor the room is seen a second time, upside down.
vec4 seen(vec3 p){ return uView*vec4(p.x, uFloor>-50.?2.*uFloor-p.y:p.y, p.z, 1.); }
vec3 eye(){ return vec3(uEye.x, uFloor>-50.?2.*uFloor-uEye.y:uEye.y, uEye.z); }
`;
const INSTANCE = /* glsl */ `
layout(location=2) in vec4 iX; layout(location=3) in vec4 iY; layout(location=4) in vec4 iZ; layout(location=5) in vec4 iT;
layout(location=6) in vec4 iU; layout(location=7) in vec4 iV; layout(location=8) in vec4 iC; layout(location=9) in vec4 iP;
vec3 place(vec3 p){ return iX.xyz*p.x+iY.xyz*p.y+iZ.xyz*p.z+iT.xyz; }
vec3 facing(vec3 n){ return normalize(iX.xyz*n.x/dot(iX.xyz,iX.xyz)+iY.xyz*n.y/dot(iY.xyz,iY.xyz)+iZ.xyz*n.z/dot(iZ.xyz,iZ.xyz)); }
`;
const LIGHT = /* glsl */ `
precision highp sampler2DShadow;
uniform float uPass, uLamps, uSparkle, uShadowOn; uniform vec4 uLP[${LAMPS}], uLD[${LAMPS}]; uniform vec3 uLC[${LAMPS}], uLow, uHigh; uniform vec4 uFog;
uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform sampler2D uDetail; uniform vec2 uSpin;
float shaded(vec3 p){
  if(uShadowOn<.5) return 1.;
  vec4 q=uShadowM*vec4(p,1.); if(q.w<=0.) return 1.; vec3 s=q.xyz/q.w*.5+.5; if(any(greaterThan(abs(s-.5),vec3(.5)))) return 1.;
  return texture(uShadow,s+vec3(uSpin*2.4/1024.,-.0006)); // One look; the moments of a frame look in different places, which makes the edge soft.
}
// How much of a lamp arrives: a soft round spot, a little brighter at its rim, as a torch is.
float arrives(int i, vec3 p, out vec3 l){
  vec3 d=uLP[i].xyz-p; float r2=dot(d,d); l=d*inversesqrt(r2);
  float c=dot(-l,uLD[i].xyz); if(c<=uLP[i].w) return 0.; float s=smoothstep(uLP[i].w,uLD[i].w,c);
  float rim=(c-uLP[i].w)/(1.-uLP[i].w);
  return s*(.72+.28*smoothstep(.55,.05,rim)+.55*smoothstep(.55,1.,rim))/(1.+r2*.004);
}
// What anything shiny sees: a dark room, a warm band of light above, and fairy lights all over.
vec3 around(vec3 d){
  vec3 c=mix(uLow,uHigh,smoothstep(-.8,.9,d.y))*1.1;
  vec2 g=vec2(atan(d.x,d.z)*3.2,d.y*5.5), i=floor(g), f=fract(g)-.5; float h=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453);
  c+=uSparkle*vec3(1.,.66,.30)*smoothstep(.22,.05,length(f-(vec2(h,fract(h*57.31))-.5)*.5))*step(.42,h)*2.6;
  return c+uSparkle*vec3(1.,.80,.55)*smoothstep(.22,.04,abs(d.y-.5))*smoothstep(-.5,.4,d.z)*.75;
}
vec3 surface(vec3 p, vec3 n, vec3 v, vec3 base, float gloss, float metal, float fuzz){
  float nv=clamp(dot(n,v),0.,1.), shin=exp2(2.+8.5*gloss), rim=fuzz*(1.-nv)*(1.-nv)*(1.-nv)*1.5;
  vec3 c=base*mix(uLow,uHigh,n.y*.5+.5)*(1.-metal*.6);
  for(int i=0;i<${LAMPS};i++){
    if(float(i)>=uLamps) break;
    vec3 l; float s=arrives(i,p,l); if(s<=0.) continue;
    if(i==0) s*=shaded(p+n*.035);
    float nl=dot(n,l), df=max(mix(nl,nl*.72+.28,fuzz),0.); vec3 h=normalize(l+v);
    float sp=nl>0.?pow(max(dot(n,h),0.),shin)*(shin+8.)*.035*min(nl*5.,1.):0.;
    c+=uLC[i]*s*(base*df*(1.-metal*.8)+mix(vec3(.05),base,metal)*sp*(.25+gloss)+base*rim*(.3+.7*max(nl,0.)));
  }
  float shine=smoothstep(.15,.8,max(gloss,metal));
  if(shine>.01){ float f0=mix(.04,.92,metal); c+=around(reflect(-v,n))*(f0+(1.-f0)*pow(1.-nv,5.)*gloss)*shine*mix(vec3(1.),base,metal); }
  return mix(uFog.rgb,c,exp(-uFog.a/gl_FragCoord.w));
}
`;

// ---- gift boxes: paper, then ribbon
const GIFT_VS = /* glsl */ `
layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNormal;
${PLACE}${INSTANCE}
out vec3 vP, vN, vL, vLn; out float vMat; flat out float vThread; flat out vec4 fU, fV, fC;
void main(){
  vec3 p=aPos.xyz, n=aNormal.xyz;
  if(aNormal.w>.5){ // The lid, with its bow, lifts and tips over its left edge.
    float a=iP.y, c=cos(a), s=sin(a); vec2 o=vec2(-.5,.62); vec2 q=p.xy-o; p.xy=o+vec2(c*q.x-s*q.y,s*q.x+c*q.y)+vec2(0.,iP.x); n.xy=vec2(c*n.x-s*n.y,s*n.x+c*n.y);
  }
  vThread=1.-.85*smoothstep(5.,7.,distance(place(vec3(1.,0.,0.)),place(vec3(0.)))); // On an enormous box the threads would be as thick as rope.
  vL=aPos.xyz; vLn=aNormal.xyz; vMat=aPos.w; vP=place(p); vN=facing(n); fU=iU; fV=iV; fC=iC;
  gl_Position=seen(vP);
}`;
const GIFT_FS = /* glsl */ `
in vec3 vP, vN, vL, vLn; in float vMat; flat in float vThread; flat in vec4 fU, fV, fC; uniform sampler2D uSkin; out vec4 o;
${PLACE}${LIGHT}
void main(){
  if(uPass>.5){ o=vec4(1.); return; }
  vec3 v=normalize(eye()-vP), n=normalize(vN); if(dot(n,v)<0.) n=-n;
  vec3 a=abs(vLn); vec2 uv=a.y>a.x&&a.y>a.z?vL.xz:a.x>a.z?vL.zy:vL.xy;
  vec4 d=texture(uDetail,uv*(fU.w>1.5?2.1:1.45)+fC.w);
  vec3 c; 
  if(vMat>.5){ // Ribbon: satin, or velvet.
    float along=(texture(uDetail,uv*vec2(5.,.6)).b-.5)*vThread;
    c=surface(vP,normalize(n+along*.018),v,fV.rgb*(.92+.3*along),mix(.12,.56,fV.w),fV.w*.75,1.-fV.w);
  } else if(fU.w>1.5) c=surface(vP,normalize(n+vec3(d.r-.5,d.g-.5,d.r-d.g)*.42),v,fU.rgb,.62,.82,0.);
  else if(fU.w>.5) c=surface(vP,n,v,fU.rgb*mix(.62,1.25,d.a),mix(.18,.52,d.a),0.,.35);
  else c=surface(vP,normalize(n+vec3(d.r-.5,d.g-.5,0.)*.05),v,fU.rgb*(.95+.1*d.b),.30,0.,.05);
  float ao=smoothstep(-.25,.35,vL.y); c*=mix(.55,1.,ao);
  o=vec4(c+fC.rgb,1.);
}`;

// ---- blocks: anything plain, from a plinth to a scrap of confetti
const BLOCK_VS = /* glsl */ `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal;
${PLACE}${INSTANCE}
out vec3 vP, vN; flat out vec4 fU, fV;
void main(){ vP=place(aPos); vN=facing(aNormal); fU=iU; fV=iV; gl_Position=seen(vP); }`;
const BLOCK_FS = /* glsl */ `
in vec3 vP, vN; flat in vec4 fU, fV; out vec4 o;
${PLACE}${LIGHT}
void main(){
  if(uPass>.5){ o=vec4(1.); return; }
  vec3 v=normalize(eye()-vP), n=normalize(vN);
  float b=fV.y>.3?texture(uDetail,(vP.xy+vP.z)*.7).b:.5;
  o=vec4(surface(vP,n,v,fU.rgb*(.8+.4*b),fV.x,fU.w,fV.y)+fU.rgb*fV.z,1.);
}`;

// ---- cushions: a picture of a felt ornament, blown up
const PUFF_VS = /* glsl */ `
layout(location=0) in vec3 aGrid; // across, down, and which side
uniform mat4 uPose; uniform sampler2D uSkin; uniform float uThick;
${PLACE}
out vec3 vP; out vec2 vUv; out float vSide;
void main(){
  float h=textureLod(uSkin,aGrid.xy,0.).z; vec3 p=vec3(aGrid.x-.5,.5-aGrid.y,aGrid.z*h*uThick);
  vUv=aGrid.xy; vSide=aGrid.z; vP=(uPose*vec4(p,1.)).xyz; gl_Position=seen(vP);
  if(dot(normalize(uPose[2].xyz)*aGrid.z,normalize(eye()-uPose[3].xyz))<-.4) gl_Position=vec4(0.,0.,2.,1.); // The side that is turned away cannot be seen.
}`;
const PUFF_FS = /* glsl */ `
in vec3 vP; in vec2 vUv; in float vSide; uniform mat4 uPose; uniform sampler2D uPic, uSkin; uniform vec3 uGlow; uniform float uFelt; out vec4 o;
${PLACE}${LIGHT}
void main(){
  vec4 t=texture(uPic,vUv); if(t.a<.45) discard;
  if(uPass>.5){ o=vec4(1.); return; }
  vec4 k=texture(uSkin,vUv); vec2 e=vec2(1.3/512.,0.); const vec3 L=vec3(.3,.6,.1);
  vec3 c=t.rgb/max(t.a,.01);
  vec2 bump=vec2(dot(texture(uPic,vUv-e.xy).rgb-texture(uPic,vUv+e.xy).rgb,L),dot(texture(uPic,vUv+e.yx).rgb-texture(uPic,vUv-e.yx).rgb,L));
  vec4 d=texture(uDetail,vUv*7.);
  if(vSide<0.){ c=mix(textureLod(uPic,vUv,5.).rgb,c,.25)*.8; bump=vec2(0.); } // The back is plain felt in the same colours.
  vec3 n=normalize(vec3(k.xy*1.25+(bump*1.5+(d.rg-.5)*.24)*vec2(1.,-1.)*vec2(1.,-1.),max(sqrt(max(1.-dot(k.xy,k.xy),0.)),.12)*vSide));
  n=normalize(mat3(uPose)*n); vec3 v=normalize(eye()-vP);
  c*=.86+.28*d.b;
  o=vec4(surface(vP,n,v,c,mix(.45,.12,uFelt),0.,uFelt)+c*uGlow,1.);
}`;

// ---- letters: a ray goes through each letter's box until it meets the metal
const TEXT_VS = /* glsl */ `
layout(location=0) in vec3 aCorner;
${PLACE}${INSTANCE}
out vec3 vO, vD; out vec3 vP; flat out vec4 fU, fV, fC, fP; flat out vec3 fX, fY, fZ, fT;
void main(){
  vec3 half_=vec3(iV.xy,iV.z)*.5, p=aCorner*2.*half_; vP=place(p);
  vec3 e=eye(), q=e-iT.xyz; // Into the letter's own space.
  vec3 k=vec3(1./dot(iX.xyz,iX.xyz),1./dot(iY.xyz,iY.xyz),1./dot(iZ.xyz,iZ.xyz));
  vO=vec3(dot(q,iX.xyz),dot(q,iY.xyz),dot(q,iZ.xyz))*k; vD=p-vO;
  fU=iU; fV=iV; fC=iC; fP=iP; fX=iX.xyz; fY=iY.xyz; fZ=iZ.xyz; fT=iT.xyz;
  gl_Position=seen(vP);
}`;
const TEXT_FS = /* glsl */ `
in vec3 vO, vD, vP; flat in vec4 fU, fV, fC, fP; flat in vec3 fX, fY, fZ, fT; uniform sampler2D uSheet; out vec4 o;
${PLACE}${LIGHT}
const float R=.016;
float flat_(vec2 p){ vec2 uv=fU.xy+fU.zw*clamp(vec2(p.x/fV.x+.5,.5-p.y/fV.y),.004,.996); return -texture(uSheet,uv).r; }
float solid(vec3 p){ vec2 q=vec2(flat_(p.xy)+R,abs(p.z)-fV.z*.5+R); return min(max(q.x,q.y),0.)+length(max(q,0.))-R; }
void main(){
  vec3 d=normalize(vD), h=vec3(fV.xy,fV.z)*.5, a=(-h-vO)/d, b=(h-vO)/d, lo=min(a,b), hi=max(a,b);
  float t=max(max(lo.x,lo.y),max(lo.z,0.))+.0005, end=min(hi.x,min(hi.y,hi.z)), s=1.;
  for(int i=0;i<30;i++){ s=solid(vO+d*t); if(s<.0015||t>end) break; t+=max(s*.94,.002); }
  if(s>.006) discard;
  vec3 p=vO+d*t, w=fX*p.x+fY*p.y+fZ*p.z+fT; vec4 c=seen(w); gl_FragDepth=c.z/c.w*.5+.5;
  if(uPass>.5){ o=vec4(1.); return; }
  const vec2 e=vec2(.006,0.); float g=flat_(p.xy); vec2 slope=vec2(flat_(p.xy+e.xy)-flat_(p.xy-e.xy),flat_(p.xy+e.yx)-flat_(p.xy-e.yx));
  slope/=max(length(slope),1e-4);
  float side=clamp((g+R*2.2)/(R*2.2),0.,1.), front=clamp((abs(p.z)-fV.z*.5+R)/R,0.,1.);
  vec3 n=normalize(vec3(slope*mix(side,1.,1.-front),front*sign(p.z)*(1.-side*side*.75)+1e-3));
  vec4 q=texture(uDetail,p.xy*.9+fP.w); n=normalize(n+vec3(q.r-.5,q.g-.5,0.)*.10*fP.y);
  n=normalize(fX*n.x+fY*n.y+fZ*n.z);
  vec3 v=normalize(eye()-w);
  o=vec4(surface(w,n,v,fC.rgb,fP.x,fP.y,fP.z>9.?1.:0.)+fC.rgb*(fP.z>9.?0.:fP.z),1.);
}`;

// ---- cards: pictures on paper, the sign, the garland
const CARD_VS = /* glsl */ `
layout(location=0) in vec2 aGrid; uniform mat4 uPose; uniform vec4 uUv; uniform vec4 uShape; // width, height, curl, -
${PLACE}
out vec3 vP, vN; out vec2 vUv;
void main(){
  vec2 q=aGrid-.5; vec3 p=vec3(q.x*uShape.x,-q.y*uShape.y,uShape.z*(q.x*q.x-.1)*uShape.x);
  vN=normalize(mat3(uPose)*vec3(-uShape.z*2.*q.x,0.,1.)); vUv=uUv.xy+aGrid*uUv.zw; vP=(uPose*vec4(p,1.)).xyz; gl_Position=seen(vP);
}`;
const CARD_FS = /* glsl */ `
in vec3 vP, vN; in vec2 vUv; uniform sampler2D uPic; uniform float uKind, uAlpha, uTime, uDim; uniform vec3 uGlow; out vec4 o;
${PLACE}${LIGHT}
void main(){
  vec4 t=texture(uPic,vUv); float a=t.a*uAlpha; vec3 c=t.rgb*uDim;
  if(uPass>.5){ if(a<.5) discard; o=vec4(1.); return; }
  if(a<.004) discard;
  vec3 v=normalize(eye()-vP), n=normalize(vN); if(dot(n,v)<0.){ n=-n; if(uKind<.5) c=mix(c,vec3(.80,.72,.58),.92); }
  if(uKind<.5) o=vec4(surface(vP,n,v,c,.22,0.,.12)+c*uGlow,1.);
  else if(uKind<1.5){ // The sign: glitter, so each grain catches the light from its own angle.
    vec4 d=texture(uDetail,vP.xy*2.3); vec3 g=normalize(n+vec3(d.r-.5,d.g-.5,0.)*1.5);
    vec3 s=surface(vP,g,v,c*1.1,.55,.6,.2); float tw=pow(texture(uDetail,vP.xy*1.1+vec2(uTime*.013,uTime*.007)).b,6.);
    o=vec4(s+c*uGlow*(1.+5.*tw),1.);
  } else { float bulb=smoothstep(.55,.95,c.r)*smoothstep(.10,.35,c.r-c.b); o=vec4(surface(vP,normalize(n+vec3(0.,.4*(c.g-c.r),0.)),v,c,.2,0.,.5)+c*c*bulb*uGlow,1.); }
  o=vec4(o.rgb*a,a);
}`;

// ---- cloth: curtains, and the velvet on the walls and the floor
const CLOTH_VS = /* glsl */ `
layout(location=0) in vec2 aGrid; uniform mat4 uPose; uniform vec4 uShape, uFold; // w, h, depth of folds, how many; gather, sway, time, hem
${PLACE}
out vec3 vP, vN; out vec2 vUv;
vec3 hang(vec2 q){
  float g=uFold.x, x=q.x*uShape.x, a=q.x*uShape.w*6.2832+sin(q.y*3.+q.x*9.)*.35*uFold.y+uFold.y*sin(uFold.z*2.+q.x*5.)*.3*q.y;
  float deep=uShape.z*(1.+g*1.6)*(.55+.45*q.y);
  float z=(sin(a)+.32*sin(a*2.13+1.3)+.18*sin(a*.47))*deep;
  return vec3(x*(1.-g)+cos(a)*deep*.35,-q.y*uShape.y,z);
}
void main(){
  vec3 p=hang(aGrid), n=vec3(0.,0.,1.);
  if(uShape.z>0.){ const float e=.0012; vec3 a=hang(aGrid+vec2(e,0.))-hang(aGrid-vec2(e,0.)), b=hang(aGrid+vec2(0.,.01))-hang(aGrid-vec2(0.,.01)); n=normalize(cross(b,a)); if(n.z<0.) n=-n; }
  vUv=aGrid*uShape.xy; vN=normalize(mat3(uPose)*n); vP=(uPose*vec4(p,1.)).xyz; gl_Position=seen(vP);
}`;
const CLOTH_FS = /* glsl */ `
in vec3 vP, vN; in vec2 vUv; uniform vec4 uShape, uFold; uniform vec3 uColour; uniform float uDamask, uGloss, uAlpha; out vec4 o;
${PLACE}${LIGHT}
void main(){
  if(uPass>.5){ o=vec4(1.); return; }
  vec3 v=normalize(eye()-vP), n=normalize(vN); if(dot(n,v)<0.) n=-n;
  vec4 d=texture(uDetail,vUv*.21), f=texture(uDetail,vUv*1.7);
  vec3 c=uColour*(.80+.4*f.b)*mix(1.,mix(.70,1.5,d.a),uDamask); float gloss=uGloss, metal=0.;
  float hem=uFold.w>0.?smoothstep(uFold.w,uFold.w-.03,abs(uShape.y-vUv.y-uFold.w*1.5)):0.; // A gold band along the bottom.
  c=mix(c,vec3(.85,.52,.14),hem); metal=hem*.8; gloss=mix(gloss,.5,hem);
  n=normalize(n+vec3(f.r-.5,f.g-.5,0.)*.16*(1.-uGloss));
  o=vec4(surface(vP,n,v,c,gloss,metal,(1.-hem)*(1.-uGloss))*uAlpha,uAlpha);
}`;

// ---- specks and flat marks
const DOT_VS = /* glsl */ `
layout(location=0) in vec2 aCorner; ${PLACE}${INSTANCE}
uniform vec3 uAcross, uUp; out vec2 vC; out vec4 vCol; flat out float fStar; flat out vec3 fP; flat out float fLit;
void main(){ vC=aCorner*2.; fP=iT.xyz; vec3 p=iT.xyz+(uAcross*aCorner.x+uUp*aCorner.y)*2.*iT.w; vCol=iC; fStar=iP.x; fLit=iP.y; gl_Position=seen(p); }`;
const DOT_FS = /* glsl */ `
in vec2 vC; in vec4 vCol; flat in float fStar; flat in vec3 fP; flat in float fLit; out vec4 o;
${PLACE}${LIGHT}
void main(){
  float r=length(vC), a=fStar>0.?exp(-r*r*18.)*1.4+max(0.,1.-r)*(.018/(abs(vC.x)+.03)*.018/(abs(vC.y)+.03))*9.:exp(-r*r*5.)-.0067;
  if(a<.003) discard; vec3 c=vCol.rgb;
  if(fLit>.5){ vec3 l, s=vec3(0.); for(int i=0;i<${LAMPS};i++){ if(float(i)>=uLamps) break; float k=arrives(i,fP,l); if(i==0&&k>0.) k*=shaded(fP); s+=uLC[i]*k; } c*=s*.7+uHigh*.8; }
  o=vec4(c*a*vCol.a,0.);
}`;
const RECT_VS = /* glsl */ `
layout(location=0) in vec2 aCorner; ${PLACE}${INSTANCE}
out vec2 vC; flat out vec4 fV, fC;
void main(){ vec2 s=iV.xy+iV.w*2.; vC=aCorner*s; fV=iV; fC=iC; gl_Position=seen(place(vec3(vC,0.))); }`;
const RECT_FS = /* glsl */ `
in vec2 vC; flat in vec4 fV, fC; out vec4 o;
void main(){ vec2 q=abs(vC)-fV.xy*.5+fV.z; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-fV.z, w=max(fwidth(d),fV.w); float a=smoothstep(w*.5,-w*.5,d)*fC.a; if(a<.003) discard; o=vec4(fC.rgb*a,a); }`;

// ---- the beam itself: how much lit dust a ray of sight goes through before it meets something
const FULL_VS = `layout(location=0) in vec2 aCorner; out vec2 vUv; void main(){ vUv=aCorner+.5; gl_Position=vec4(aCorner*2.,0.,1.); }`;
const BEAM_FS = /* glsl */ `
in vec2 vUv; uniform sampler2D uDepth; uniform vec3 uEye, uAcross, uUp, uAhead; uniform float uNear, uFar, uShift, uTime, uAir[${LAMPS}]; out vec4 o;
${LIGHT}
void main(){
  vec2 q=vUv*2.-1.; vec3 d=uAhead+uAcross*q.x+uUp*q.y; float per=length(d);
  float z=texture(uDepth,vUv).r, far=min(uNear*uFar/(uFar-z*(uFar-uNear)),40.);
  const int N=9; float go=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uShift);
  vec3 sum=vec3(0.);
  for(int k=0;k<N;k++){
    float t=far*pow((float(k)+go)/float(N),1.35), dt=far*1.35*pow((float(k)+go)/float(N),.35)/float(N); vec3 p=uEye+d*t, l;
    float dust=.55+.9*texture(uDetail,p.xy*.055+vec2(uTime*.010,p.z*.05)).b;
    for(int i=0;i<${LAMPS};i++){ if(float(i)>=uLamps) break; if(uAir[i]<=0.) continue; float a=arrives(i,p,l); if(a<=0.) continue; if(i==0) a*=shaded(p); sum+=uLC[i]*a*uAir[i]*dust*dt*per; }
  }
  o=vec4(sum*vec3(.0062,.0047,.0031),0.);
}`;

const COPY_FS = `in vec2 vUv; uniform sampler2D uTex; uniform float uGain; out vec4 o; void main(){ o=texture(uTex,vUv)*uGain; }`;
const GATHER_FS = `in vec2 vUv; uniform sampler2D uTex; uniform vec2 uShift; uniform float uGain; out vec4 o; void main(){ o=texture(uTex,vUv+uShift)*uGain; }`;
const BRIGHT_FS = `in vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep; out vec4 o; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2) c+=min(texture(uTex,vUv+vec2(x,y)*uStep).rgb,vec3(9.))*.25; float m=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(.75,1.8,m),1.); }`;
const BLUR_FS = `in vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep; out vec4 o; void main(){ vec3 c=texture(uTex,vUv).rgb*.1964; c+=(texture(uTex,vUv+uStep*1.4118).rgb+texture(uTex,vUv-uStep*1.4118).rgb)*.2969; c+=(texture(uTex,vUv+uStep*3.2941).rgb+texture(uTex,vUv-uStep*3.2941).rgb)*.0945; c+=(texture(uTex,vUv+uStep*5.1765).rgb+texture(uTex,vUv-uStep*5.1765).rgb)*.0104; o=vec4(c,1.); }`;
const FINISH = /* glsl */ `
vec3 develop(vec3 c){ // Bright things round off instead of clipping, and the darkest red keeps a little colour.
  vec3 h=max(c-.62,0.); c=min(c,vec3(.62))+h/(1.+h/.42); float l=dot(c,vec3(.3,.6,.1)); c=max(mix(vec3(l),c,1.06),0.);
  return mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
}`;
const FINISH_FS = /* glsl */ `
in vec2 vUv; uniform sampler2D uTex, uNear, uFar; uniform float uSeed, uFlash, uGrey, uSharp; out vec4 o;
float hash(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
${FINISH}
void main(){
  vec3 c=texture(uTex,vUv).rgb; const vec2 e=vec2(1./1920.,1./1080.);
  vec3 near=(texture(uTex,vUv+vec2(e.x,0.)).rgb+texture(uTex,vUv-vec2(e.x,0.)).rgb+texture(uTex,vUv+vec2(0.,e.y)).rgb+texture(uTex,vUv-vec2(0.,e.y)).rgb)*.25;
  c=max(c+clamp((c-near)*uSharp,-.10,.10),0.)+texture(uNear,vUv).rgb*.24+texture(uFar,vUv).rgb*.34; vec2 q=vUv-.5; // A touch of sharpness, never enough to ring.
  c*=1.-dot(q,q)*.75; c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(.92,.96,1.08),uGrey); c=develop(mix(c,vec3(1.6,1.45,1.2),uFlash));
  float g=hash(vec3(gl_FragCoord.xy,uSeed))+hash(vec3(gl_FragCoord.yx+71.,uSeed+3.))-1.;
  o=vec4(c+g*.011,1.);
}`;
const PRINT_FS = `in vec2 vUv; uniform sampler2D uTex; out vec4 o; ${FINISH} void main(){ vec2 q=vUv; o=vec4(develop(texture(uTex,q).rgb*1.12),1.); }`;

const FLOATS = 32, MANY = 1600;

export class Stage {
  readonly gl: WebGL2RenderingContext; readonly w: number; readonly h: number; private sw: number; private sh: number;
  private programs: Record<string, Program> = {};
  private scene: Target; private depth: WebGLTexture; private sum: Target; private air_: Target; private haze: Target; private near: Target[]; private far: Target[];
  private shadow: WebGLTexture; private blank: WebGLTexture; private shadowFbo: WebGLFramebuffer; private shadowM: number[] = [];
  private shapes: Record<string, { vao: WebGLVertexArrayObject; count: number }> = {}; // Grids share their corners, everything else is a plain list of triangles.
  private buffer: WebGLBuffer; private data = new Float32Array(FLOATS * MANY);
  private detail!: WebGLTexture; sheet!: Sheet;
  private view: number[] = []; private eye: V3 = [0, 0, 12]; private basis = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], f: 1 };
  private world_: World = { lamps: [], low: [0, 0, 0], high: [0, 0, 0] }; private pass = 0; private casting = false; private floor = -100;
  private jitter = [0, 0]; private lens = [0, 0]; private index = 0; private time = 0;

  constructor(canvas: HTMLCanvasElement, factor: number) {
    this.w = canvas.width = WIDTH * factor; this.h = canvas.height = HEIGHT * factor;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })!;
    if (!gl) throw new Error('WebGL 2 is needed');
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
    const add_ = (name: string, vs: string, fs: string) => { this.programs[name] = new Program(gl, vs, fs); };
    add_('gift', GIFT_VS, GIFT_FS); add_('block', BLOCK_VS, BLOCK_FS); add_('puff', PUFF_VS, PUFF_FS); add_('text', TEXT_VS, TEXT_FS); add_('card', CARD_VS, CARD_FS); add_('cloth', CLOTH_VS, CLOTH_FS); add_('dot', DOT_VS, DOT_FS); add_('rect', RECT_VS, RECT_FS);
    add_('beam', FULL_VS, BEAM_FS); add_('copy', FULL_VS, COPY_FS); add_('gather', FULL_VS, GATHER_FS); add_('bright', FULL_VS, BRIGHT_FS); add_('blur', FULL_VS, BLUR_FS); add_('finish', FULL_VS, FINISH_FS); add_('print', FULL_VS, PRINT_FS);
    this.sw = Math.round(this.w * PART / 8) * 8; this.sh = Math.round(this.h * PART);
    const { w, h, sw, sh } = this, depthTexture = (a: number, b: number, compare: boolean) => {
      const tex = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, a, b);
      const filter = compare ? gl.LINEAR : gl.NEAREST;
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      if (compare) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); }
      return tex;
    };
    this.scene = createTarget(gl, sw, sh, true); this.depth = depthTexture(sw, sh, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);
    this.shadow = depthTexture(1024, 1024, true); this.blank = depthTexture(1, 1, true); this.shadowFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadow, 0); gl.drawBuffers([gl.NONE]);
    this.sum = createTarget(gl, w, h, true); this.air_ = createTarget(gl, sw >> 3, sh >> 3, true); this.haze = createTarget(gl, sw >> 3, sh >> 3, true);
    this.near = [0, 1].map(() => createTarget(gl, w >> 2, h >> 2, true)); this.far = [0, 1].map(() => createTarget(gl, w >> 4, h >> 4, true));
    this.buffer = gl.createBuffer()!;
    const quad = [-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5];
    this.shape('full', quad, [2], false); this.shape('quads', quad, [2], true);
    this.shape('gift', giftMesh(true), [4, 4], true); this.shape('small', giftMesh(false), [4, 4], true);
    this.shape('block', roundBox([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5], 0.04), [3, 3], true); this.shape('cube', roundBox([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5], 0), [3, 3], true);
    this.shape('letter', roundBox([-0.5, -0.5, -0.5], [0.5, 0.5, 0.5], 0).filter((_, i) => i % 6 < 3), [3], true);
    this.grid('puff', 44, 44, [[1], [-1]]); this.grid('card', 10, 2, [[]]); this.grid('cloth', 200, 8, [[]]); this.grid('flat', 4, 4, [[]]);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.disable(gl.CULL_FACE);
    this.makeDetail();
  }

  letters(sets: [Face, string][]) { this.sheet = makeSheet(this.gl, sets, 150, 2048); }
  cushion(image: HTMLImageElement): Cushion { return inflate(this.gl, image); }

  // Pictures are stored as the screen shows them and read as light.
  picture(source: TexImageSource, width: number, height: number) {
    const { gl } = this, tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(width, height))) + 1, gl.SRGB8_ALPHA8, width, height);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.smoothly(false);
    return tex;
  }
  private smoothly(repeat: boolean) {
    const { gl } = this; gl.generateMipmap(gl.TEXTURE_2D); const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic'); if (aniso && !repeat) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 2);
  }

  // One tile with everything a surface needs: crumpled foil (its slopes), a soft grain, and the damask that is on the game's gift paper.
  private makeDetail() {
    const n = 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = n;
    const c = canvas.getContext('2d', { willReadFrequently: true })!, out = new Uint8Array(n * n * 4), rnd = (i: number) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
    c.fillStyle = '#000'; c.fillRect(0, 0, n, n); c.strokeStyle = c.fillStyle = '#fff'; c.lineCap = 'round';
    const leaf = (long: number, wide: number) => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(wide, -long * 0.3, wide * 0.8, -long * 0.75, 0, -long); c.bezierCurveTo(-wide * 0.8, -long * 0.75, -wide, -long * 0.3, 0, 0); c.fill(); };
    const curl = (side: number) => { c.lineWidth = 9; c.beginPath(); c.moveTo(0, 60); c.bezierCurveTo(side * 70, 40, side * 96, -30, side * 52, -52); c.bezierCurveTo(side * 22, -62, side * 20, -20, side * 46, -22); c.stroke(); c.save(); c.translate(side * 74, 6); c.rotate(side * 1.1); leaf(46, 16); c.restore(); };
    for (const [x, y] of [[128, 128], [384, 384], [384, -128], [-128, 384], [640, 128], [128, 640], [384, 128 + 512], [128 + 512, 384]]) {
      c.save(); c.translate(x, y); for (const r of [-0.62, -0.32, 0, 0.32, 0.62]) { c.save(); c.translate(0, 40); c.rotate(r); leaf(120 - Math.abs(r) * 50, 17); c.restore(); }
      curl(1); curl(-1); c.save(); c.translate(0, 62); c.rotate(Math.PI); leaf(58, 20); c.restore(); c.restore();
    }
    const damask = c.getImageData(0, 0, n, n).data, seeds = Array.from({ length: 190 }, (_, i) => [rnd(i) * n, rnd(i + 500) * n, rnd(i + 900), rnd(i + 1300)]);
    const cells = Array.from({ length: 64 }, () => [] as number[][]);
    for (const s of seeds) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cells[((Math.floor(s[1] / 64) + a + 8) % 8) * 8 + (Math.floor(s[0] / 64) + b + 8) % 8].push(s);
    const soft = (x: number, y: number, k: number, salt: number) => { // Smooth noise that repeats every tile.
      const u = x / n * k, v = y / n * k, i = Math.floor(u), j = Math.floor(v), f = (t: number) => t * t * (3 - 2 * t), g = (a: number, b: number) => rnd(((a % k) + k) % k + (((b % k) + k) % k) * 97 + salt), p = f(u - i), q = f(v - j);
      return (g(i, j) * (1 - p) + g(i + 1, j) * p) * (1 - q) + (g(i, j + 1) * (1 - p) + g(i + 1, j + 1) * p) * q;
    };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let best = 1e9, own: number[] = seeds[0];
      for (const s of cells[Math.floor(y / 64) * 8 + Math.floor(x / 64)]) { let dx = Math.abs(x - s[0]), dy = Math.abs(y - s[1]); dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy); const d = dx * dx + dy * dy; if (d < best) { best = d; own = s; } }
      const i = (y * n + x) * 4;
      out[i] = 255 * own[2]; out[i + 1] = 255 * own[3];
      out[i + 2] = 255 * (soft(x, y, 16, 0) * 0.4 + soft(x, y, 64, 3000) * 0.35 + soft(x, y, 256, 9000) * 0.25); out[i + 3] = damask[i];
    }
    const { gl } = this; this.detail = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.detail); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texStorage2D(gl.TEXTURE_2D, 10, gl.RGBA8, n, n); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, out); this.smoothly(true);
  }

  private shape(name: string, points: number[], sizes: number[], instanced: boolean) {
    const { gl } = this, vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    const each = sizes.reduce((x, y) => x + y); let off = 0;
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, each * 4, off); off += n * 4; });
    if (instanced) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); for (let i = 0; i < 8; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1); } }
    gl.bindVertexArray(null); this.shapes[name] = { vao, count: points.length / each };
  }
  private grid(name: string, nx: number, ny: number, sides: number[][]) {
    const points: number[] = [], order: number[] = [], { gl } = this;
    sides.forEach((side, k) => {
      const from = k * (nx + 1) * (ny + 1);
      for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) points.push(x / nx, y / ny, ...side);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const i = from + y * (nx + 1) + x, j = i + nx + 1; order.push(i, i + 1, j, i + 1, j + 1, j); }
    });
    this.shape(name, points, [2 + sides[0].length], false);
    gl.bindVertexArray(this.shapes[name].vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(order), gl.STATIC_DRAW); gl.bindVertexArray(null);
    this.shapes[name].count = order.length;
  }
  private full(target: Target | null, name: string, uniforms: Uniforms) {
    const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null); gl.viewport(0, 0, target?.width ?? this.w, target?.height ?? this.h);
    this.programs[name].use(uniforms); gl.bindVertexArray(this.shapes.full.vao); gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  // Everything the light needs to know. Units 4 and 5 are kept for the shadow and the detail tile.
  private lit(): Uniforms {
    const { lamps, low, high, sparkle = 1 } = this.world_, u: Uniforms = { uPass: this.pass, uLamps: lamps.length, uLow: low, uHigh: high, uSparkle: sparkle, uFog: this.world_.fog ?? [0, 0, 0, 0], uDetail: { tex: this.detail, unit: 5 }, uShadowOn: this.casting && !this.pass ? 1 : 0, uView: this.view, uEye: this.eye, uFloor: this.pass ? -100 : this.floor, uShadowM: this.shadowM, uSpin: this.lens };
    u.uShadow = { tex: this.pass ? this.blank : this.shadow, unit: 4 }; // While the shadows are being drawn they cannot also be read.
    lamps.forEach((l, i) => { const cos = (d: number) => Math.cos(d * Math.PI / 180); u[`uLP[${i}]`] = [...l.pos, cos(l.wide)]; u[`uLD[${i}]`] = [...norm(sub(l.aim, l.pos)), cos(l.wide * (1 - (l.soft ?? 0.35)))]; u[`uLC[${i}]`] = l.colour; });
    return u;
  }
  private many<T>(list: T[], fill: (one: T, d: Float32Array, o: number) => void, program: string, shape: string, uniforms: Uniforms = {}) {
    const { gl } = this, { vao, count } = this.shapes[shape];
    for (let from = 0; from < list.length; from += MANY) {
      const part = list.slice(from, from + MANY); this.data.fill(0, 0, part.length * FLOATS);
      part.forEach((one, i) => fill(one, this.data, i * FLOATS));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, part.length * FLOATS), gl.DYNAMIC_DRAW);
      this.programs[program].use({ ...this.lit(), ...uniforms }); gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, count, part.length);
    }
  }
  private put(p: Pose, d: Float32Array, o: number) { for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) d[o + c * 4 + r] = p[c * 3 + r]; }

  // ---- once a frame
  begin(time: number) { const { gl } = this; this.time = time; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum.fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  keep(gain: number) { const { gl } = this; gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.full(this.sum, 'gather', { uTex: { tex: this.scene.tex, unit: 0 }, uShift: [this.jitter[0] / WIDTH, this.jitter[1] / HEIGHT], uGain: gain }); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
  finish(seed: number, flash: number, grey: number) {
    const { gl } = this; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const { sum, near, far } = this, t = (x: Target) => ({ tex: x.tex, unit: 0 });
    this.full(near[0], 'bright', { uTex: t(sum), uStep: [1 / sum.width, 1 / sum.height] });
    this.full(near[1], 'blur', { uTex: t(near[0]), uStep: [1 / near[0].width, 0] }); this.full(near[0], 'blur', { uTex: t(near[1]), uStep: [0, 1 / near[0].height] });
    this.full(far[0], 'copy', { uTex: t(near[0]), uGain: 1 });
    for (let i = 0; i < 2; i++) { this.full(far[1], 'blur', { uTex: t(far[0]), uStep: [(1 + i) / far[0].width, 0] }); this.full(far[0], 'blur', { uTex: t(far[1]), uStep: [0, (1 + i) / far[0].height] }); }
    this.full(null, 'finish', { uTex: { tex: sum.tex, unit: 0 }, uNear: { tex: near[0].tex, unit: 1 }, uFar: { tex: far[0].tex, unit: 2 }, uSeed: seed % 97, uFlash: flash, uGrey: grey, uSharp: PART < 1 ? 0.55 : 0 });
  }
  // The picture that has been added up so far, kept as a photograph.
  photograph() {
    const { gl } = this, tex = gl.createTexture()!, fbo = gl.createFramebuffer()!, w = this.w >> 1, h = this.h >> 1;
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 9, gl.SRGB8_ALPHA8, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    // The print is stored for the screen, so it is not turned into light a second time here.
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); this.full({ fbo, tex, width: w, height: h }, 'copy', { uTex: { tex: this.sum.tex, unit: 0 }, uGain: 1 });
    gl.bindTexture(gl.TEXTURE_2D, tex); this.smoothly(false);
    return tex;
  }

  // ---- once a moment
  moment(index: number, jitter: number[], lens: number[]) { this.index = index; this.jitter = jitter; this.lens = lens; this.floor = -100; const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo); gl.viewport(0, 0, this.sw, this.sh); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); }
  world(world: World) {
    const { gl } = this, [x, y, z] = world.fog ?? [0, 0, 0]; if (world.fog) { gl.clearColor(x, y, z, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.world_ = { ...world, lamps: world.lamps.filter((l, i) => !i || Math.max(...l.colour) > 0.004) }; this.casting = false; // Lamps that are off cost nothing.
  }
  private look(eye: V3, to: V3, roll: number, fov: number, aspect: number, near: number, far: number, jitter: number[]) {
    const z = norm(sub(eye, to)), x0 = norm(cross(Math.abs(z[1]) > 0.999 ? [0, 0, -1] : [0, 1, 0], z)), y0 = cross(z, x0), c = Math.cos(roll), s = Math.sin(roll), x = x0.map((v, i) => v * c + y0[i] * s), y = y0.map((v, i) => v * c - x0[i] * s);
    const f = 1 / Math.tan(fov * Math.PI / 360), fx = f / aspect, tx = -dot(x, eye), ty = -dot(y, eye), tz = -dot(z, eye), [jx, jy] = jitter, A = (far + near) / (near - far), B = 2 * far * near / (near - far);
    const row = (i: number) => [fx * x[i] - jx * z[i], f * y[i] - jy * z[i], A * z[i], -z[i]];
    return { m: [...row(0), ...row(1), ...row(2), fx * tx - jx * tz, f * ty - jy * tz, A * tz + B, -tz], x, y, z, f };
  }
  // `soft` is how wide the lens is open: what is not as far away as `to` goes out of focus.
  camera(eye: V3, to: V3, roll = 0, fov = 40, soft = 0) {
    const g = this.look(eye, to, roll, fov, 16 / 9, NEAR, FAR_, [0, 0]), e = eye.map((v, i) => v + (g.x[i] * this.lens[0] + g.y[i] * this.lens[1]) * soft);
    const { m, x, y, z, f } = this.look(e, to, roll, fov, 16 / 9, NEAR, FAR_, [this.jitter[0] * 2 / WIDTH, this.jitter[1] * 2 / HEIGHT]);
    this.view = m; this.eye = e; this.basis = { x, y, z, f };
  }
  // Draws the scene as the first lamp sees it, to know what is in its way. Every fourth moment is often enough.
  shadows(draw: () => void) {
    const { gl } = this, lamp = this.world_.lamps[0]; if (!lamp) return;
    this.casting = true;
    if (this.index % 4) return;
    const { view, eye } = this, g = this.look(lamp.pos, lamp.aim, 0, Math.min(120, lamp.wide * 2 + 2), 1, 0.3, 60, [0, 0]);
    this.view = g.m; this.eye = lamp.pos; this.pass = 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo); gl.viewport(0, 0, 1024, 1024); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    draw();
    gl.disable(gl.POLYGON_OFFSET_FILL); this.shadowM = g.m; this.view = view; this.eye = eye; this.pass = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo); gl.viewport(0, 0, this.sw, this.sh);
  }
  get shading() { return this.pass > 0; }
  // Draw something upside down in a floor at this height, before the floor itself.
  mirrored(height: number, draw: () => void) { if (this.pass) return; this.floor = height; draw(); this.floor = -100; }
  private solid() { const { gl } = this; gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); }
  private clear() { const { gl } = this; gl.enable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); }

  gifts(list: Gift[], fine = true) {
    this.solid();
    if (list.length > 1) { const far = (g: Gift) => (g.pose[9] - this.eye[0]) ** 2 + (g.pose[10] - this.eye[1]) ** 2 + (g.pose[11] - this.eye[2]) ** 2; list = [...list].sort((a, b) => far(a) - far(b)); } // The nearest first: what they hide is never lit.
    this.many(list, (g, d, o) => { const w = WRAPS[g.wrap], k = g.dim ?? 1; this.put(g.pose, d, o); d.set([...scale(w.paper, k), w.style, ...scale(w.ribbon, k), w.silk, ...scale(w.paper, g.glow ?? 0), 0.37, g.lift ?? 0, g.tilt ?? 0, 0, 0], o + 16); }, 'gift', fine ? 'gift' : 'small');
  }
  blocks(list: Block[], fine = true) {
    this.solid();
    this.many(list, (b, d, o) => { this.put(b.pose, d, o); d.set([...b.colour, b.metal ?? 0, b.gloss ?? 0.3, b.fuzz ?? 0, b.glow ?? 0, 0], o + 16); }, 'block', fine ? 'block' : 'cube');
  }
  puff(p: Pose, pic: WebGLTexture, cushion: Cushion, glow = 0, felt = 1, thick = 0.17) {
    const { gl } = this; this.solid(); const { vao, count } = this.shapes.puff;
    this.programs.puff.use({ ...this.lit(), uPose: mat4(p), uPic: { tex: pic, unit: 0 }, uSkin: { tex: cushion.skin, unit: 1 }, uThick: thick, uFelt: felt, uGlow: [glow, glow, glow] });
    gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }
  write(text: string, p: Pose, how: Written) {
    if (this.pass && how.quiet) return 0;
    const { gl } = this, face = how.face ?? 'serif', line = measure(text, how.tracking ?? 0, FACES[face]), align = how.align ?? 0.5, list: { pose: Pose; ch: string }[] = [];
    line.glyphs.forEach((g, i) => {
      if (g.ch === ' ') return;
      const x = g.x + g.w / 2 - line.width * align, own = how.each ? how.each(i, x * how.size, line.glyphs.length) : at();
      if (own) list.push({ pose: chain(p, at(x * how.size, 0, 0), own, size(how.size)), ch: g.ch });
    });
    this.glyphs(list, how);
    return line.width * how.size;
  }
  glyphs(list: { pose: Pose; ch: string }[], how: Written) {
    const { gl } = this, face = how.face ?? 'serif', deep = how.deep ?? 0.12, colour = how.colour ?? GOLD;
    this.solid(); gl.enable(gl.CULL_FACE); gl.cullFace(this.floor > -50 ? gl.FRONT : gl.BACK);
    this.many(list, (g, d, o) => {
      const cell = this.sheet.cells.get(face + g.ch); if (!cell) throw new Error(`no letter ${g.ch} in ${face}`);
      this.put(mul(g.pose, at(0, cell.oy, 0)), d, o); d.set([...cell.uv, cell.w, cell.h, deep, 0, ...colour, 1, how.gloss ?? 0.62, how.metal ?? 0.8, how.glow ?? 0.03, (o / FLOATS) * 0.31], o + 16);
    }, 'text', 'letter', { uSheet: { tex: this.sheet.tex, unit: 0 } });
    gl.disable(gl.CULL_FACE);
  }
  card(p: Pose, pic: WebGLTexture, w: number, h: number, more: { uv?: number[]; curl?: number; kind?: number; alpha?: number; glow?: number; dim?: number } = {}) {
    const { gl } = this, { vao, count } = this.shapes.card, glow = more.glow ?? 0;
    this.solid(); if (!this.pass) { gl.enable(gl.BLEND); }
    this.programs.card.use({ ...this.lit(), uPose: mat4(p), uUv: more.uv ?? [0, 0, 1, 1], uShape: [w, h, more.curl ?? 0, 0], uPic: { tex: pic, unit: 0 }, uKind: more.kind ?? 0, uAlpha: more.alpha ?? 1, uDim: more.dim ?? 1, uGlow: [glow, glow, glow], uTime: this.time });
    gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }
  cloth(c: Cloth, alpha = 1) {
    const { gl } = this, { vao, count } = this.shapes[c.deep ? 'cloth' : 'flat']; this.solid(); if (alpha < 1) gl.enable(gl.BLEND);
    this.programs.cloth.use({ ...this.lit(), uPose: mat4(c.pose), uShape: [c.w, c.h, c.deep ?? 0, c.folds ?? 0], uFold: [c.gather ?? 0, c.sway ?? 0, this.time, c.hem ?? 0], uColour: c.colour, uDamask: c.damask ?? 0, uGloss: c.gloss ?? 0, uAlpha: alpha });
    gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }
  dots(list: Dot[]) {
    if (this.pass || !list.length) return; this.clear();
    this.many(list, (p, d, o) => { d.set([...p.p, p.r], o + 12); d.set([...p.colour, p.a ?? 1], o + 24); d.set([p.star ?? 0, p.lit ? 1 : 0], o + 28); }, 'dot', 'quads', { uAcross: this.basis.x, uUp: this.basis.y });
  }
  rects(list: Rect[]) {
    if (this.pass || !list.length) return; this.clear();
    this.many(list, (r, d, o) => { this.put(r.pose, d, o); d.set([r.w, r.h, r.r, r.soft ?? 0], o + 20); d.set([...r.colour, r.alpha ?? 1], o + 24); }, 'rect', 'quads');
  }
  // The dust in the beams. After everything solid, before the specks.
  air() {
    if (!this.world_.lamps.some(l => l.air)) return;
    const { gl, basis: { x, y, z, f } } = this, u: Uniforms = { ...this.lit(), uDepth: { tex: this.depth, unit: 0 }, uAcross: scale(x, 16 / 9 / f), uUp: scale(y, 1 / f), uAhead: scale(z, -1), uNear: NEAR, uFar: FAR_, uShift: (this.index * 0.618034) % 1, uTime: this.time };
    this.world_.lamps.forEach((l, i) => { u[`uAir[${i}]`] = l.air ?? 0; });
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); this.full(this.air_, 'beam', u);
    this.full(this.haze, 'blur', { uTex: { tex: this.air_.tex, unit: 0 }, uStep: [0.7 / this.haze.width, 0] }); this.full(this.air_, 'blur', { uTex: { tex: this.haze.tex, unit: 0 }, uStep: [0, 0.7 / this.haze.height] });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.full(this.scene, 'copy', { uTex: { tex: this.air_.tex, unit: 0 }, uGain: 1 }); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
}
const NEAR = 0.15, FAR_ = 90;
const mat4 = (p: Pose) => [p[0], p[1], p[2], 0, p[3], p[4], p[5], 0, p[6], p[7], p[8], 0, p[9], p[10], p[11], 1];

// ---------------------------------------------------------------- shapes
// A box with its edges taken off: position and direction for every corner of every triangle.
function roundBox(a: V3, b: V3, r: number) {
  const out: number[] = [], mid = a.map((v, i) => (v + b[i]) / 2), half = a.map((v, i) => (b[i] - v) / 2);
  const put = (s: number[], axis: number) => { const p = [0, 1, 2].map(i => mid[i] + s[i] * (half[i] - (i === axis ? 0 : r))), n = [0, 0, 0]; n[axis] = s[axis]; return [...p, ...n]; };
  const tri = (x: number[], y: number[], z: number[], out_: number[]) => { const n = cross(sub(y, x).slice(0, 3), sub(z, x).slice(0, 3)); if (dot(n, out_) < 0) out.push(...x, ...z, ...y); else out.push(...x, ...y, ...z); };
  const quad = (p: number[][], out_: number[]) => { tri(p[0], p[1], p[2], out_); tri(p[0], p[2], p[3], out_); };
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const s of [-1, 1]) { const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const q = [0, 0, 0]; q[axis] = s; q[u] = x; q[v] = y; return put(q, axis); }), n = [0, 0, 0]; n[axis] = s; quad(c, n); }
    if (r > 0) for (const su of [-1, 1]) for (const sv of [-1, 1]) { const q = (e: number) => { const t = [0, 0, 0]; t[axis] = e; t[u] = su; t[v] = sv; return t; }, n = [0, 0, 0]; n[u] = su; n[v] = sv; quad([put(q(-1), u), put(q(1), u), put(q(1), v), put(q(-1), v)], n); }
  }
  if (r > 0) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; tri(put(s, 0), put(s, 1), put(s, 2), s); }
  return out;
}
// A present standing on the ground, one unit wide: x, y, z, paper or ribbon, then its direction and whether it belongs to the lid.
function giftMesh(fine: boolean) {
  const out: number[] = [];
  const box = (a: V3, b: V3, r: number, ribbon: number, lid: number) => { const m = roundBox(a, b, fine ? r : 0); for (let i = 0; i < m.length; i += 6) out.push(m[i], m[i + 1], m[i + 2], ribbon, m[i + 3], m[i + 4], m[i + 5], lid); };
  box([-0.47, 0, -0.47], [0.47, 0.66, 0.47], 0.018, 0, 0); box([-0.5, 0.60, -0.5], [0.5, 0.82, 0.5], 0.022, 0, 1);
  const w = 0.095, t = 0.012;
  box([-0.47 - t, 0, -w], [0.47 + t, 0.63, w], 0.006, 1, 0); box([-w, 0, -0.47 - t], [w, 0.63, 0.47 + t], 0.006, 1, 0);
  box([-0.5 - t, 0.60, -w], [0.5 + t, 0.82 + t, w], 0.006, 1, 1); box([-w, 0.60, -0.5 - t], [w, 0.82 + t, 0.5 + t], 0.006, 1, 1);
  // The bow: strips of ribbon along a curve, seen from both sides.
  const strip = (path: (p: number) => V3, wide: (p: number) => number, across: V3, steps: number) => {
    const e = 1e-3, ring = Array.from({ length: steps + 1 }, (_, i) => { const p = i / steps, c = path(p), d = norm(sub(path(Math.min(1, p + e)), path(Math.max(0, p - e)))), n = norm(cross(d, across)), k = wide(p); return { l: add(c, scale(across, -k)), r: add(c, scale(across, k)), n }; });
    for (let i = 0; i < steps; i++) { const a = ring[i], b = ring[i + 1]; for (const [q, s] of [[a.l, a], [a.r, a], [b.l, b], [a.r, a], [b.r, b], [b.l, b]] as [V3, typeof a][]) out.push(...q, 1, ...s.n, 1); }
  };
  const top = 0.83;
  for (const side of [1, -1]) {
    const dir = norm([side, 0, side * 0.42]), over = norm(cross([0, 1, 0], dir)), steps = fine ? 22 : 7;
    strip(p => { const a = p * Math.PI * 2, far = (1 - Math.cos(a)) / 2; return [dir[0] * far * 0.44, top + 0.055 + far * 0.13 + Math.sin(a) * 0.115 * (0.3 + 0.7 * far), dir[2] * far * 0.44]; }, p => 0.05 + 0.075 * Math.sin(p * Math.PI) ** 0.8, over, steps);
    const low = norm([side * 0.55, 0, 1]), beside = norm(cross([0, 1, 0], low));
    strip(p => [low[0] * p * 0.60, top + 0.03 + Math.sin(p * 5.4) * 0.03 * (1 - p) + 0.012 - (p > 0.86 ? (p - 0.86) ** 1.2 * 1.1 : 0), low[2] * p * 0.60], p => 0.045 + 0.05 * p, beside, fine ? 14 : 4);
  }
  box([-0.075, top - 0.01, -0.07], [0.075, top + 0.115, 0.07], 0.035, 1, 1);
  return out;
}
