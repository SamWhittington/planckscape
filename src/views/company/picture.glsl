/* Black holes in balance before the sky: one ray for each pixel. */
#include "../../gpu/eye.glsl"
#include "../../light/bps.ts"
#include "../../look/sky.glsl"

uniform vec4 far, whole;  /* the four functions at infinity; the middle, and where all act as one */
uniform vec2 sums;
uniform int count;
const bool still = STILL;  /* known beforehand, the card is twice as fast */
uniform vec3 glass;       /* the place about which the picture is magnified, and how large a unit of it is there */
uniform int tint;         /* 0 the sky, 1 by the hole, 2 by the turns of the light */
uniform bool straight;    /* light as if nothing bent it, and black balls in place of the holes */
uniform mat3 heaven;      /* to the axes of the galaxy */
uniform bool cage;        /* whether light can stay between the two holes */
uniform highp sampler2D caught; /* the share of all directions in which it does, by radius and height, over its most */
uniform vec4 box;         /* least and greatest radius and height */
uniform vec3 ring;        /* radius, height, and time that light takes for one radian */
uniform mat3 axes;        /* across, across and along the line from the first hole to the second */
uniform float clock;
out vec4 colour;

/* The eye has grown used to the dark. */
const float EXPOSURE = 5.0;
const vec3 GOLD = vec3(1, .55, .12);
const vec3 HOLES[5] = vec3[5](vec3(.10, .36, 1), vec3(1, .17, .10), vec3(.08, .62, .30), vec3(.42, .20, 1), vec3(.6, .63, .7));

float kept(vec2 q) {
  vec2 at = (q - box.xz) / (box.yw - box.xz);
  if (any(lessThan(at, vec2(0))) || any(greaterThanEqual(at, vec2(1)))) return 0.0;
  vec2 p = at * vec2(textureSize(caught, 0) - 1), f = fract(p);
  ivec2 i = ivec2(p);
  vec2 low = vec2(texelFetch(caught, i, 0).x, texelFetch(caught, i + ivec2(1, 0), 0).x);
  vec2 high = vec2(texelFetch(caught, i + ivec2(0, 1), 0).x, texelFetch(caught, i + 1, 0).x);
  vec2 m = mix(low, high, f.y);
  return mix(m.x, m.y, f.x);
}

/* Light of the cage along one step, in which the ray goes further into the past, `late` before now. */
float glow(Ray r, Ray s, float h, float late) {
  const int PARTS = 6;
  const float THIN = 0.016;
  float sum = 0.0, F = r.m2.m0.w, part = 0.5 * h * (F + s.m2.m0.w) / float(PARTS);
  vec2 before;
  for (int i = 0; i <= PARTS; i++) {
    float t = float(i) / float(PARTS), u = 1.0 - t;
    vec3 x = u * u * ((1.0 + 2.0 * t) * r.m0 + t * h * r.m1) + t * t * ((3.0 - 2.0 * t) * s.m0 - u * h * s.m1);
    vec3 d = (x - centres[0].xyz) * axes;
    vec2 q = vec2(length(d.xy), d.z);
    sum += (i == 0 || i == PARTS ? 0.5 : 1.0) * part * 0.42 * kept(q);
    q = (q - ring.xy) / THIN;
    if (i > 0) {
      /* The ring itself, bright as a Gauss curve about its line: the integral along a straight part of the way. */
      vec2 way = q - before;
      float size = max(length(way), 1e-4), at = -dot(before, way) / size, off = dot(before, before) - at * at;
      if (off < 25.0) {
        /* Two flashes run round it, each seen where it was when its light left. */
        float behind = mod((clock - late - t * h * F * F) / ring.z - atan(d.y, d.x), 3.141592654);
        sum += (0.5 + 5.0 * exp(-3.0 * behind)) * 6.0 * exp(-off) * part * (tanh(1.2 * (size - at)) + tanh(1.2 * at)) / size;
      }
    }
    before = q;
  }
  return sum;
}

/* The horizon of a hole as a globe with lines of latitude and longitude, where a ray ends that has come within its reach. */
vec3 globe(Ray r, int hole, float turned) {
  vec3 d = r.m0 - centres[2 * hole].xyz;
  vec4 g = centres[2 * hole + 1];
  float l = length(d), A = g.x * g.w - g.y * g.z, k = sqrt(r.m2.m0.w / A) - 1.0 / l;
  /* Turned inside out, x -> x / |x|^2, the throat of the hole is the space round another, and the ray flies off. */
  vec3 n = d / l, v = (r.m1 - 2.0 * dot(n, r.m1) * n) * l * l / A;
  n = onward(n / l, v, 2.0 * k, k * k);
  vec2 at = vec2(asin(clamp(n.z, -1.0, 1.0)), atan(n.y, n.x)) * 6.0 / 3.141592654;
  float across = cos(at.x * 0.5236), off = abs(at.x - floor(at.x + 0.5));
  if (across > 0.2) off = min(off, across * abs(at.y - floor(at.y + 0.5)));
  float pixel = 1.9 * length(vec2(length(dFdx(n)), length(dFdy(n)))), wide = min(0.02, 2.0 * pixel);
  float line = smoothstep(wide + pixel, wide, off) / (1.0 + 60.0 * pixel * pixel);
  return HOLES[hole] * (0.20 + 0.55 * exp(-0.55 * turned)) * (1.0 - 0.5 * line);
}

void main() {
  vec3 look = normalize(eyeAxes * vec3(mix(glass.xy, place(), glass.z) * eyeWide, 1)), to = look;
  int end = 1;
  float turned = 0.0, gold = 0.0;
  Ray r = start(eyePlace, look, far, count, still);
  float shift = sqrt(r.m2.m0.w); /* light that has fallen to the eye is bluer */
  if (straight) {
    float first = 1e9;
    for (int i = 0; i < count; i++) {
      vec3 d = eyePlace - centres[2 * i].xyz;
      vec4 g = centres[2 * i + 1];
      float b = dot(d, look), h = b * b - dot(d, d) + g.x * g.w - g.y * g.z;
      if (h > 0.0 && b < 0.0 && -b - sqrt(h) < first) { first = -b - sqrt(h); end = -1 - i; }
    }
  } else {
    float late = 0.0, reach = 2.0 * length(vec2(box.y, box.w - box.z));
    for (int i = 0; i < 300; i++) {
      end = fate(r, whole);
      if (end != 0) break;
      float h = pace(r);
      Ray s = stride(r, h, far, count, still);
      if (cage) {
        if (r.m2.m1.w < reach) gold += glow(r, s, h, late);
        late += 0.5 * h * (r.m2.m0.w * r.m2.m0.w + s.m2.m0.w * s.m2.m0.w);
      }
      if (tint > 0) turned += angle(r.m1, s.m1);
      r = s;
    }
    if (end == 1) {
      to = home(r.m0, r.m1, far, count, whole, sums.x, sums.y);
      turned += angle(r.m1, to);
    }
  }
  vec3 light = vec3(0);
  vec3 dx = dFdx(to), dy = dFdy(to);
  if (end == 1) {
    light = EXPOSURE * sky(heaven * to, heaven * dx, heaven * dy, shift);
    /* The further light has turned, the more it glows; a line marks every half turn. */
    float n = turned / 3.141592654, line = abs(n - max(1.0, floor(n + 0.5))) / clamp(fwidth(n), 1e-4, 0.3);
    if (tint == 2) light = 0.3 * light + GOLD * (0.09 * n * n + 0.3 * smoothstep(1.4, 0.4, line) * n);
  } else if (end == 0) light = vec3(9, 0, 9); /* not known: never passed off as black */
  else if (tint == 1) light = globe(r, -1 - end, turned);
  colour = vec4(light + gold * GOLD, 1);
}
