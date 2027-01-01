/* A rotating, charged black hole, its disc and the sky behind: one ray for each pixel. */
#include "../../gpu/lens.glsl"
#include "../../light/kerr.ts"
#include "../../light/ring.ts"
#include "../../look/sky.glsl"

uniform vec4 hole;     /* spin, charge squared, inner and outer radius of the disc */
uniform vec4 eyeAt;    /* radius, polar angle, azimuth, tangent of half the field of view */
uniform mat3 gaze;     /* ahead, right and up, each as (outwards, southwards, eastwards) */
uniform bool fall;
uniform bool straight; /* light as if nothing bent it, and a black ball in place of the hole */
uniform float unfold;  /* how far the ring is unfolded: e-folds of distance in one radius of the shadow */
uniform float middle;  /* of the shadow, east of the hole */
uniform highp sampler2D rims;   /* radius of the circling light and size of the shadow, by polar angle */
uniform highp sampler2D gasAt;  /* temperature, clock and speed of the gas, by radius */
uniform int gas;       /* 0 none, 1 dense, 2 thin */
uniform float heat;    /* its greatest temperature (K) */
uniform bool orders;   /* tint light by its half turns round the hole */
uniform float clock;
uniform float bright;  /* what the eye makes of the light: near the end of a fall its range is beyond any number kept */
uniform mat3 heaven;   /* from the axes of the hole to those of the galaxy */
out vec4 colour;

vec4 along(highp sampler2D t, float x) {
  float n = float(textureSize(t, 0).x - 1), at = clamp(x, 0.0, 1.0) * n;
  int i = min(int(at), int(n) - 1);
  return mix(texelFetch(t, ivec2(i, 0), 0), texelFetch(t, ivec2(i + 1, 0), 0), at - float(i));
}

float noise(vec3 x) {
  vec3 i = floor(x), f = x - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec4 a = vec4(hash4(i).x, hash4(i + vec3(1, 0, 0)).x, hash4(i + vec3(0, 1, 0)).x, hash4(i + vec3(1, 1, 0)).x);
  vec4 b = vec4(hash4(i + vec3(0, 0, 1)).x, hash4(i + vec3(1, 0, 1)).x, hash4(i + vec3(0, 1, 1)).x, hash4(i + vec3(1, 1, 1)).x);
  vec4 c = mix(a, b, f.z);
  vec2 d = mix(c.xz, c.yw, f.x);
  return mix(d.x, d.y, f.y);
}

/* Threads of gas: born as trailing spirals, wound up by the orbits, and replaced before they are too thin. */
float threads(float r, float phi, float speed) {
  const float LIFE = 26.0;
  float sum = 0.0;
  for (int k = 0; k < 2; k++) {
    float t = clock / LIFE + 0.5 * float(k), age = fract(t);
    float v = phi - speed * age * LIFE + 2.2 * log(r), seed = floor(t) * 7.31 + 3.7 * float(k);
    vec2 ring = vec2(cos(v), sin(v));
    float u = log(r) * 9.0, f = 0.0, w = 0.5;
    for (int i = 0; i < 5; i++) {
      f += w * noise(vec3(ring * (1.4 + 1.5 * float(i)), u + seed));
      u *= 2.1;
      w *= 0.56;
    }
    sum += (1.0 - abs(2.0 * age - 1.0)) * f;
  }
  return sum;
}

/* Light beyond this is white with a halo, however much more there is. */
const float MOST = 400.0;
const vec3 TINT[5] = vec3[5](vec3(1), vec3(1, .62, .08), vec3(.06, .38, 1), vec3(1, .1, .2), vec3(.1, .75, .32));
vec3 tinted(vec3 c, int order) {
  return orders && order > 0 ? pow(luminance(c), 0.8) * TINT[1 + (order - 1) % 4] * 1.5 : c;
}

/* Light of the disc where the ray passes it, and how much of what lies behind it covers. */
vec4 shine(float r, float phi, vec3 keep) {
  vec4 g = along(gasAt, (sqrt(r) - sqrt(hole.z)) / (sqrt(hole.w) - sqrt(hole.z)));
  float sent = g.y * (keep.x - g.z * keep.y);
  if (sent <= 0.0) return vec4(0); /* rounding, next to light that hugs the horizon */
  float shift = 1.0 / sent;
  float body = threads(r, phi + eyeAt.z, g.z), end = smoothstep(hole.w, 0.55 * hole.w, r);
  float dense = mix(0.25, 1.0, smoothstep(0.32, 0.78, body)) * end;
  float T = shift * g.x * heat;
  vec3 c = blackBody(max(T, 900.0));
  /* The colour of a black body, and the brightness of all that it radiates. */
  vec3 light = c / max(luminance(c), 1e-9) * pow(T / heat, 4.0) * dense;
  return vec4(light * 2.6, smoothstep(0.0, 0.35, dense) * 0.97);
}

/* What a ray meets that nothing bends. */
Light unbent(float r, float th, vec3 look) {
  vec3 o = r * vec3(sin(th), 0, cos(th));
  vec3 d = look.x * o / r + look.y * vec3(cos(th), 0, -sin(th)) + look.z * vec3(0, 1, 0);
  float ball = 1.0 / horizon(hole.x, hole.y), b = dot(o, d), h = b * b - dot(o, o) + ball * ball;
  float t = -o.z / d.z, far = h > 0.0 && b < 0.0 ? -b - sqrt(h) : 1e9;
  vec3 x = o + t * d;
  float R = length(x);
  bool hit = t > 0.0 && t < far && R > hole.z && R < hole.w;
  return Light(vec4(hit ? R : 0.0, 0, 0, 0), vec4(atan(x.y, x.x), 0, 0, 0), vec4(d, far < 1e8 ? 0.0 : 1.0), 0);
}

void main() {
  vec2 p = place() * eyeAt.w;
  vec3 look = normalize(gaze * vec3(1, p));
  float a = hole.x, q2 = hole.y, r = eyeAt.x, th = eyeAt.y;
  Light l;
  int first;
  if (straight) {
    l = unbent(r, th, look);
    first = 0;
  } else if (unfold > 0.0) {
    vec2 v = vec2(p.x - middle, p.y);
    vec4 rim = along(rims, atan(abs(v.y), v.x) / 3.141592654);
    float x = length(v) / rim.y - 1.0, most = x > 0.0 ? 2.2 : 1.0;
    /* Near the ring distances are stretched: linear for unfold -> 0, by equal factors for large. */
    float s = abs(x) < most ? sign(x) * most * sinh(unfold * abs(x)) / sinh(unfold * most) : x;
    vec2 off = normalize(v) * rim.y * s;
    l = ring(r, th, a, q2, rim.x, v.y < 0.0 ? -1.0 : 1.0, off, hole.z, hole.w, 1.0, 420);
    vec2 seen = vec2(middle, 0) + normalize(v) * rim.y * (1.0 + s);
    look = normalize(vec3(-1, -seen.y, seen.x));
    first = l.m3 - 1;
  } else {
    l = trace(eye(r, th, a, q2, look, fall), a, q2, hole.z, hole.w, false, fall, 1.0, 240);
    first = min(l.m3, 4) - 1;
  }
  vec3 keep = eye(r, th, a, q2, look, fall).m2;
  vec3 dir = l.m2.xyz, dx = dFdx(dir), dy = dFdy(dir);

  vec3 light = vec3(0);
  float through = 1.0;
  if (gas > 0)
    for (int i = 3; i >= 0; i--) {
      if (l.m0[i] <= 0.0) continue;
      vec4 g = shine(l.m0[i], l.m1[i], keep);
      vec3 c = tinted(g.rgb, first - i);
      if (gas == 1) {
        light += through * c;
        through *= 1.0 - g.a;
      } else light += 0.7 * c;
    }
  if (l.m2.w > 0.5 && through > 0.01) {
    float c = cos(eyeAt.z), s = sin(eyeAt.z);
    mat3 to = heaven * mat3(c, s, 0, -s, c, 0, 0, 0, 1);
    light += through * tinted(sky(to * dir, to * dx, to * dy, 1.0 / keep.x), l.m3);
  }
  colour = vec4(min(light * bright, MOST), 1);
}
