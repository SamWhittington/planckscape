/* Spaces that change, and the axis of a rotating hole. What one sees there is round: a table tells for each angle from the
   direction outwards where the light comes from. First row: the angle that it went round, its frequency there, its fate,
   and the light that it picked up. Second row: by how much space has turned it, two radii at which it passed the plane of the
   gas, and where between this entry and the next the fate changes. */
#include "./window.glsl"
#include "../../look/gas.glsl"
uniform highp sampler2D rays;
uniform vec3 disc;
uniform float glow;

void main() {
  vec2 q = place();
  if (beyond(q)) { colour = vec4(0, 0, 0, 1); return; }
  float w;
  vec3 d = look(q, w);
  float up = dot(d, outwards);
  vec3 t = d - outwards * up;
  float side = length(t);
  t = side > 1e-6 ? t / side : vec3(0);
  int last = textureSize(rays, 0).x - 1;
  float at = atan(side, up) / 3.14159265 * float(last);
  int i = min(int(at), last - 1);
  float f = at - float(i);
  vec4 a = texelFetch(rays, ivec2(i, 0), 0), b = texelFetch(rays, ivec2(i + 1, 0), 0);
  vec4 a2 = texelFetch(rays, ivec2(i, 1), 0), b2 = texelFetch(rays, ivec2(i + 1, 1), 0);
  if (a.z != b.z) {
    if (f < a2.w) { b = a; b2 = a2; }
    else { a = b; a2 = b2; }
  }
  vec4 ray = mix(a, b, f);
  float E = w * ray.y, turn = mix(a2.x, b2.x, f);
  int fate = int(a.z);
  t = t * cos(turn) + cross(outwards, t) * sin(turn);
  vec3 x = outwards * cos(ray.x) + t * sin(ray.x), light = vec3(0);
  float through = 1.0;
  if (disc.x > 0.0) {
    vec3 e1 = normalize(cross(outwards, vec3(0, 1, 0))), e2 = cross(outwards, e1), on = t;
    for (int k = 0; k < 2; k++) {
      vec2 R = vec2(k == 0 ? a2.y : a2.z, k == 0 ? b2.y : b2.z);
      if (min(R.x, R.y) > 0.0) {
        float r = mix(R.x, R.y, f);
        if (r > disc.y && r < disc.z) {
          vec4 g = shine(r, atan(dot(on, e2), dot(on, e1)), vec2(E, 0), disc.y, disc.z);
          light += bright.y * through * g.rgb;
          through *= 1.0 - g.a;
        }
      }
      on = -on;
    }
  }
  light += glow * pow(max(ray.w, 0.0), 1.7) * mix(vec3(1, .5, .16), vec3(1, .82, .52), smoothstep(0.3, 2.5, ray.w)) / max(w, 0.05);
  float shift = 1.0 / max(abs(E), 1e-4);
  if (fate >= 10) light += through * skyOf(fate - 10, x, shift);
  else if (fate == 1) light += through * unknown(x, dFdx(x) * fine / lens.z, dFdy(x) * fine / lens.z, 0.22);
  else if (fate == 3) light += through * vec3(1, .36, .14) * 0.9;
  else if (fate == 2) {
    /* The surface of the star: 5800 K, with cells that are drawn, as fine as the picture can show. */
    float page = max(length(dFdx(x)), length(dFdy(x))) * fine / lens.z, grain = 0.0, sum = 0.0, k = 7.0;
    for (int i = 0; i < 8; i++) {
      float part = (i < 2 ? 0.6 : 1.0) * smoothstep(0.55, 0.2, page * k);
      float n = noise(x * k + float(i) * 7.3);
      grain += part * (i % 2 == 0 ? n : 1.0 - abs(2.0 * n - 1.0));
      sum += part + 0.02;
      k *= 1.9;
    }
    grain = smoothstep(0.25, 0.75, grain / sum);
    light += blackBody(5800.0 * shift * (0.86 + 0.2 * grain)) * (0.55 + 0.9 * grain);
  }
  show(q, closing(light, d));
}
