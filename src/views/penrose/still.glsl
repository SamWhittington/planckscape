/* A space that does not change: each ray is followed here, through all its horizons. */
#include "./window.glsl"
#include "../../look/gas.glsl"
#include "../../causal/light.ts"
uniform vec4 law;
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
  Origin from = follow(r, -w * (shape.w + c * eyeAt.y), E, l, law, shape.x, horizons, tile.z, shape.y, shape.z, tile.x, tile.y, disc.x > 0.0 ? cut : 1e9, 1.0, 340);
  int fate = int(from.m0.x);
  float angle = from.m0.y, sharp = smoothstep(0.6, 0.06, fwidth(angle));
  vec3 x = outwards * cos(angle) + t * sin(angle), light = vec3(0);
  float through = 1.0;
  if (disc.x > 0.0) {
    vec3 e1 = normalize(cross(pole, vec3(0, 1, 0))), e2 = cross(pole, e1), at = outwards * cos(cut) + t * sin(cut);
    vec2 keep = vec2(E, -l * dot(cross(outwards, t), pole));
    for (int i = 0; i < 4; i++) {
      float R = from.m1[i];
      if (R > disc.y && R < disc.z) {
        vec4 g = shine(R, atan(dot(at, e2), dot(at, e1)), keep, disc.y, disc.z);
        /* Images finer than a pixel fade, and do not flicker. */
        light += through * g.rgb * (i < 2 ? 1.0 : sharp);
        through *= 1.0 - g.a;
      }
      at = -at;
    }
  }
  if (through > 0.01) {
    if (fate >= 2) light += through * skyOf(worldAt(int(from.m0.z), int(from.m0.w), fate == 3), x, 1.0 / max(abs(E), 1e-4));
    else if (fate == 1) light += through * EMBER;
  }
  show(q, light);
}
