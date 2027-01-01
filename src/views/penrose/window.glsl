/* The window of a traveller: what the three ways to look through it have in common. */
#include "../../gpu/lens.glsl"
#include "../../look/sky.glsl"
uniform vec4 pane;     /* its edges in the picture: left, right, bottom, top */
uniform vec3 sight;    /* its middle, and the tangent of the angle of one unit of the picture */
uniform mat3 eyes;     /* to the right, up and ahead, as directions in space */
uniform vec3 outwards; /* the direction in which the traveller is from the centre */
uniform vec3 sideways; /* their speed round it, times its Lorentz factor */
uniform mat3 heaven;   /* from the axes of the picture to those of the galaxy */
uniform vec3 hues[7];  /* the colours of the worlds; ours is the first */
uniform float tint;    /* how strongly each sky wears the colour of its world */
uniform float bright;  /* what the eye makes of the light */
out vec4 colour;

/* A little more than the window is traced, for the slopes at its edge. */
bool beyond(vec2 p) {
  float more = 3.0 * lens.z;
  return p.x < pane.x - more || p.x > pane.y + more || p.y < pane.z - more || p.y > pane.w + more;
}
void show(vec2 p, vec3 light) {
  bool inside = p.x >= pane.x && p.x < pane.y && p.y >= pane.z && p.y < pane.w;
  colour = vec4(inside ? min(light * bright, vec3(80)) : vec3(0), 1);
}

/* The direction of a place of the picture, for somebody at the same height who does not go round; w is by how much
   the light is redder for them. */
vec3 look(vec2 p, out float w) {
  vec3 k = -normalize(eyes * vec3((p - sight.xy) * sight.z, 1));
  float v2 = dot(sideways, sideways), g = sqrt(1.0 + v2);
  w = g + dot(sideways, k);
  return -(k + sideways * (1.0 + dot(k, sideways) / (1.0 + g))) / w;
}

/* Nobody knows the skies of other worlds: they are ours, turned about, in a colour of their own. */
mat3 turned(int world) {
  float t = 1.1 * float(world), c = cos(t), s = sin(t);
  return world == 0 ? mat3(1) : mat3(c, s, 0, -s, c, 0, 0, 0, 1) * mat3(1, 0, 0, 0, s, c, 0, -c, s);
}
/* The mean light of the whole sky, for images of it that are smaller than a pixel. */
const vec3 MEAN = vec3(.0037, .0033, .0035);
vec3 skyOf(int world, vec3 v, float shift) {
  mat3 m = turned(world) * heaven;
  vec3 dx = dFdx(v), dy = dFdy(v);
  float wide = max(length(dx), length(dy));
  vec3 c = MEAN * blackBody(5200.0 * shift) / blackBody(5200.0);
  if (wide < 0.4) c = mix(sky(m * v, m * dx, m * dy, shift), c, smoothstep(0.08, 0.4, wide));
  float own = world == 0 ? 0.0 : mix(0.55, 1.0, tint);
  c = mix(c, luminance(c) * 1.25 * hues[world], own);
  return c + tint * 0.012 * hues[world];
}
/* What a singularity sends out is not known: it is marked by a dull red. */
const vec3 EMBER = vec3(0.022, 0.004, 0.0026);
