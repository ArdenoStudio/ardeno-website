// The stage: a small WebGL 2 renderer for the four things the film is made of. Slabs (cards, tiles, doors, the website itself), letters, sheets of
// paper that bend, and glass, which really does look through at whatever is behind it. Colours are worked out in linear light.
import { createTarget, Program, type Target, type Uniforms } from '../film/gl';
import { measure } from '../film/type';
import { FONTS, makeSheet, type Face, type Sheet } from './letters';

export const WIDTH = 1920, HEIGHT = 1080;

// A pose is where a thing is and which way it faces: its x, y and z axes, then its origin. The frame is 16 by 9 units at z = 0.
export type Pose = number[];
export const at = (x = 0, y = 0, z = 0, s = 1): Pose => [s, 0, 0, 0, s, 0, 0, 0, s, x, y, z];
export const mul = (a: Pose, b: Pose): Pose => {
  const o: number[] = [];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) o.push(a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2] + (c === 3 ? a[9 + r] : 0));
  return o;
};
export const turn = (x = 0, y = 0, z = 0, s = 1): Pose => {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  const Y = [cy, 0, -sy, 0, 1, 0, sy, 0, cy, 0, 0, 0], X = [1, 0, 0, 0, cx, sx, 0, -sx, cx, 0, 0, 0], Z = [cz * s, sz * s, 0, -sz * s, cz * s, 0, 0, 0, s, 0, 0, 0];
  return mul(Y, mul(X, Z));
};
export const pose = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1): Pose => { const p = turn(rx, ry, rz, s); p[9] = x; p[10] = y; p[11] = z; return p; };
const mat4 = (p: Pose) => [p[0], p[1], p[2], 0, p[3], p[4], p[5], 0, p[6], p[7], p[8], 0, p[9], p[10], p[11], 1];

export type Colour = number[];
export const hex = (s: string): Colour => [1, 3, 5].map(i => { const v = parseInt(s.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export const blend = (a: Colour, b: Colour, p: number): Colour => a.map((v, i) => v + (b[i] - v) * p);

export interface Slab {
  pose: Pose; w: number; h: number; r: number; d: number;
  front?: number[]; back?: number[]; tint?: number[]; alpha?: number;
  upright?: boolean;  // The back is the right way up after a turn about x rather than y.
  corner?: number;    // Only this corner is round: 1 top left, 2 top right, 3 bottom left, 4 bottom right.
  soft?: number; gloss?: number;
  bevel?: number;     // 0 for tiles that must join without a seam.
}
export interface Rect { pose: Pose; w: number; h: number; r: number; soft: number; colour: Colour; alpha: number }
export interface Room { low: Colour; high: Colour; key: number }

const INSTANCE = /* glsl */ `
layout(location=2) in vec4 iX; layout(location=3) in vec4 iY; layout(location=4) in vec4 iZ; layout(location=5) in vec4 iT;
layout(location=6) in vec4 iU; layout(location=7) in vec4 iV; layout(location=8) in vec4 iC; layout(location=9) in vec4 iP;
uniform mat4 uView;
vec3 place(vec3 p){ return iX.xyz*p.x + iY.xyz*p.y + iZ.xyz*p.z + iT.xyz; }
`;
// What anything shiny sees: the colour of the room, one big soft light up to the left, a tall one on the right and a low one from the floor.
const ENV = /* glsl */ `
uniform vec3 uLow, uHigh, uEye; uniform float uKey;
vec3 env(vec3 d){
  vec3 c = mix(uLow, uHigh, smoothstep(-.7,.8,d.y));
  float ahead = smoothstep(-.15,.2,d.z);
  float box = smoothstep(.36,.24,abs(d.x+.42)) * smoothstep(.19,.09,abs(d.y-.66));
  float strip = smoothstep(.085,.05,abs(d.x-.78)) * smoothstep(.62,.5,abs(d.y-.05));
  float low = smoothstep(.5,.3,abs(d.x-.1)) * smoothstep(.06,.03,abs(d.y+.76));
  return c + uKey*ahead*(box*3.4 + strip*2.4 + low*1.1);
}
float roundBox(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
`;

const SLAB_VS = /* glsl */ `
layout(location=0) in vec4 aCorner; layout(location=1) in vec4 aRing;
${INSTANCE}
uniform float uRound;
out vec3 vP, vN; out vec2 vUv, vL; flat out vec4 fC, fP, fS; flat out float fKind;
void main(){
  vec2 b = vec2(iX.w,iY.w)*.5; float r = iZ.w, d = iT.w*.5, e = min(d*.9, .045)*iP.w;
  float axis = mod(iP.x,2.), only = floor(iP.x/2.);
  if (only > .5) { float mine = aCorner.x < 0. ? (aCorner.y > 0. ? 1. : 3.) : (aCorner.y > 0. ? 2. : 4.); r = mine == only ? uRound : 0.; }
  vec2 p = aCorner.xy*(b - r) + aCorner.zw*(r - aRing.x*e);
  float z = aRing.y*(d - (1.-aRing.x)*e);
  vP = place(vec3(p,z));
  vec3 s = vec3(iX.xyz)/max(length(iX.xyz),1e-6), t = iY.xyz/max(length(iY.xyz),1e-6), n = cross(s,t);
  vN = aRing.z > .5 && aRing.z < 1.5 && aRing.x < .5 ? s*aCorner.z + t*aCorner.w : n*aRing.y;
  vec2 q = p/(b*2.);
  if (aRing.z > 1.5) { if (axis < .5) q.x = -q.x; else q.y = -q.y; vUv = iV.xy + vec2(q.x+.5,.5-q.y)*iV.zw; }
  else vUv = iU.xy + vec2(q.x+.5,.5-q.y)*iU.zw;
  vL = p; fC = iC; fP = iP; fS = vec4(b, r, 0.); fKind = aRing.z;
  gl_Position = uView*vec4(vP,1.);
}`;
const SLAB_FS = /* glsl */ `
in vec3 vP, vN; in vec2 vUv, vL; flat in vec4 fC, fP, fS; flat in float fKind;
uniform sampler2D uFront, uBack; uniform float uMode, uShade; uniform vec3 uEdge, uBehind; uniform vec2 uRes; uniform mat4 uLampAt, uLampOf;
${ENV}
out vec4 o;
void main(){
  vec3 N = normalize(vN), V = normalize(uEye-vP); if (dot(N,V) < 0.) N = N - V*dot(N,V)*1.01;
  float nv = clamp(dot(N,V),0.,1.), inside = -roundBox(vL,fS.xy,fS.z);
  float lit = mix(1., .4 + .6*max(dot(N,normalize(vec3(-.3,.5,.95))),0.)/.853, uShade);
  vec3 c; float gloss = fP.z;
  if (fKind < .5) {
    if (uMode > 1.5) c = texture(uFront, gl_FragCoord.xy/uRes).rgb * lit;
    else if (uMode > .5) {
      // A dark glass tile, lit from inside by the lamps drifting behind the wall.
      vec3 l = vec3(0.);
      for (int i=0;i<4;i++){ vec2 g = vP.xy-uLampAt[i].xy; l += uLampOf[i].rgb*exp(-dot(g,g)*uLampAt[i].z); }
      float edge = exp(-inside*15.), fall = exp(-inside*5.5), slope = .5+.5*dot(normalize(vL+1e-4),vec2(-.6,.8));
      c = vec3(.0040,.0042,.0050) + l*(edge*(.7+2.6*slope*slope) + fall*.10 + .012);
    }
    else c = texture(uFront, vUv, fP.y).rgb * fC.rgb * lit;
    if (uMode < 1.5) c += env(vec3(0.,.6,.8))*.06*smoothstep(.035,.0,inside)*fP.w;
  }
  else if (fKind > 1.5) c = (uMode > 1.5 ? uEdge : texture(uBack, vUv, fP.y).rgb * fC.rgb * uBehind) * lit;
  else { c = mix(uEdge, env(reflect(-V,N)), .45); gloss = 0.; }
  float F = .04 + .96*pow(1.-nv,5.);
  c = mix(c, env(reflect(-V,N)), F*gloss);
  o = vec4(c,1.)*fC.a;
}`;

const RECT_VS = /* glsl */ `
layout(location=0) in vec2 aQ;
${INSTANCE}
out vec2 vL; flat out vec4 fC, fS;
void main(){ vec2 b = vec2(iX.w,iY.w)*.5 + iT.w*1.6 + .02; vL = aQ*b*2.; fS = vec4(iX.w*.5,iY.w*.5,iZ.w,iT.w); fC = iC; gl_Position = uView*vec4(place(vec3(vL,0.)),1.); }`;
const RECT_FS = /* glsl */ `
in vec2 vL; flat in vec4 fC, fS; out vec4 o;
void main(){
  vec2 q = abs(vL)-fS.xy+fS.z; float d = length(max(q,0.))+min(max(q.x,q.y),0.)-fS.z;
  float w = max(fS.w, fwidth(d)*.75), a = 1.-smoothstep(-w,w*1.5,d); if (fS.w > .05) a *= a*(1.6-.6*a);
  o = vec4(fC.rgb,1.)*fC.a*a;
}`;

const GLYPH_VS = /* glsl */ `
layout(location=0) in vec2 aQ;
${INSTANCE}
out vec2 vUv; flat out vec4 fC, fP;
void main(){ vUv = iU.xy + vec2(aQ.x+.5,.5-aQ.y)*iU.zw; fC = iC; fP = iP; gl_Position = uView*vec4(place(vec3(aQ.x*iX.w, aQ.y*iY.w + iP.y, 0.)),1.); }`;
const GLYPH_FS = /* glsl */ `
in vec2 vUv; flat in vec4 fC, fP; uniform sampler2D uSheet; out vec4 o;
void main(){ float d = texture(uSheet,vUv).r + fP.z, w = max(fwidth(d)*.7, fP.x); o = vec4(fC.rgb,1.)*fC.a*smoothstep(-w,w,d); }`;

const PICTURE_VS = /* glsl */ `
layout(location=0) in vec2 aQ; uniform mat4 uView, uM; uniform vec2 uSize; out vec2 vQ;
void main(){ vQ = vec2(aQ.x+.5,.5-aQ.y); gl_Position = uView*uM*vec4(aQ*uSize,0.,1.); }`;
const PICTURE_FS = /* glsl */ `
in vec2 vQ; uniform sampler2D uPicture; uniform vec4 uTint; uniform float uSoft; out vec4 o;
void main(){ vec4 c = texture(uPicture,vQ,uSoft); o = vec4(c.rgb*uTint.rgb,1.)*c.a*uTint.a; }`;

const GLASS_VS = /* glsl */ `
layout(location=0) in vec2 aQ; uniform mat4 uView, uM; uniform vec4 uBox, uUv; uniform float uRise; out vec2 vL, vUv; out vec3 vP;
void main(){ vL = aQ*(uBox.xy*2.+.06); vUv = uUv.xy + vec2(aQ.x+.5,.5-aQ.y)*uUv.zw; if (uUv.z > 0.) vL = aQ*uBox.xy*2.; vP = (uM*vec4(vL + vec2(0.,uRise),0.,1.)).xyz; gl_Position = uView*vec4(vP,1.); }`;
const GLASS_FS = /* glsl */ `
in vec2 vL, vUv; in vec3 vP;
uniform mat4 uView, uM; uniform vec4 uBox, uUv, uLook, uTint; uniform float uRise, uGloss, uDim, uMilk, uCalm, uPixel; uniform vec4 uEdge; uniform vec2 uSpin; uniform sampler2D uShape, uScene;
${ENV}
out vec4 o;
vec2 seen(vec2 l, float deep){ vec4 q = uView*(uM*vec4(l + vec2(0.,uRise),-deep,1.)); return q.xy/q.w*.5+.5; }
void main(){
  float d; vec2 n;
  if (uUv.z > 0.) { vec4 g = texture(uShape,vUv); d = g.r; n = g.gb; }
  else {
    d = -roundBox(vL,uBox.xy,uBox.z);
    vec2 e = vec2(.004,0.); vec2 g = vec2(roundBox(vL+e.xy,uBox.xy,uBox.z)-roundBox(vL-e.xy,uBox.xy,uBox.z), roundBox(vL+e.yx,uBox.xy,uBox.z)-roundBox(vL-e.yx,uBox.xy,uBox.z));
    float k = 1.-clamp(d/uBox.w,0.,1.);
    n = normalize(g+1e-6)*min(k,.995);
  }
  float aa = max(fwidth(d),1e-5)*.75, a = smoothstep(-aa,aa,d); if (a <= .002) discard;
  float s = min(length(n),.995);
  vec3 N = normalize(mat3(uM)*vec3(n, sqrt(1.-s*s))), V = normalize(uEye-vP); float nv = clamp(dot(N,V),0.,1.);
  // Towards the rim the glass is steeper, so it reaches further across for what it shows, and each colour a little further than the last.
  vec2 bend = -n*uLook.x*(.3+.7*s*s);
  vec3 c = vec3(0.);
  float deep = uLook.w;
  if (uLook.y > 0.) {
    for (int i=0;i<4;i++){ float t = float(i)*1.5708; vec2 j = vec2(cos(t),sin(t)); j = vec2(j.x*uSpin.x-j.y*uSpin.y, j.x*uSpin.y+j.y*uSpin.x)*uLook.y*(i%2==0?1.:.55); c += textureLod(uScene, seen(vL+bend+j,deep), log2(1.+uLook.y*46.)).rgb*.25; }
  } else {
    float w = uLook.z;
    if (uCalm > 0.) { c.r = textureLod(uScene, seen(vL+bend*(1.-w),deep), uCalm).r; c.g = textureLod(uScene, seen(vL+bend,deep), uCalm).g; c.b = textureLod(uScene, seen(vL+bend*(1.+w),deep), uCalm).b; }
    else { c.r = texture(uScene, seen(vL+bend*(1.-w),deep)).r; c.g = texture(uScene, seen(vL+bend,deep)).g; c.b = texture(uScene, seen(vL+bend*(1.+w),deep)).b; }
  }
  c = mix(c*mix(vec3(1.),uTint.rgb,min(1.,uTint.a*2.)), uTint.rgb, max(0.,uTint.a*2.-1.));
  c *= 1. - uDim*smoothstep(.55,1.,s);
  // A little light held in the glass, more towards the top, so that it always sits brighter than the room it stands in.
  c = mix(c, vec3(1.), uMilk*(.72+.28*n.y)*(1.-.45*s*s));
  // What makes the shape: a shade just inside the edge, and right on the edge a thin line of light, brightest where the light comes in and where it leaves.
  float in_ = d/max(length(vec2(length(dFdx(vL)),length(dFdy(vL))))*.7071,1e-6)/uPixel; vec2 way = n/max(s,1e-3);
  float lit = abs(dot(way,vec2(-.50,.866))), top = dot(way,vec2(-.50,.866))*.5+.5;
  c *= 1. - uEdge.y*(smoothstep(0.,uEdge.z*.35,in_)*(1.-smoothstep(uEdge.z*.35,uEdge.z,in_)))*(1.-.45*top);
  // Light that came in at the top left leaves at the bottom right.
  c += (c*.9+uHigh*.12)*pow(max(dot(n,vec2(.55,-.75)),0.),3.)*.9*uGloss;
  float F = .035 + .965*pow(1.-nv,4.);
  c = mix(c, env(reflect(-V,N)), F*uGloss) + env(reflect(-V,N))*0.02*uGloss;
  c = mix(c, mix(vec3(1.),uHigh,.15)*1.25, uEdge.x*(1.-smoothstep(uEdge.w*.55,uEdge.w,in_))*mix(.36,1.,pow(lit,1.8)));
  o = vec4(c,1.)*a;
}`;

const PAGE_VS = /* glsl */ `
layout(location=0) in vec2 aQ; uniform mat4 uView, uM; uniform vec4 uPage; // width, height, angle at the spine, bend
uniform float uSkew; out vec2 vQ; out vec3 vP, vN;
void main(){
  float s = aQ.x*uPage.x, a = uPage.z + uSkew*(aQ.y-.5), k = uPage.w/uPage.x; if (abs(k) < 1e-3) k = 1e-3;
  float f = a + k*s;
  vec3 p = vec3((sin(f)-sin(a))/k, (.5-aQ.y)*uPage.y, (cos(a)-cos(f))/k), n = vec3(-sin(f),0.,cos(f));
  vQ = aQ; vP = (uM*vec4(p,1.)).xyz; vN = mat3(uM)*n; gl_Position = uView*vec4(vP,1.);
}`;
const PAGE_FS = /* glsl */ `
in vec2 vQ; in vec3 vP, vN; uniform sampler2D uSheet; uniform vec4 uFrontUv, uBackUv; uniform float uSoft, uSpine; uniform vec4 uTint;
${ENV}
out vec4 o;
void main(){
  vec3 N = normalize(vN), V = normalize(uEye-vP); bool back = dot(N,V) < 0.; if (back) N = -N;
  vec4 at_ = back ? uBackUv : uFrontUv; vec2 q = back ? vec2(1.-vQ.x,vQ.y) : vQ;
  vec3 c = texture(uSheet, at_.xy + clamp(q,.002,.998)*at_.zw, uSoft).rgb;
  float l = dot(N,normalize(vec3(-.35,.45,.9)));
  c *= .42 + .68*max(l,0.);
  c *= 1. - uSpine*exp(-vQ.x*13.)*.55;
  float F = .04+.96*pow(1.-max(dot(N,V),0.),5.);
  c = mix(c, env(reflect(-V,N)), F*.5);
  o = vec4(c*uTint.rgb,1.)*uTint.a;
}`;

const FULL_VS = `layout(location=0) in vec2 aQ; out vec2 vUv; void main(){ vUv = aQ+.5; gl_Position = vec4(aQ*2.,0.,1.); }`;
// The six rooms. Each is drawn once a frame at half size, since they are nothing but soft light.
const SKY_FS = /* glsl */ `
in vec2 vUv; uniform float uRoom, uTime; uniform vec3 uGlow; uniform vec4 uGlowAt; out vec4 o;
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return noise(p)*.55+noise(p*2.03+7.1)*.28+noise(p*4.1+3.7)*.17; }
vec3 lin(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }
float caustic(vec2 p, float t){
  p = mod(p*6.2831,6.2831)-250.; vec2 i = p; float c = 1.;
  for (int n=0;n<4;n++){ float s = t*(1.-3.5/float(n+1)); i = p+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x)); c += 1./length(vec2(p.x/(sin(i.x+s)/.005),p.y/(cos(i.y+s)/.005))); }
  c = 1.17-pow(c/4.,1.4); return pow(abs(c),8.);
}
void main(){
  vec2 p = (vUv-.5)*vec2(16.,9.); float g = clamp(dot(vUv-vec2(.12,1.),normalize(vec2(.75,-1.)))*.95,0.,1.); vec3 c;
  if (uRoom < .5) c = lin(243.,240.,233.)*(1.012-.045*g);
  else if (uRoom < 1.5) { float d = length((p-uGlowAt.xy)/uGlowAt.zw); c = vec3(.0032,.0033,.0040) + uGlow*(.55*exp(-d*d*1.4)+.12*exp(-d*.9)); }
  else if (uRoom < 2.5) {
    c = mix(lin(255.,140.,64.), mix(lin(240.,62.,36.),lin(120.,8.,26.),smoothstep(.42,1.,g)), smoothstep(.0,.5,g));
    float w = fbm(vec2(p.x*.32+sin(p.y*.5+uTime*.6)*.5, p.y*.22-uTime*.35)); c *= .80+.42*w*1.25; c += lin(255.,150.,60.)*.35*smoothstep(.52,.86,fbm(vec2(p.x*.55+w*1.2,p.y*.3-uTime*.7)))*(1.-g*.7);
  }
  else if (uRoom < 3.5) {
    c = mix(lin(252.,253.,254.), lin(188.,204.,219.), smoothstep(.05,1.05,g));
    float w = fbm(vec2(p.x*.16-uTime*.10,p.y*.3+uTime*.02)); c *= .90+.2*smoothstep(.3,.7,w); 
  }
  else if (uRoom < 4.5) {
    c = mix(lin(72.,196.,255.), mix(lin(18.,120.,226.),lin(4.,38.,110.),smoothstep(.45,1.05,g)), smoothstep(0.,.55,g));
    c += lin(160.,232.,255.)*caustic(p*vec2(.105,.14)+vec2(uTime*.012,0.),uTime*.55+3.)*(.40-.24*g);
  }
  else {
    c = mix(lin(188.,226.,96.), mix(lin(70.,160.,58.),lin(12.,70.,38.),smoothstep(.45,1.05,g)), smoothstep(0.,.55,g));
    vec2 q = p*vec2(.26,.34)+vec2(sin(uTime*.5)*.10+p.y*.05,uTime*.03); float w = noise(q+vec2(noise(q*1.3+2.),noise(q*1.1-4.))*.9)*.7+noise(q*2.2+5.)*.3; c *= .84+.34*smoothstep(.25,.75,w);
  }
  o = vec4(c,1.);
}`;
// The room, and when it changes, the next one arriving in a circle from wherever it was asked for. Or four of them at once, one to a corner.
const ROOM_FS = /* glsl */ `
in vec2 vUv; uniform sampler2D uSkyA, uSkyB, uSkyC, uSkyD; uniform vec4 uCircle; uniform float uFour, uMelt; uniform vec4 uOpen; out vec4 o;
void main(){
  vec2 p = (vUv-.5)*vec2(16.,9.); vec3 c;
  if (uFour > .5) {
    float h = .5+.5*tanh(clamp(p.x/uMelt,-9.,9.)), v = .5+.5*tanh(clamp(p.y/uMelt,-9.,9.));
    c = texture(uSkyD,vUv).rgb;
    vec3 four = mix(mix(texture(uSkyC,vUv).rgb,texture(uSkyD,vUv).rgb,h),mix(texture(uSkyA,vUv).rgb,texture(uSkyB,vUv).rgb,h),v);
    c = four; if (uMelt > .05) c *= mix(1.,.10,smoothstep(.05,3.,uMelt)*exp(-dot(p*vec2(.11,.2),p*vec2(.11,.2))));
  } else {
    float d = length(p-uCircle.xy)-uCircle.z;
    vec2 away = normalize(p-uCircle.xy+1e-4); float rim = exp(-pow(d*1.7,2.));
    vec2 uv = vUv + away*rim*.05*vec2(1.,-1.)*sign(d);
    c = d < 0. ? texture(uSkyB,uv).rgb : texture(uSkyA,uv).rgb;
    c += rim*uCircle.w*(c*.9+.10);
  }
  o = vec4(c,1.);
}`;

const COPY_FS = `in vec2 vUv; uniform sampler2D uTex; uniform float uGain; out vec4 o; void main(){ o = texture(uTex,vUv)*uGain; }`;
const BRIGHT_FS = `in vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep; out vec4 o; void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2) c+=texture(uTex,vUv+vec2(x,y)*uStep).rgb*.25; float m=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(.95,1.9,m),1.); }`;
const BLUR_FS = `in vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep; out vec4 o; void main(){ vec3 c=texture(uTex,vUv).rgb*.1964; c+=(texture(uTex,vUv+uStep*1.4118).rgb+texture(uTex,vUv-uStep*1.4118).rgb)*.2969; c+=(texture(uTex,vUv+uStep*3.2941).rgb+texture(uTex,vUv-uStep*3.2941).rgb)*.0945; c+=(texture(uTex,vUv+uStep*5.1765).rgb+texture(uTex,vUv-uStep*5.1765).rgb)*.0104; o=vec4(c,1.); }`;
const FINISH_FS = /* glsl */ `
in vec2 vUv; uniform sampler2D uTex, uNear, uFar; uniform float uSeed, uFlash; out vec4 o;
float hash(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){
  vec3 c = texture(uTex,vUv).rgb + texture(uNear,vUv).rgb*.22 + texture(uFar,vUv).rgb*.30;
  c = mix(c, vec3(1.), uFlash);
  vec3 h = max(c-.72,0.); c = min(c,vec3(.72)) + h/(1.+h/.30);   // Bright things round off instead of clipping.
  c = mix(c*12.92, 1.055*pow(max(c,1e-5),vec3(1./2.4))-.055, step(.0031308,c));
  float g = hash(vec3(gl_FragCoord.xy,uSeed))+hash(vec3(gl_FragCoord.yx+71.,uSeed+3.))-1.;
  o = vec4(c + g*.0075,1.);
}`;

export interface Look { bend: number; frost?: number; spread?: number; deep?: number; tint?: Colour; dense?: number; gloss?: number; dim?: number; bevel?: number; milk?: number;
  calm?: number;      // How soft the things behind a letter are, so that its shape is the sharpest thing there.
  rim?: number; line?: number; shade?: number; inner?: number } // The line of light on the edge and how wide it is, the shade inside it and how far that reaches, in pixels.
export interface Written { size: number; colour: Colour; alpha?: number; soft?: number; face?: Face; tracking?: number; each?: (i: number, x: number, w: number) => { dx?: number; dy?: number; dz?: number; s?: number; sx?: number; sy?: number; rz?: number; ry?: number; a?: number; soft?: number } | null }

const FLOATS = 32;

export class Stage {
  readonly gl: WebGL2RenderingContext;
  private programs: Record<string, Program> = {};
  private scene: Target; private depth: WebGLRenderbuffer; private behind: WebGLTexture; private behindFbo: WebGLFramebuffer; private sum: Target;
  private near: Target[]; private far: Target[]; private skies = new Map<number, Target>();
  private quad: WebGLVertexArrayObject; private slabby: WebGLVertexArrayObject; private rough: WebGLVertexArrayObject; private quads: WebGLVertexArrayObject; private mesh: WebGLVertexArrayObject;
  private slabCount = 0; private roughCount = 0; private meshCount = 0;
  private buffer: WebGLBuffer; private data = new Float32Array(FLOATS * 1200);
  private view: number[] = []; private eye = [0, 0, 12]; private room: Room = { low: [0, 0, 0], high: [1, 1, 1], key: 1 };
  private jitter = [0, 0]; private spin = [1, 0]; private spread = 1;
  readonly white: WebGLTexture; text!: Sheet; glassy!: Sheet;
  readonly w: number; readonly h: number;

  constructor(canvas: HTMLCanvasElement, scale: number) {
    this.w = canvas.width = WIDTH * scale; this.h = canvas.height = HEIGHT * scale;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' })!;
    if (!gl) throw new Error('WebGL 2 is needed');
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); gl.getExtension('EXT_float_blend');
    const add = (name: string, vs: string, fs: string) => { this.programs[name] = new Program(gl, vs, fs); };
    add('slab', SLAB_VS, SLAB_FS); add('rect', RECT_VS, RECT_FS); add('glyph', GLYPH_VS, GLYPH_FS); add('picture', PICTURE_VS, PICTURE_FS); add('glass', GLASS_VS, GLASS_FS); add('page', PAGE_VS, PAGE_FS);
    add('sky', FULL_VS, SKY_FS); add('room', FULL_VS, ROOM_FS); add('copy', FULL_VS, COPY_FS); add('bright', FULL_VS, BRIGHT_FS); add('blur', FULL_VS, BLUR_FS); add('finish', FULL_VS, FINISH_FS);
    const { w, h } = this;
    this.scene = createTarget(gl, w, h, true);
    this.depth = gl.createRenderbuffer()!; gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    this.behind = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.behind); gl.texStorage2D(gl.TEXTURE_2D, 7, gl.RGBA16F, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.behindFbo = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, this.behindFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.behind, 0);
    this.sum = createTarget(gl, w, h, true);
    this.near = [0, 1].map(() => createTarget(gl, w >> 2, h >> 2, true)); this.far = [0, 1].map(() => createTarget(gl, w >> 4, h >> 4, true));
    this.buffer = gl.createBuffer()!;
    this.quad = this.shape([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5], [2], false);
    this.quads = this.shape([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5], [2], true);
    const fine = slabMesh(6), rough = slabMesh(1);
    this.slabby = this.shape(fine, [4, 4], true); this.slabCount = fine.length / 8;
    this.rough = this.shape(rough, [4, 4], true); this.roughCount = rough.length / 8;
    const grid: number[] = [], nx = 36, ny = 8;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) grid.push((x + a) / nx, (y + b) / ny);
    this.mesh = this.shape(grid, [2], false); this.meshCount = grid.length / 2;
    this.white = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, this.white); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
  }

  letters(text: string, glass: string) {
    this.text = makeSheet(this.gl, [['display', text], ['text', text]], 144, 0.16, 2048, false);
    this.glassy = makeSheet(this.gl, [['display', glass]], 300, 0.06, 2048, true);
  }

  // Pictures are stored as the screen shows them and read as light.
  picture(source: TexImageSource, width: number, height: number) {
    const { gl } = this, tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(width, height))) + 1, gl.SRGB8_ALPHA8, width, height);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic'); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return tex;
  }

  private shape(points: number[], sizes: number[], instanced: boolean) {
    const { gl } = this, vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    const stride = sizes.reduce((x, y) => x + y) * 4; let off = 0;
    sizes.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride, off); off += n * 4; });
    if (instanced) { gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); for (let i = 0; i < 8; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(2 + i, 1); } }
    gl.bindVertexArray(null);
    return vao;
  }
  private send(count: number) { const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, count * FLOATS), gl.DYNAMIC_DRAW); }
  private room_(): Uniforms { return { uLow: this.room.low, uHigh: this.room.high, uKey: this.room.key, uEye: this.eye }; }
  private full(target: Target | null, name: string, uniforms: Uniforms) {
    const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null); gl.viewport(0, 0, target?.width ?? this.w, target?.height ?? this.h);
    this.programs[name].use(uniforms); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ---- once a frame
  begin() { const { gl } = this; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sum.fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  sky(id: number, time: number, glow: Colour = [0, 0, 0], glowAt = [0, 0, 8, 5]) {
    if (!this.skies.has(id)) this.skies.set(id, createTarget(this.gl, this.w >> 1, this.h >> 1, true));
    this.gl.disable(this.gl.BLEND); this.gl.disable(this.gl.DEPTH_TEST);
    this.full(this.skies.get(id)!, 'sky', { uRoom: id, uTime: time, uGlow: glow, uGlowAt: glowAt });
  }
  skyTexture(id: number) { return this.skies.get(id)!.tex; }

  // ---- once a moment
  moment(jitter: number[], turned: number, spread: number) { this.jitter = jitter; this.spin = [Math.cos(turned), Math.sin(turned)]; this.spread = spread; const { gl } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo); gl.viewport(0, 0, this.w, this.h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); }
  light(room: Room) { this.room = room; }
  camera(eye: number[], to: number[], roll = 0, fov = 41.112) {
    const sub = (a: number[], b: number[]) => a.map((v, i) => v - b[i]), norm = (a: number[]) => { const l = Math.hypot(...a); return a.map(v => v / l); }, cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = norm(sub(eye, to)), x0 = norm(cross([0, 1, 0], z)), y0 = cross(z, x0), c = Math.cos(roll), s = Math.sin(roll), x = x0.map((v, i) => v * c + y0[i] * s), y = y0.map((v, i) => v * c - x0[i] * s);
    const f = 1 / Math.tan(fov * Math.PI / 360), near = 0.2, far = 160, fx = f * 9 / 16;
    const tx = -dot(x, eye), ty = -dot(y, eye), tz = -dot(z, eye), jx = this.jitter[0] * 2 / WIDTH, jy = this.jitter[1] * 2 / HEIGHT, A = (far + near) / (near - far), B = 2 * far * near / (near - far);
    const row = (i: number) => [fx * x[i] - jx * z[i], f * y[i] - jy * z[i], A * z[i], -z[i]];
    this.view = [...row(0), ...row(1), ...row(2), fx * tx - jx * tz, f * ty - jy * tz, A * tz + B, -tz];
    this.eye = eye;
    return { x, y, z };
  }
  // Where a point is on the picture, in the same 16 by 9 units as the frame.
  project(p: number[]) { const v = this.view, w = v[3] * p[0] + v[7] * p[1] + v[11] * p[2] + v[15]; return [(v[0] * p[0] + v[4] * p[1] + v[8] * p[2] + v[12]) / w * 8, (v[1] * p[0] + v[5] * p[1] + v[9] * p[2] + v[13]) / w * 4.5, w]; }

  backdrop(a: number, b: number, circle = [0, 0, -10, 0]) { const { gl } = this; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); const s = (id: number, unit: number) => ({ tex: this.skyTexture(id), unit }); this.full(this.scene, 'room', { uSkyA: s(a, 0), uSkyB: s(b, 1), uSkyC: s(a, 2), uSkyD: s(a, 3), uCircle: circle, uFour: 0, uMelt: 0.01 }); gl.enable(gl.BLEND); }
  corners(ids: number[], melt: number) { const { gl } = this; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); this.full(this.scene, 'room', { uSkyA: { tex: this.skyTexture(ids[0]), unit: 0 }, uSkyB: { tex: this.skyTexture(ids[1]), unit: 1 }, uSkyC: { tex: this.skyTexture(ids[2]), unit: 2 }, uSkyD: { tex: this.skyTexture(ids[3]), unit: 3 }, uCircle: [0, 0, 0, 0], uFour: 1, uMelt: melt }); gl.enable(gl.BLEND); }
  clip(x0: number, y0: number, x1: number, y1: number) { const { gl, w, h } = this; gl.enable(gl.SCISSOR_TEST); const a = Math.round((x0 / 16 + 0.5) * w), b = Math.round((y0 / 9 + 0.5) * h); gl.scissor(a, b, Math.max(0, Math.round((x1 / 16 + 0.5) * w) - a), Math.max(0, Math.round((y1 / 9 + 0.5) * h) - b)); }
  unclip() { this.gl.disable(this.gl.SCISSOR_TEST); }
  clearDepth() { this.gl.depthMask(true); this.gl.clear(this.gl.DEPTH_BUFFER_BIT); }

  rects(list: Rect[], tested = false) {
    if (!list.length) return;
    const { gl, data } = this;
    list.forEach((r, i) => { const p = r.pose, o = i * FLOATS; data.set([p[0], p[1], p[2], r.w, p[3], p[4], p[5], r.h, p[6], p[7], p[8], Math.min(r.r, r.w / 2, r.h / 2), p[9], p[10], p[11], r.soft, 0, 0, 0, 0, 0, 0, 0, 0, ...r.colour, r.alpha, 0, 0, 0, 0], o); });
    this.send(list.length);
    if (tested) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    this.programs.rect.use({ uView: this.view }); gl.bindVertexArray(this.quads); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list.length);
  }
  slabs(list: Slab[], front: WebGLTexture, back: WebGLTexture = front, more: { mode?: number; edge?: Colour; behind?: Colour; shade?: number; round?: number; rough?: boolean; lampAt?: number[]; lampOf?: number[] } = {}) {
    if (!list.length) return;
    const { gl, data } = this, whole = [0, 0, 1, 1];
    list.forEach((s, i) => {
      const p = s.pose, o = i * FLOATS, f = s.front ?? whole, b = s.back ?? f, t = s.tint ?? [1, 1, 1];
      data.set([p[0], p[1], p[2], s.w, p[3], p[4], p[5], s.h, p[6], p[7], p[8], s.r, p[9], p[10], p[11], s.d, f[0], f[1], f[2], f[3], b[0], b[1], b[2], b[3], t[0], t[1], t[2], s.alpha ?? 1, (s.upright ? 1 : 0) + 2 * (s.corner ?? 0), s.soft ?? -0.35, s.gloss ?? 1, s.bevel ?? 1], o);
    });
    this.send(list.length);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    this.programs.slab.use({ uView: this.view, ...this.room_(), uFront: { tex: front, unit: 0 }, uBack: { tex: back, unit: 1 }, uMode: more.mode ?? 0, uEdge: more.edge ?? [0.35, 0.36, 0.38], uBehind: more.behind ?? [1, 1, 1], uShade: more.shade ?? 0.8, uRound: more.round ?? 0, uRes: [this.w, this.h], ...(more.lampAt ? { uLampAt: more.lampAt, uLampOf: more.lampOf! } : {}) });
    gl.bindVertexArray(more.rough ? this.rough : this.slabby); gl.drawArraysInstanced(gl.TRIANGLES, 0, more.rough ? this.roughCount : this.slabCount, list.length);
  }
  image(p: Pose, w: number, h: number, tex: WebGLTexture, alpha = 1, soft = 0, tint: Colour = [1, 1, 1], tested = true) {
    const { gl } = this; if (alpha <= 0.002) return;
    if (tested) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.programs.picture.use({ uView: this.view, uM: mat4(p), uSize: [w, h], uPicture: { tex, unit: 0 }, uTint: [...tint, alpha], uSoft: soft - 0.3 });
    gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  page(p: Pose, w: number, h: number, angle: number, bend: number, skew: number, tex: WebGLTexture, front: number[], back: number[], soft = 0, spine = 1, alpha = 1, tint: Colour = [1, 1, 1]) {
    const { gl } = this; gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    this.programs.page.use({ uView: this.view, ...this.room_(), uM: mat4(p), uPage: [w, h, angle, bend], uSkew: skew, uSheet: { tex, unit: 0 }, uFrontUv: front, uBackUv: back, uSoft: soft - 0.4, uSpine: spine, uTint: [...tint, alpha] });
    gl.bindVertexArray(this.mesh); gl.drawArrays(gl.TRIANGLES, 0, this.meshCount);
  }

  // A line of lettering. Its pose is the middle of its baseline; `each` moves the letters one by one.
  width(text: string, size: number, face: Face = 'display', tracking = face === 'display' ? -0.02 : 0) { return measure(text, tracking, FONTS[face]).width * size; }
  write(text: string, p: Pose, style: Written, align = 0, tested = false) {
    const { gl, data } = this, face = style.face ?? 'display', line = measure(text, style.tracking ?? (face === 'display' ? -0.02 : 0), FONTS[face]), z = style.size;
    let n = 0;
    line.glyphs.forEach((g, i) => {
      const cell = this.text.cells.get(face + g.ch); if (!cell) return;
      const x = (g.x + g.w / 2 - line.width * (0.5 + align / 2)) * z, e = style.each ? style.each(i, x, g.w * z) : {}; if (!e) return;
      const a = (style.alpha ?? 1) * (e.a ?? 1); if (a <= 0.002) return;
      const s = z * (e.s ?? 1), m = mul(p, pose(x + (e.dx ?? 0), e.dy ?? 0, e.dz ?? 0, 0, e.ry ?? 0, e.rz ?? 0)), sx = s * (e.sx ?? 1), sy = s * (e.sy ?? 1);
      data.set([m[0] * sx, m[1] * sx, m[2] * sx, cell.w, m[3] * sy, m[4] * sy, m[5] * sy, cell.h, m[6], m[7], m[8], 0, m[9], m[10], m[11], 0, ...cell.uv, 0, 0, 0, 0, ...style.colour, a, e.soft ?? style.soft ?? 0, cell.oy, 0, 0], n++ * FLOATS);
    });
    if (!n) return;
    this.send(n);
    if (tested) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    this.programs.glyph.use({ uView: this.view, uSheet: { tex: this.text.tex, unit: 0 } });
    gl.bindVertexArray(this.quads); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }

  // ---- glass. `look` first: it takes what has been drawn so far as the thing to be seen through it.
  look(frosted: boolean) {
    const { gl, w, h } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.scene.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.behindFbo); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.behind); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, frosted ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (frosted) gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.fbo);
  }
  private glass(p: Pose, box: number[], uv: number[], rise: number, l: Look) {
    const { gl } = this; gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
    this.programs.glass.use({ uView: this.view, ...this.room_(), uM: mat4(p), uBox: box, uUv: uv, uRise: rise, uLook: [l.bend, l.frost ?? 0, (l.spread ?? 0.12) * (1 + 0.5 * this.spread), l.deep ?? 0.3], uTint: [...(l.tint ?? [1, 1, 1]), l.dense ?? 0], uGloss: l.gloss ?? 1, uDim: l.dim ?? 0.35, uMilk: l.milk ?? 0, uCalm: l.calm ?? 0, uPixel: this.h / HEIGHT, uEdge: [l.rim ?? 0.9, l.shade ?? 0.4, l.inner ?? 16, l.line ?? 3.2], uSpin: this.spin, uShape: { tex: this.glassy.tex, unit: 1 }, uScene: { tex: this.behind, unit: 0 } });
    gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  glassBox(p: Pose, w: number, h: number, r: number, l: Look) { if (w > 0.001 && h > 0.001) this.glass(p, [w / 2, h / 2, Math.min(r, w / 2, h / 2), l.bevel ?? 0.2], [0, 0, 0, 0], 0, l); }
  // One glass letter, a unit em high in its own pose.
  glassLetter(ch: string, p: Pose, l: Look) { const c = this.glassy.cells.get('display' + ch)!; this.glass(p, [c.w / 2, c.h / 2, 0, 0], c.uv, c.oy, l); }
  // Its shadow, thrown on whatever flat thing the pose lies in.
  letterShadow(ch: string, p: Pose, colour: Colour, alpha: number, soft = 0.12) { this.write(ch, p, { size: 1, colour, alpha, soft }); }

  keep(gain: number) { const { gl } = this; gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.full(this.sum, 'copy', { uTex: { tex: this.scene.tex, unit: 0 }, uGain: gain }); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
  finish(seed: number, flash: number) {
    const { gl } = this; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    const { sum, near, far } = this, t = (x: Target) => ({ tex: x.tex, unit: 0 });
    this.full(near[0], 'bright', { uTex: t(sum), uStep: [1 / sum.width, 1 / sum.height] });
    this.full(near[1], 'blur', { uTex: t(near[0]), uStep: [1 / near[0].width, 0] }); this.full(near[0], 'blur', { uTex: t(near[1]), uStep: [0, 1 / near[0].height] });
    this.full(far[0], 'copy', { uTex: t(near[0]), uGain: 1 });
    for (let i = 0; i < 2; i++) { this.full(far[1], 'blur', { uTex: t(far[0]), uStep: [(1 + i) / far[0].width, 0] }); this.full(far[0], 'blur', { uTex: t(far[1]), uStep: [0, (1 + i) / far[0].height] }); }
    this.full(null, 'finish', { uTex: { tex: sum.tex, unit: 0 }, uNear: { tex: near[0].tex, unit: 1 }, uFar: { tex: far[0].tex, unit: 2 }, uSeed: seed % 97, uFlash: flash });
  }
}

// A rounded slab with a bevel, as corner, direction round the corner, and ring (set in, side, which face).
function slabMesh(steps: number) {
  const out: number[] = [], ring: number[][] = [];
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= steps; k++) { const a = (a0 + k / steps) * Math.PI / 2; ring.push([sx, sy, Math.cos(a), Math.sin(a)]); }
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    for (const [side, kind] of [[1, 0], [-1, 2]]) out.push(0, 0, 0, 0, 0, side, kind, 0, ...a, 1, side, kind, 0, ...b, 1, side, kind, 0);
    const strip = (p: number[], q: number[]) => { for (const [c, r] of [[a, p], [b, p], [a, q], [b, p], [b, q], [a, q]]) out.push(...c, ...r); };
    strip([1, 1, 1, 0], [0, 1, 1, 0]); strip([0, 1, 1, 0], [0, -1, 1, 0]); strip([0, -1, 1, 0], [1, -1, 1, 0]);
  }
  return out;
}
