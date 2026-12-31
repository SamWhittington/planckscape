/* The light on a jeweller's bench: a wide soft window high on the left, a narrow one on the right, and a
   dark room. r is the direction in which light leaves towards it; z points to the eye. */
float bench(vec3 r) {
  float window = smoothstep(0.35, 0.95, dot(r, vec3(-0.42, 0.58, 0.698)));
  float slit = smoothstep(0.93, 0.995, dot(r, vec3(0.62, -0.18, 0.763)));
  return 0.1 + 0.16 * (0.5 + 0.5 * r.y) + 1.5 * window + 0.7 * slit;
}
const vec3 GOLD = vec3(1.0, 0.72, 0.3);
const vec3 IVORY = vec3(0.86, 0.8, 0.68);
/* What the eye sees in polished metal with this normal, from straight above. */
vec3 polished(vec3 n, vec3 metal) {
  float facing = n.z;
  vec3 r = vec3(2.0 * facing * n.xy, 2.0 * facing * facing - 1.0);
  return mix(metal, vec3(1), 0.7 * pow(1.0 - facing, 5.0)) * bench(r);
}
