/* The enamel of the body: which half of the fundamental domain τ is in, with gold wires where j(τ) is real. */
uniform vec4 zerosF[8], zerosG[12]; /* pairs (u, v) with v real */
uniform float turned; /* the phase between the two */
uniform float still; /* 1 where τ is the same everywhere, and nothing is painted */

vec2 by(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
/* 4f³/27g² at a place of the sphere, as a direction in the plane: j is real where this is. */
vec2 ratio(vec3 p) {
  vec2 u = p.z < 0.0 ? p.xy : vec2(1.0 + p.z, 0), v = p.z < 0.0 ? vec2(1.0 - p.z, 0) : vec2(p.x, -p.y);
  vec2 t = vec2(cos(turned), -sin(turned));
  for (int i = 0; i < 8; i++) {
    vec2 a = normalize(u * zerosF[i].z - by(v, zerosF[i].xy));
    t = by(t, by(a, by(a, a)));
  }
  for (int i = 0; i < 12; i++) {
    vec2 a = normalize(u * zerosG[i].z - by(v, zerosG[i].xy)) * vec2(1, -1);
    t = normalize(by(t, by(a, a)));
  }
  return t;
}
