/* The rates of the state s + share * k at each point. */
#include "./kernel.ts"
uniform highp sampler2D s, k;
uniform float share, d;
out vec4 answer;
vec3 at(ivec2 p) { return texelFetch(s, p, 0).xyz + share * texelFetch(k, p, 0).xyz; }
vec3 beside(ivec2 p, ivec2 e) {
  ivec2 q = p + e, n = textureSize(s, 0);
  if (q.x >= 0 && q.y >= 0 && q.x < n.x && q.y < n.y) return at(q);
  return beyond(at(p), at(p - e), at(p - 2 * e), d);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  answer = vec4(rate(at(p), beside(p, ivec2(1, 0)), beside(p, ivec2(-1, 0)), beside(p, ivec2(0, 1)), beside(p, ivec2(0, -1)), d), 0);
}
