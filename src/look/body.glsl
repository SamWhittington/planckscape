#include "surface.glsl"
uniform vec3 cameraPosition;
uniform vec3 paintFront, paintBack;
uniform vec4 paintKind; /* metal, roughness, glaze, and how much its own light glows */
in vec3 at, out_n, tinted;
in vec4 more, front, back;
out vec4 colour;

/* A body may paint itself: bodies.ts puts its own text for the two words in capitals. */
PAINT_HEAD
void paint(inout Surface s, inout vec3 n, bool outside) { PAINT_BODY }

void main() {
  bool outside = gl_FrontFacing;
  vec3 n = normalize(out_n) * (outside ? 1.0 : -1.0), v = normalize(cameraPosition - at);
  Surface s = Surface((outside ? paintFront : paintBack) * tinted, paintKind.x, paintKind.y, paintKind.z, vec3(0));
  s.glow = s.colour * paintKind.w;
  paint(s, n, outside);
  /* Seen from the side a smooth normal may point away from the eye. */
  n = normalize(n + v * max(0.0, .02 - dot(n, v)));
  vec4 light = outside ? front : back;
  colour = vec4(shade(s, n, v, light.rgb, clamp(light.a, 0.0, 1.0)), 1);
}
