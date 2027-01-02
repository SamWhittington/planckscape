/* One direction of the room more for every vertex: does its light arrive there, or is a body in the way? */
#include "studio.glsl"
uniform highp sampler2D places, normals, depths;
uniform mat4 toLamp;
uniform vec3 lamp; /* the direction from which light comes */
uniform float skin; /* a body does not shade itself within this distance */
uniform int whose; /* light from there: of a lamp, of the room without lamps (-1), or all (-2) */
uniform vec2 much; /* how much of it, and of the whole room, this direction stands for */
out vec4 light;
void main() {
  ivec2 k = ivec2(gl_FragCoord.xy), size = textureSize(places, 0);
  float side = k.y < size.y ? 1.0 : -1.0;
  k.y %= size.y;
  vec3 n = side * texelFetch(normals, k, 0).xyz;
  float c = dot(n, lamp);
  if (c <= 0.0) { light = vec4(0); return; }
  vec4 q = toLamp * vec4(texelFetch(places, k, 0).xyz + n * skin, 1);
  vec3 at = 0.5 + 0.5 * q.xyz;
  vec2 texel = 1.0 / vec2(textureSize(depths, 0));
  float free = 0.0;
  for (int i = 0; i < 4; i++)
    free += step(at.z - .002, texture(depths, at.xy + texel * (vec2(i & 1, i >> 1) - .5) * 1.5).r) * .25;
  vec3 from = whose >= 0 ? LAMP_LIGHT[whose] : whose == -1 ? night(lamp) : studio(lamp, .12);
  light = free * c * vec4(from * much.x, much.y);
}
