/* The light of the studio on beads that shade and mirror one another. */
#include "../../look/surface.glsl"
uniform vec3 cameraPosition;
uniform vec4 beads[32]; /* the middle and the radius of each */

vec3 lit(Surface s, vec3 at, vec3 n, int own) {
  vec3 v = normalize(cameraPosition - at);
  /* An engraved normal may point away from the eye. */
  n = normalize(n + v * max(0.0, .06 - dot(n, v)));
  vec3 r = reflect(-v, n);
  float free[LAMPS], open = 1.0, seen = 1.0;
  for (int i = 0; i < LAMPS; i++) free[i] = 1.0;
  for (int k = 0; k < 32; k++) {
    if (k == own) continue;
    vec3 d = beads[k].xyz - at;
    float a = beads[k].w, far = length(d), size = a / max(far, a);
    open -= size * size * max(0.0, dot(n, d) / far);
    float b = dot(d, r);
    if (b > 0.0) seen *= smoothstep(-.06, .06, (length(d - b * r) - a) / max(b, .3));
    /* From afar a bead throws no shadow that one would see. */
    if (size > .12) for (int i = 0; i < LAMPS; i++) {
      float t = dot(d, LAMP_AT[i]);
      if (t > 0.0) free[i] *= smoothstep(-1.0, 1.0, (length(d - t * LAMP_AT[i]) - a) / (t * .5 * (LAMP_SIZE[i].x + LAMP_SIZE[i].y) + .02));
    }
  }
  open = clamp(open, .05, 1.0);
  vec3 arrives = open * mix(vec3(.05, .06, .09), vec3(.11, .14, .22), .5 + .5 * n.z);
  for (int i = 0; i < LAMPS; i++) {
    float wide = .5 * (LAMP_SIZE[i].x + LAMP_SIZE[i].y);
    arrives += free[i] * LAMP_LIGHT[i] * 4.0 * LAMP_SIZE[i].x * LAMP_SIZE[i].y * max(0.0, dot(n, LAMP_AT[i]) + .3 * wide) / (1.0 + .3 * wide);
  }
  /* Not so bright that a rim one pixel wide stands out in steps. */
  return min(shade(s, n, v, arrives, open * mix(.06, 1.0, seen)), vec3(1.7));
}
