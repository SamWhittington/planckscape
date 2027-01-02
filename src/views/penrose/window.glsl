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
uniform vec2 bright;   /* what the eye makes of the light of the sky, and of fire */
uniform float fine;    /* the size of a pixel of the page, in the picture */
uniform float nets;    /* how strongly nets are drawn on horizons and singularities */
uniform float closed;  /* how near the end of everything is: 1 at the singularity */
out vec4 colour;

/* A little more than the window is traced, for the slopes at its edge. */
bool beyond(vec2 p) {
  float more = 3.0 * lens.z;
  return p.x < pane.x - more || p.x > pane.y + more || p.y < pane.z - more || p.y > pane.w + more;
}
void show(vec2 p, vec3 light) {
  bool inside = p.x >= pane.x && p.x < pane.y && p.y >= pane.z && p.y < pane.w;
  colour = vec4(inside ? min(light, vec3(80)) : vec3(0), 1);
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
  return bright.x * c + tint * 0.025 * hues[world];
}

/* How near a place of a sphere is to a great circle, in pixels of the page. */
float circle(vec3 x, vec3 dx, vec3 dy, vec3 n) { return abs(dot(x, n)) / max(length(vec2(dot(dx, n), dot(dy, n))), 1e-7); }
/* A net of great circles, the mirrors of an icosahedron, drawn on a sphere: 1 on its lines. With x come its slopes. */
float net(vec3 x, vec3 dx, vec3 dy) {
  vec3 h = vec3(0.5, 0.809017, 0.309017);
  float d = min(circle(x, dx, dy, vec3(1, 0, 0)), min(circle(x, dx, dy, vec3(0, 1, 0)), circle(x, dx, dy, vec3(0, 0, 1))));
  for (int i = 0; i < 3; i++) {
    d = min(d, min(circle(x, dx, dy, h), circle(x, dx, dy, h * vec3(-1, 1, 1))));
    d = min(d, min(circle(x, dx, dy, h * vec3(1, -1, 1)), circle(x, dx, dy, h * vec3(1, 1, -1))));
    h = h.zxy;
  }
  /* Where it is finer than the picture it fades to its mean. */
  float wide = max(length(dx), length(dy));
  return mix(smoothstep(1.0, 0.25, d), 0.04, smoothstep(0.012, 0.05, wide));
}
/* What is drawn and does not shine: gold where light passes a horizon, coral where it begins at a singularity. */
const vec3 GATE = vec3(1.0, 0.66, 0.24);
const vec3 CORAL = vec3(1.0, 0.2, 0.12);
/* What a singularity sends out is not known: it is marked by a dull red. */
vec3 unknown(vec3 x, vec3 dx, vec3 dy, float drawn) { return CORAL * (0.012 + nets * drawn * net(x, dx, dy)); }
/* It is ahead in every direction, for it is a moment: its net closes round whoever gets there. */
vec3 closing(vec3 light, vec3 d) {
  vec3 dx = dFdx(d) * fine / lens.z, dy = dFdy(d) * fine / lens.z;
  return mix(light, CORAL * (0.016 + 0.34 * net(d, dx, dy)), closed);
}
