// Positions are in film pixels (1920 x 1080, y down) unless a comment says otherwise. `jit` moves each sub-frame by a fraction of a
// pixel, so averaging the sub-frames smooths edges as well as motion.

export const FULL_VERT = `
out vec2 p;
void main(){
  vec2 a = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  p = vec2(a.x, 1. - a.y) * vec2(1920., 1080.);
  gl_Position = vec4(a * 2. - 1., 0., 1.);
}`;

// One dot dividing into a lattice. Every division folds the plane into cells and draws two dots pulling apart inside each.
export const SPLIT_FRAG = `
in vec2 p; out vec4 o;
uniform vec2 jit, cell, shift, off; uniform float r, k, zoom, spin, res; uniform vec3 color;
void main(){
  vec2 q = (p + jit - vec2(960., 540.)) / zoom;
  float c = cos(spin), s = sin(spin); q = mat2(c, s, -s, c) * q;
  vec2 d = q - (floor(q / cell + shift) + .5 - shift) * cell;
  float a = length(d - off) - r, b = length(d + off) - r;
  float h = max(k - abs(a - b), 0.) / max(k, 1e-4);
  float dist = min(a, b) - h * h * k * .25;
  o = vec4(color, 1.) * clamp(.5 - dist * zoom * res, 0., 1.);
}`;

// A halftone screen. Each texel of "dots" is one dot: radius, how much of the photo it shows, and its offset.
export const DOTS_FRAG = `
in vec2 p; out vec4 o;
uniform sampler2D dots, photo; uniform vec2 jit, grid; uniform vec4 card; uniform vec3 color; uniform float pitch, res, alpha;
void main(){
  vec2 q = p + jit - vec2(960., 540.);
  ivec2 at = ivec2(floor(q / pitch + grid * .5));
  float cover = 0., show = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 i = at + ivec2(x, y);
    if (i.x < 0 || i.y < 0 || i.x >= int(grid.x) || i.y >= int(grid.y)) continue;
    vec4 d = texelFetch(dots, i, 0);
    if (d.x < .05) continue;
    vec2 c = (vec2(i) + .5 - grid * .5) * pitch + d.zw;
    float a = clamp(.5 + (d.x - length(q - c)) * res, 0., 1.) * min(1., d.x * 2.);
    if (a > cover) { cover = a; show = d.y; }
  }
  vec3 tint = color;
  if (show > 0.) tint = mix(color, texture(photo, (p + jit - card.xy) / card.zw).rgb, show);
  o = vec4(tint, 1.) * cover * alpha;
}`;

// A soft or sharp rounded rectangle, with an optional left edge that hides everything before it.
export const RECT_FRAG = `
in vec2 p; out vec4 o;
uniform vec2 jit; uniform vec4 rect, color; uniform float radius, blur, from;
void main(){
  vec2 q = p + jit, h = rect.zw * .5;
  vec2 d = abs(q - rect.xy - h) - h + radius;
  float s = min(max(d.x, d.y), 0.) + length(max(d, 0.)) - radius;
  float a = blur > 0. ? 1. - smoothstep(-blur, blur, s) : clamp(.5 - s, 0., 1.);
  a *= clamp(q.x - from + .5, 0., 1.) * color.a;
  o = vec4(color.rgb * a, a);
}`;

export const CARD_VERT = `
layout(location=0) in vec4 pos; layout(location=1) in vec3 data;
out vec2 uv; out float fog;
void main(){ uv = data.xy; fog = data.z; gl_Position = pos; }`;
export const CARD_FRAG = `
in vec2 uv; in float fog; out vec4 o;
uniform sampler2D image; uniform vec2 size; uniform float radius, from, sheen; uniform vec3 haze;
void main(){
  vec2 q = (uv - .5) * size, d = abs(q) - size * .5 + radius;
  float s = min(max(d.x, d.y), 0.) + length(max(d, 0.)) - radius;
  float w = max(fwidth(s), 1e-4);
  float a = clamp(.5 - s / w, 0., 1.) * step(from, gl_FragCoord.x);
  vec3 c = texture(image, uv, -.6).rgb;
  c += sheen * .10 * smoothstep(-3. * w, 0., s);
  c = mix(c, haze, fog);
  o = vec4(c * a, a);
}`;

export const LAYER_FRAG = `
in vec2 p; out vec4 o; uniform sampler2D layer;
void main(){ o = texture(layer, p / vec2(1920., 1080.)); }`;

// The A in glass: its outline as a distance field, given depth and rounded edges, then ray marched. Light bends in, travels through and
// bends out again, and what it finds is the type behind.
export const GLASS_FRAG = `
in vec2 p; out vec4 o;
uniform sampler2D field, back; uniform vec2 jit; uniform vec3 place; uniform float size, dye, shade, lift; uniform mat3 turn; uniform vec3 color, dyeAt;
const float F = 1600., H = .235, R = .17;

float shape(vec2 q){
  vec2 c = clamp(q, -1.46, 1.46);
  return texture(field, c / 3. + .5).r + length(q - c);
}
float map(vec3 q){
  vec2 w = vec2(shape(q.xy) + R, abs(q.z) - H + R);
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - R;
}
vec3 normal(vec3 q){
  vec2 e = vec2(1., -1.) * .006;
  return normalize(e.xyy * map(q + e.xyy) + e.yyx * map(q + e.yyx) + e.yxy * map(q + e.yxy) + e.xxx * map(q + e.xxx));
}
// A photographer's light tent: white walls, two softboxes, black flags that draw the edges, and one Signal gel.
vec3 tent(vec3 d){
  float up = -d.y;
  vec3 c = mix(vec3(.50, .505, .51), vec3(.97), smoothstep(-.75, .55, up));
  c = mix(c, vec3(.06, .062, .066), .92 * smoothstep(.17, .07, abs(d.x + .62 - up * .18)));
  c = mix(c, vec3(.09, .09, .095), .80 * smoothstep(.12, .04, abs(d.x - .78 + up * .1)));
  c += 1.6 * smoothstep(.30, .22, abs(d.x - .30)) * smoothstep(.42, .30, abs(up - .52));
  c += 1.0 * smoothstep(.09, .05, abs(d.x + .30)) * smoothstep(.7, .5, abs(up - .1));
  c += vec3(1.5, .30, .02) * smoothstep(.34, .0, length(vec2(d.x - .93, up + .22)));
  return c;
}
vec3 behind(vec3 at, vec3 d){
  if (d.z > -.05) return tent(d);
  vec3 hit = at + d * (-at.z / d.z);
  vec2 s = place.xy + hit.xy;
  vec2 uv = vec2(s.x / 1920., 1. - s.y / 1080.);
  vec2 e = smoothstep(vec2(-.12), vec2(.0), uv) * smoothstep(vec2(1.12), vec2(1.), uv);
  return mix(tent(d) * .9, texture(back, clamp(uv, .001, .999)).rgb, e.x * e.y);
}
void main(){
  vec2 s = p + jit - place.xy;
  vec3 ro = vec3(-place.xy + vec2(960., 540.), F), rd = normalize(vec3(s, 0.) - ro);
  ro.z -= place.z;
  mat3 inv = transpose(turn);
  vec3 o3 = inv * ro / size, d3 = inv * rd;
  o = vec4(0.);

  // The shadow it throws on the type.
  vec2 sh = s - vec2(26., 54.) * lift;
  float cx = max(length(turn[0].xy), .12);
  float sd = shape(vec2(dot(sh, turn[0].xy) / cx / cx, dot(sh, turn[1].xy)) / size);
  float soft = shade * .26 * pow(smoothstep(.52, -.30, sd), 1.5);
  o = vec4(vec3(.09, .06, .05) * soft, soft);

  float b = dot(o3, d3), disc = b * b - dot(o3, o3) + 2.2;
  if (disc < 0.) return;
  float t = max(0., -b - sqrt(disc)), far = -b + sqrt(disc);
  bool hit = false;
  for (int i = 0; i < 56; i++) {
    float d = map(o3 + d3 * t);
    if (d < .0016) { hit = true; break; }
    t += d * .92;
    if (t > far) break;
  }
  if (!hit) return;
  vec3 q = o3 + d3 * t, n = normal(q);
  vec3 in3 = refract(d3, n, 1. / 1.46);
  vec3 x = q - n * .012;
  float run = 0.;
  for (int i = 0; i < 40; i++) {
    float d = -map(x + in3 * run);
    if (d < .0016 && i > 1) break;
    run += max(d * .92, .006);
  }
  vec3 x2 = x + in3 * run, n2 = -normal(x2);
  vec3 world = turn * x2 * size; world.z += place.z;
  vec3 c = vec3(0.);
  for (int k = 0; k < 3; k++) {
    float ior = k == 0 ? 1.415 : k == 1 ? 1.46 : 1.52;
    vec3 out3 = refract(in3, n2, ior);
    vec3 seen = dot(out3, out3) < .01 ? tent(turn * reflect(in3, n2)) : behind(world, normalize(turn * out3));
    c[k] = seen[k];
  }
  c *= exp(-run * vec3(.19, .15, .13));
  float facing = clamp(-dot(d3, n), 0., 1.);
  float fresnel = .04 + .96 * pow(1. - facing, 5.);
  vec3 mirror = tent(turn * reflect(d3, n));
  c = mix(c, mirror, clamp(fresnel + .05, 0., 1.));
  c += .55 * pow(max(dot(turn * reflect(d3, n), normalize(vec3(-.35, -.75, .62))), 0.), 60.);

  float wet = smoothstep(.0, -.35, length(q - dyeAt) - dye * 3.2);
  vec3 ink = color * (.82 + .30 * facing) + .22 * pow(max(mirror - .8, 0.), vec3(1.));
  c = mix(c, mix(c * vec3(1., .22, .08), ink, .55 + .45 * smoothstep(.3, .9, dye)), wet);
  o = vec4(clamp(c, 0., 1.), 1.);
}`;

export const ADD_FRAG = `
in vec2 p; out vec4 o; uniform sampler2D frame; uniform float weight;
void main(){
  vec3 c = texture(frame, vec2(p.x / 1920., 1. - p.y / 1080.)).rgb;
  c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c));
  o = vec4(c * weight, weight);
}`;
export const SHOW_FRAG = `
in vec2 p; out vec4 o; uniform sampler2D sum; uniform float seed;
float rnd(vec2 q){ vec3 v = fract(vec3(q.xyx) * .1031); v += dot(v, v.yzx + 33.33); return fract((v.x + v.y) * v.z); }
void main(){
  vec4 s = texture(sum, vec2(p.x / 1920., 1. - p.y / 1080.));
  vec3 c = s.rgb / s.a;
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float n = rnd(gl_FragCoord.xy + seed * 17.13) + rnd(gl_FragCoord.xy + 91.7 + seed * 5.7) - 1.;
  o = vec4(c + n * 1.1 / 255., 1.);
}`;
