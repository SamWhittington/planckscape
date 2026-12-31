/* One layer of the field round the curve, as textures: ∇h and h, curl and distance, drag, and which parts are near. */
#include "../../light/bps-string.ts"
uniform float layer, cells; /* the height of the layer, and cells along a side */
uniform float wide;         /* half the side of the box */
uniform float reach;        /* where the near part ends */
uniform bool inside;        /* a box round the curve, or, turned inside out, all the space outside */
layout(location = 0) out vec4 one;
layout(location = 1) out vec4 two;
layout(location = 2) out vec4 three;
layout(location = 3) out vec4 four;

/* The parts of the curve that a place in the cell above this node can have within its reach, as at most four runs,
   each written as 256 times its first part plus the last. The fourth takes in all that is left. */
vec4 runs(vec3 x) {
  vec4 list = vec4(-1);
  int n = -1, first = 0, last_ = -9;
  vec3 middle = x + wide / cells;
  float most = reach + 1.75 * wide / cells;
  for (int k = 0; k < 64; k++) {
    vec3 p = corner(k), way = corner(k == 63 ? 0 : k + 1) - p, d = middle - p;
    d -= clamp(dot(d, way) / dot(way, way), 0.0, 1.0) * way;
    if (dot(d, d) > most * most) continue;
    if (k > last_ + 1 && n < 3) { n++; first = k; }
    last_ = k;
    list[n] = float(256 * first + k);
  }
  return list;
}
void main() {
  vec3 x = (vec3(gl_FragCoord.xy, layer + 0.5) / cells * 2.0 - 1.0) * wide;
  Sums s = far(x, reach, inside);
  /* With half its slope taken along, a value between the nodes is right to the third order. */
  one = vec4(s.m0.xyz, s.m0.w - (inside ? 0.5 * dot(s.m0.xyz, x) : 0.0));
  two = s.m1;
  three = vec4(s.m2, 0);
  four = inside ? runs(x) : vec4(-1);
}
