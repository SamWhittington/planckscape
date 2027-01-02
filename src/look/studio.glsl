/* The room in which bodies stand: night, and five soft lamps. */
const int LAMPS = 5;
/* Where each lamp hangs, which way it is wide, half its width and height (tangents), and its light. */
const vec3 LAMP_AT[5] = vec3[5](vec3(.4632, -.6317, .6216), vec3(-.8872, -.3041, .3472), vec3(-.2740, .8676, .4150), vec3(.0498, .0995, .9938), vec3(.8812, .4638, .0928));
const vec3 LAMP_WIDE[5] = vec3[5](vec3(.8064, .5913, 0), vec3(.3242, -.9460, 0), vec3(-.9536, -.3011, 0), vec3(.9988, 0, -.0500), vec3(-.4657, .8850, 0));
const vec2 LAMP_SIZE[5] = vec2[5](vec2(.55, .36), vec2(.45, .8), vec2(.1, .8), vec2(.75, .3), vec2(.09, .75));
const vec3 LAMP_LIGHT[5] = vec3[5](vec3(9.4, 8.7, 7.8), vec3(1.2, 1.6, 2.3), vec3(9.5, 9.7, 10), vec3(3.2, 3.3, 3.5), vec3(4.4, 4.9, 5.7));

/* The room without its lamps (z is up). */
vec3 night(vec3 d) { return mix(vec3(.009, .012, .02), vec3(.036, .046, .076), smoothstep(-.7, 1., d.z)); }
/* The light from the direction d, blurred as a surface of this roughness sees it. */
vec3 studio(vec3 d, float rough) {
  vec3 light = night(d);
  float soft = .012 + rough * .9;
  for (int i = 0; i < LAMPS; i++) {
    float c = dot(d, LAMP_AT[i]);
    if (c <= .02) continue;
    vec2 q = abs(vec2(dot(d, LAMP_WIDE[i]), dot(d, cross(LAMP_AT[i], LAMP_WIDE[i])))) / c;
    vec2 e = smoothstep(LAMP_SIZE[i] + soft, LAMP_SIZE[i] - soft, q);
    light += LAMP_LIGHT[i] * e.x * e.y;
  }
  return light;
}

/* The night behind them, at a place of the picture: a little lighter in the middle. */
vec3 backdrop(vec2 p) { return mix(vec3(.0085, .0115, .0195), vec3(.0022, .003, .0052), smoothstep(.1, 1.9, length(p - vec2(0, .1)))); }
