/* A space that does not change: each ray is followed here, through all its horizons. */
#include "./window.glsl"
#include "../../look/gas.glsl"
#include "../../causal/light.ts"
uniform vec4 law;
uniform float growth;
uniform bool alone;    /* there is only one world */
uniform vec4 shape;    /* the throat, the size of the space, how far rays are followed, and the speed upwards */
uniform vec4 horizons;
uniform vec2 eyeAt;    /* the radius and the energy of the traveller */
uniform ivec3 tile;    /* where in the diagram they are, and what r = 0 is */
uniform vec3 disc;     /* whether there is gas, and from where to where */
uniform vec3 pole;     /* the axis round which it goes */

void main() {
  vec2 q = place();
  if (beyond(q)) { colour = vec4(0, 0, 0, 1); return; }
  float w;
  vec3 d = look(q, w);
  float c = -dot(d, outwards);
  vec3 t = d + outwards * c;
  float side = length(t), r = eyeAt.x;
  t = side > 1e-6 ? t / side : vec3(0);
  float E = w * (eyeAt.y + c * shape.w), l = w * around(r, shape.x) * side;
  /* Where the ray meets the plane of the gas: after this angle, and then after each half turn. */
  float cut = atan(-dot(outwards, pole), dot(t, pole));
  if (cut < 0.0) cut += 3.14159265;
  Origin from = follow(r, -w * (shape.w + c * eyeAt.y), E, l, law, growth, shape.x, horizons, tile.z, shape.y, shape.z, tile.x, tile.y, disc.x > 0.0 ? cut : 1e9, 1.0, 340);
  int fate = int(from.m0.x);
  float angle = from.m0.y, sharp = smoothstep(0.6, 0.06, fwidth(angle));
  vec3 x = outwards * cos(angle) + t * sin(angle), light = vec3(0);
  float through = 1.0, page = fine / lens.z;
  vec3 xx = dFdx(x) * page, xy = dFdy(x) * page;
  if (disc.x > 0.0) {
    vec3 e1 = normalize(cross(pole, vec3(0, 1, 0))), e2 = cross(pole, e1), at = outwards * cos(cut) + t * sin(cut);
    vec2 keep = vec2(E, -l * dot(cross(outwards, t), pole));
    for (int i = 0; i < 4; i++) {
      float R = from.m1[i];
      if (R > disc.y && R < disc.z) {
        vec4 g = shine(R, atan(dot(at, e2), dot(at, e1)), keep, disc.y, disc.z);
        /* Images finer than a pixel fade, and do not flicker. */
        light += bright.y * through * g.rgb * (i < 2 ? 1.0 : sharp);
        through *= 1.0 - g.a;
      }
      at = -at;
    }
  }
  if (through > 0.01) {
    /* In the distant ages r is time, and E belongs to a direction: who is at rest there sends with another frequency. */
    float sent = growth > 0.0 ? length(vec2(E, sqrt(growth) * l)) : abs(E);
    if (fate >= 2) light += through * skyOf(alone ? 0 : worldAt(int(from.m0.z), int(from.m0.w), fate == 3), x, 1.0 / max(sent, 1e-4));
    else if (fate == 1) light += through * unknown(x, xx, xy, from.m2.x < 0.0 ? 0.22 : 0.05);
    for (int i = 0; i < 4; i++) {
      float gate = from.m2[i];
      vec3 on = outwards * cos(gate) + t * sin(gate), ox = dFdx(on) * page, oy = dFdy(on) * page;
      /* For a moment one passes through a net: then it is too close to be seen. Further on the way it is fainter. */
      if (gate >= 0.0) light += through * nets * GATE * 0.16 * smoothstep(0.0, 4e-3, gate) * exp(-0.85 * gate) * net(on, ox, oy);
    }
  }
  show(q, closing(light, d));
}
