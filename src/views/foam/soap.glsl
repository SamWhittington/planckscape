/* Films of soap in a dark room. The window and the lamps stand still while the picture turns: x is to
   the right of the eye, y away from it, z upwards. */
uniform vec2 facing;             /* the horizontal direction away from the eye */
uniform sampler2D newton;        /* what a thin film reflects, by the path difference of its two waves */
uniform highp sampler3D swirl;

/* A pane of light in the direction `at`, `side` across: 1 inside its half widths, with bars or without. */
float pane(vec3 d, vec3 at, vec3 side, vec2 size, float bars) {
  float c = dot(d, at);
  if (c <= 0.05) return 0.0;
  vec2 p = abs(vec2(dot(d, side), dot(d, cross(at, side)))) / c, q = smoothstep(size + 0.05, size - 0.05, p);
  vec2 bar = smoothstep(0.012, 0.045, p);
  return q.x * q.y * mix(1.0, bar.x * bar.y, bars);
}
vec3 room(vec3 v) {
  vec3 d = vec3(v.x * facing.y - v.y * facing.x, dot(v.xy, facing), v.z);
  vec3 c = mix(vec3(0.05, 0.05, 0.10), vec3(0.24, 0.31, 0.46), smoothstep(-0.8, 1.0, d.z));
  c += vec3(1.0, 0.96, 0.90) * 13.0 * pane(d, normalize(vec3(-0.62, -0.58, 0.52)), normalize(vec3(0.68, -0.73, 0.0)), vec2(0.32, 0.46), 1.0);
  c += vec3(0.70, 0.85, 1.0) * 6.0 * pane(d, normalize(vec3(0.80, -0.42, -0.18)), normalize(vec3(0.46, 0.88, 0.0)), vec2(0.15, 0.55), 0.0);
  c += vec3(1.0, 0.86, 0.72) * 1.6 * smoothstep(0.55, 1.0, dot(d, normalize(vec3(0.35, 0.8, 0.5))));
  return c;
}

/* The share of light that one face of water reflects, and the cosine within the water. */
vec2 water(float cosine) {
  float within = sqrt(1.0 - (1.0 - cosine * cosine) / (1.33 * 1.33));
  float s = (cosine - 1.33 * within) / (cosine + 1.33 * within), p = (within - 1.33 * cosine) / (within + 1.33 * cosine);
  return vec2(0.5 * (s * s + p * p), within);
}

/* What a film of so many nanometres reflects of each colour, seen under this cosine: both faces, and
   the waves from them that meet. */
vec3 filmed(float thick, float cosine) {
  vec2 f = water(cosine);
  vec3 most = vec3(4.0 * f.x / ((1.0 + f.x) * (1.0 + f.x)));
  return textureLod(newton, vec2(2.66 * thick * f.y / 2600.0, 0.5), 0.0).rgb * most;
}
