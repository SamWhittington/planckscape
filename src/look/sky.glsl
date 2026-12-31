/* The real night sky, from the direction v (galactic: x to the centre of the Milky Way, z to its north
   pole): 9096 catalogued stars, the glow of the Milky Way, and faint stars strewn by chance as densely
   as it glows. `dx` and `dy` are the changes of v from pixel to pixel. A star is a point: where space
   magnifies, it is not larger but brighter. `shift` is the ratio of the frequency seen to that sent. */
#include "planck.glsl"
uniform sampler2D glowMap;
uniform highp sampler2D starCells, starList;
const float CELLS = 96.0;

vec2 octahedral(vec3 v) {
  vec2 o = v.xy / (abs(v.x) + abs(v.y) + abs(v.z));
  return v.z < 0.0 ? (1.0 - abs(o.yx)) * mix(vec2(-1), vec2(1), step(0.0, o)) : o;
}
vec3 fromOctahedral(vec2 o) {
  vec3 v = vec3(o, 1.0 - abs(o.x) - abs(o.y));
  if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * mix(vec2(-1), vec2(1), step(0.0, v.xy));
  return normalize(v);
}
float luminance(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec4 hash4(vec3 p) {
  vec4 q = fract(vec4(p.xyzx) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  q += dot(q, q.wzxy + 33.33);
  return fract((q.xxyz + q.yzzw) * q.zywx);
}

vec3 glowAt(vec3 v) {
  vec2 uv = vec2(0.5 - atan(v.y, v.x) / 6.283185307, 0.5 + asin(clamp(v.z, -1.0, 1.0)) / 3.141592654);
  vec3 c = textureLod(glowMap, uv, 0.0).rgb;
  return c * c;
}

/* The light that a point of light at s leaves in this pixel, per unit of its flux. */
float point(vec3 s, vec3 v, vec3 dx, vec3 dy, float area) {
  vec3 d = s - v;
  float a = dot(dx, dx), b = dot(dx, dy), c = dot(dy, dy), e = dot(d, dx), f = dot(d, dy);
  float det = max(a * c - b * b, 1e-24);
  vec2 px = vec2(c * e - b * f, a * f - b * e) / det;
  float r2 = dot(px, px);
  return r2 > 16.0 ? 0.0 : exp(-r2 / 1.1) / (3.456 * area);
}

vec3 sky(vec3 v, vec3 dx, vec3 dy, float shift) {
  vec3 warm = blackBody(5200.0 * shift) / blackBody(5200.0);
  vec3 glow = glowAt(v);
  /* Between the stars the sky is dark, but not as dark as a hole. */
  vec3 light = (0.16 * glow + 3e-4) * warm;
  float area = max(length(cross(dx, dy)), 1e-10);
  /* Where a pixel holds many cells, or its neighbours see another part of the sky, its stars are a
     part of the glow. */
  float fine = smoothstep(4e-4, 4e-5, area) * smoothstep(0.03, 0.01, max(length(dx), length(dy)));
  if (fine <= 0.0) return light;
  vec2 o = 0.5 + 0.5 * octahedral(v);

  vec2 base = floor(o * CELLS - 0.5);
  for (int k = 0; k < 4; k++) {
    vec2 cell = base + vec2(k & 1, k >> 1);
    if (cell.x < 0.0 || cell.x >= CELLS) cell = vec2(clamp(cell.x, 0.0, CELLS - 1.0), CELLS - 1.0 - cell.y);
    if (cell.y < 0.0 || cell.y >= CELLS) cell = vec2(CELLS - 1.0 - cell.x, clamp(cell.y, 0.0, CELLS - 1.0));
    vec2 run = texelFetch(starCells, ivec2(cell), 0).rg;
    for (int i = int(run.x); i < int(run.x + run.y); i++) {
      vec4 s = texelFetch(starList, ivec2(i & 127, i >> 7), 0);
      float T = floor(s.w), flux = fract(s.w);
      vec3 colour = blackBody(T * shift) / max(luminance(blackBody(T)), 1e-6);
      light += fine * flux * 6e-6 * colour * point(s.xyz, v, dx, dy, area);
    }
  }

  float dense = 0.03 + 1.6 * luminance(glow);
  for (int layer = 0; layer < 2; layer++) {
    float n = layer == 0 ? 420.0 : 900.0;
    vec2 at = o * n, corner = floor(at - 0.5);
    for (int k = 0; k < 4; k++) {
      vec2 cell = corner + vec2(k & 1, k >> 1);
      vec4 h = hash4(vec3(cell, float(layer) + 1.0));
      if (h.x > dense) continue;
      vec3 s = fromOctahedral((cell + 0.15 + 0.7 * h.yz) / n * 2.0 - 1.0);
      float flux = (layer == 0 ? 9e-8 : 3e-8) * (0.3 + 3.0 * pow(h.w, 6.0));
      vec3 colour = blackBody(mix(3600.0, 9500.0, fract(h.w * 57.0)) * shift);
      light += fine * flux * colour * point(s, v, dx, dy, area);
    }
  }
  return light;
}
