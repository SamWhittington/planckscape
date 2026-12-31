/* The gravitational waves of one harmonic in all directions: longitude to the right, latitude upwards. */
#include "./kernel.ts"
uniform highp sampler2D first, second;
uniform float tone;
out vec4 answer;
const int PIECES = 256;
vec4 along_(highp sampler2D t, vec3 n, vec3 e, vec3 f, float sense) {
  int step_ = (textureSize(t, 0).x - 1) / PIECES;
  float d = 1. / float(PIECES), L = 6.283185307;
  vec4 sum = vec4(0);
  vec3 p = texelFetch(t, ivec2(0), 0).xyz;
  for (int i = 0; i < PIECES; i++) {
    vec3 q = texelFetch(t, ivec2((i + 1) * step_, 0), 0).xyz, r = (q - p) / (L * d);
    vec2 w = phase(tone, (float(i) + .5) * d, dot(n, p + q) / (2. * L), dot(n, r), d);
    sum += vec4(dot(e, r) * w, dot(f, r) * w);
    p = q;
  }
  return sum;
}
void main() {
  vec2 x = gl_FragCoord.xy / vec2(256, 128);
  float lon = 6.283185307 * x.x, lat = 3.14159265 * (x.y - .5);
  vec3 n = vec3(cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)), e = vec3(-sin(lon), cos(lon), 0), f = cross(n, e);
  answer = vec4(power(tone, along_(first, n, e, f, 1.), along_(second, n, e, f, 1.)), 0, 0, 1);
}
