/* Our universe: light is straight in the coordinates that grow with space. Each ray passes galaxies and ends on the glow of
   the hot beginning. */
#include "./window.glsl"
uniform vec3 eyeAt;    /* in billions of light years of today */
uniform vec4 era;      /* the scale of space and the way of light, now and when space became clear */
uniform highp sampler2D growth; /* the scale of space by the way of light */
uniform float end;
const float CELL = 1.9;
/* No galaxy before space had a twentieth of its size of today. */
const float FIRST = 0.055;

float scaleAt(float eta) {
  float x = clamp(eta / end, 0.0, 1.0) * float(textureSize(growth, 0).x - 1);
  int i = int(x);
  return mix(texelFetch(growth, ivec2(i, 0), 0).r, texelFetch(growth, ivec2(i + 1, 0), 0).r, x - float(i));
}
float cloud(vec3 x) {
  vec3 i = floor(x), f = smoothstep(0.0, 1.0, x - i);
  vec4 a = vec4(hash4(i).x, hash4(i + vec3(1, 0, 0)).x, hash4(i + vec3(0, 1, 0)).x, hash4(i + vec3(1, 1, 0)).x);
  vec4 b = vec4(hash4(i + vec3(0, 0, 1)).x, hash4(i + vec3(1, 0, 1)).x, hash4(i + vec3(0, 1, 1)).x, hash4(i + vec3(1, 1, 1)).x);
  vec4 c = mix(a, b, f.z);
  vec2 d = mix(c.xz, c.yw, f.x);
  return mix(d.x, d.y, f.y);
}

/* A spiral seen from the side on which it happens to lie; `blur` is how wide a pixel is there. */
vec3 galaxy(vec3 off, vec3 d, vec4 one, vec4 two, float blur, float redder) {
  vec3 axis = normalize(two.xyz - 0.5), across = normalize(cross(axis, d));
  float size = 0.085 * (0.35 + two.w * two.w), flatter = mix(0.25, 1.0, abs(dot(axis, d)));
  vec2 p = vec2(dot(off, across), dot(off, cross(across, d)) / flatter) / size;
  float fine = blur / size, r2 = dot(p, p) / (1.0 + fine * fine);
  if (r2 > 9.0) return vec3(0);
  float arms = 0.75 + 0.5 * sin(2.0 * atan(p.y, p.x) - 5.0 * log(sqrt(r2) + 0.05) + 6.0 * one.w);
  float body = (1.6 * exp(-26.0 * r2) + arms * exp(-3.2 * r2)) / (1.0 + 0.6 * fine * fine);
  return blackBody(max(450.0, mix(4300.0, 9800.0, one.w) / redder)) * body;
}

void main() {
  vec2 q = place();
  if (beyond(q)) { colour = vec4(0, 0, 0, 1); return; }
  float w;
  vec3 d = look(q, w), light = vec3(0);
  float pixel = max(length(dFdx(d)), length(dFdy(d))), deep = era.y - era.w;
  /* From cell to cell of a grid, in each of which chance puts two galaxies. */
  vec3 at = eyeAt / CELL, cell = floor(at), back = 1.0 / (abs(d) + 1e-9), way = sign(d), next = (way * (cell - at) + 0.5 * way + 0.5) * back;
  float gone = 0.0;
  for (int i = 0; i < 96 && gone * CELL < deep; i++) {
    for (int k = 0; k < 2; k++) {
      vec4 one = hash4(1.7 * cell + 91.0 * float(k) + 3.0), two = hash4(cell + 47.0 * float(k) + 11.0);
      vec3 v = (cell + 0.2 + 0.6 * one.xyz) * CELL - eyeAt;
      float far = dot(v, d);
      if (far < 0.05 || far > deep) continue;
      float scale = scaleAt(era.y - far);
      if (scale < FIRST) continue;
      light += 2.2 * smoothstep(FIRST, 2.5 * FIRST, scale) * galaxy(v - d * far, d, one, two, pixel * far, w * era.x / scale);
    }
    if (next.x < next.y && next.x < next.z) { gone = next.x; next.x += back.x; cell.x += way.x; }
    else if (next.y < next.z) { gone = next.y; next.y += back.y; cell.y += way.y; }
    else { gone = next.z; next.z += back.z; cell.z += way.z; }
  }
  /* The glow: 2970 K when space became clear, with its unevenness shown ten thousand times too strong. */
  vec3 x = (eyeAt + d * deep) * 0.9;
  float uneven = 0.5 * cloud(x) + 0.3 * cloud(2.3 * x + 5.0) + 0.2 * cloud(5.1 * x + 9.0);
  float T = 2970.0 * era.z / era.x / w * (1.0 + 0.16 * (uneven - 0.5));
  /* The eye gets used to the dark, as far as it can. */
  vec3 glow = blackBody(T);
  float even = luminance(blackBody(2970.0 * era.z / era.x));
  light += smoothstep(560.0, 1100.0, T) * 0.42 * glow / luminance(blackBody(2970.0)) * pow(luminance(blackBody(2970.0)) / max(even, 1e-9), 0.86);
  light += tint * vec3(.05, .022, .01) * (0.3 + 1.4 * uneven * uneven);
  show(q, light);
}
