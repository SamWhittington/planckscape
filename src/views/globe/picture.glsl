/* A globe of black glass with a wave on it, and a lens held to it. */
#include "../../gpu/eye.glsl"
#include "../../look/surface.glsl"

uniform sampler2D wave;    /* the response by the angle from the flash, in units of its mean */
uniform sampler2D rows;    /* the image, still to be summed over its second direction */
uniform sampler2D threads; /* rays of light inside: a place and a time in each texel */
uniform int threadCount;
uniform float time;
uniform vec3 flash;        /* where the flash was, from the middle of the globe */
uniform vec3 toward, aside, look_, grip; /* the lens: to the flash, across, outwards, and to its handle */
uniform vec2 loupe;        /* its radius on the globe as an angle, and as a length */
uniform float pitch;
uniform float gain;        /* of the image */
uniform float inside;      /* 1: the globe is clear, and what theory finds inside is drawn */
uniform float horizon;     /* the radius of the black hole in the picture */
out vec4 colour;

const float PI = 3.14159265, HIGH = 1.13, WIRE = 0.034;
const vec3 GOLD = vec3(1.0, 0.71, 0.29), COLD = vec3(0.10, 0.36, 1.0);
const int PARTS = 65;

vec4 response(float cosine) {
  float at = acos(clamp(cosine, -1.0, 1.0)) / PI * float(textureSize(wave, 0).x - 1);
  int i = min(int(at), textureSize(wave, 0).x - 2);
  vec2 a = texelFetch(wave, ivec2(i, 0), 0).xy, b = texelFetch(wave, ivec2(i + 1, 0), 0).xy;
  return vec4(mix(a, b, at - float(i)), (b - a) * float(textureSize(wave, 0).x - 1) / PI);
}

/* What the lens shows in the direction s of the sky: |s| is the sine of the angle from straight in. */
vec3 image(vec2 s) {
  if (dot(s, s) >= 1.0) return vec3(0);
  ivec2 size = textureSize(rows, 0);
  float at = (0.5 + 0.5 * s.x) * float(size.x) - 0.5;
  int i = int(max(at, 0.0)), j = min(i + 1, size.x - 1);
  vec2 sum = vec2(0);
  for (int k = 0; k < size.y; k++) {
    float turn = pitch * s.y * loupe.x * ((float(k) + 0.5) * 2.0 / float(size.y) - 1.0);
    vec2 v = mix(texelFetch(rows, ivec2(i, k), 0).xy, texelFetch(rows, ivec2(j, k), 0).xy, at - float(i)), e = vec2(cos(turn), sin(turn));
    sum += vec2(v.x * e.x - v.y * e.y, v.x * e.y + v.y * e.x);
  }
  float light = dot(sum, sum) / float(size.y * size.y) * gain;
  return light * vec3(1.05, 0.42, 0.12);
}

/* The mount: a ring, and its handle. */
float mount(vec3 p, out bool wood) {
  p -= HIGH * look_;
  vec3 q = vec3(dot(p, cross(look_, grip)), dot(p, grip), dot(p, look_));
  float ring = length(vec2(length(q.xy) - loupe.y, q.z)) - WIRE;
  float along = clamp(q.y, loupe.y + 0.15, loupe.y + 0.62);
  float hand = length(q - vec3(0, along, 0)) - 0.046 - 0.012 * smoothstep(loupe.y + 0.2, loupe.y + 0.6, along);
  float neck = length(q - vec3(0, clamp(q.y, loupe.y, loupe.y + 0.2), 0)) - 0.024;
  wood = hand < min(ring, neck);
  return min(hand, min(ring, neck));
}
/* Distance along a ray to the mount, or -1. */
float toMount(vec3 o, vec3 d, float end) {
  vec3 middle = HIGH * look_ + 0.31 * grip;
  float b = dot(middle - o, d), reach = loupe.y + 0.42, c = reach * reach - dot(middle - o, middle - o) + b * b;
  if (c < 0.0) return -1.0;
  float t = max(0.0, b - sqrt(c));
  end = min(end, b + sqrt(c));
  bool wood;
  for (int i = 0; i < 60 && t < end; i++) {
    float far = mount(o + t * d, wood);
    if (far < 4e-4) return t;
    t += far;
  }
  return -1.0;
}

vec3 mounted(vec3 x, vec3 d, vec3 v) {
  bool wood, none;
  float e = 1e-3, f = mount(x, wood);
  vec3 n = normalize(vec3(mount(x + vec3(e, 0, 0), none), mount(x + vec3(0, e, 0), none), mount(x + vec3(0, 0, e), none)) - f);
  Surface s = Surface(GOLD, 1.0, .2, 0.0, vec3(0));
  if (wood) s = Surface(vec3(.012, .010, .012), 0.0, .3, 1.0, vec3(0));
  return shade(s, n, v, vec3(1.4), 1.0);
}

/* Threads of light inside, as they glow along the ray up to `end`. */
vec3 threaded(vec3 o, vec3 d, float end, float px) {
  vec3 sum = vec3(0);
  for (int k = 0; k < threadCount; k++) {
    vec4 a = texelFetch(threads, ivec2(0, k), 0);
    for (int i = 1; i < PARTS; i++) {
      vec4 b = texelFetch(threads, ivec2(i, k), 0);
      /* The nearest places of a ray and a short piece of thread. */
      vec3 u = b.xyz - a.xyz, w = a.xyz - o;
      float ud = dot(u, d), uu = max(dot(u, u), 1e-12), m = uu - ud * ud;
      float p = clamp(m > 1e-12 ? (ud * dot(w, d) - dot(w, u)) / m : 0.0, 0.0, 1.0);
      vec3 y = w + p * u;
      float t = dot(y, d), far = length(y - t * d), wide = 0.0045, soft = max(wide, 0.8 * px * t);
      if (t > 0.0 && t < end) {
        float when = mix(a.w, b.w, p) - time;
        float light = 0.16 + 3.0 * exp(-when * when * 20.0);
        sum = max(sum, light * exp(-far * far / (soft * soft)) * wide / soft * vec3(1.0, 0.62, 0.25));
      }
      a = b;
    }
  }
  return sum;
}

/* The skin of the globe at x: the wave tilts it, and shines. */
vec3 skin(vec3 x, vec3 d, float side, out vec3 mirrored, out vec3 r) {
  float c = dot(x, flash), slant = max(abs(dot(x, d)), 0.03);
  vec4 o = response(c);
  vec3 away = (c * x - flash) / max(sqrt(1.0 - c * c), 1e-3);
  /* Waves that are finer than a pixel are left as their mean. */
  float px = length(x - eyePlace) * eyePixel(), across = length(away - dot(away, d) * d);
  float fine = exp(-pow(pitch * px / max(across, 0.12), 2.0) * 0.35);
  float size = length(o.xy), calm = 1.0 / sqrt(1.0 + 0.10 * size * size);
  float up = o.x * calm, slope = o.z / pitch * calm;
  vec3 n = normalize(x - 0.115 * fine * slope * away) * side;
  float F = 0.04 + 0.96 * pow(1.0 - clamp(-dot(n, d), 0.0, 1.0), 5.0);
  mirrored = vec3(0.3 * F);
  r = reflect(d, n);
  float bright = size * calm;
  float crest = mix(0.5, 0.5 + 0.5 * clamp(up / max(bright, 1e-4), -1.0, 1.0), fine);
  vec3 lamp = vec3(1.0, 0.95, 0.9) * 2.0 * exp(-(1.0 - c) * 2.0 / (0.018 * 0.018));
  return lamp + COLD * bright * bright * (0.03 + 0.42 * crest * crest) + vec3(0.5, 0.8, 1.0) * 0.10 * pow(bright, 4.0) * pow(crest, 6.0);
}

void main() {
  vec3 o = eyePlace, d = eyeRay(), light = vec3(0), through = vec3(1);
  float px = eyePixel();
  for (int bounce = 0; bounce < 3; bounce++) {
    float b = -dot(o, d), h = 1.0 - dot(o, o) + b * b, end = 1e6;
    float globe = bounce == 0 && h > 0.0 ? b - sqrt(h) : -1.0;
    float plane = (HIGH - dot(o, look_)) / dot(d, look_);
    vec3 p = o + plane * d;
    vec2 q = vec2(dot(p, toward), dot(p, aside)) / loupe.y;
    float glass = plane > 1e-3 && dot(q, q) < 1.0 ? plane : -1.0;
    if (globe > 0.0) end = globe;
    if (glass > 0.0) end = min(end, glass);
    float metal = toMount(o, d, end);
    if (metal >= 0.0) { light += through * mounted(o + metal * d, d, -d); break; }
    if (end > 1e5) { light += through * (bounce == 0 ? backdrop(place()) : studio(d, 0.14)); break; }
    vec3 x = o + end * d, n;
    if (end == glass) {
      /* From behind it is a dark disc. */
      n = dot(d, look_) < 0.0 ? look_ : -look_;
      if (dot(d, look_) < 0.0) light += through * image(q / 0.97);
      float F = 0.03 + 0.97 * pow(1.0 - abs(dot(n, d)), 5.0);
      through *= F;
      d = reflect(d, n);
      o = x + 1e-3 * d;
      continue;
    }
    vec3 mirrored, r;
    light += through * skin(x, d, 1.0, mirrored, r);
    if (inside > 0.0) {
      /* A clear globe: what is in it, and its far side. */
      vec3 in_ = through * (1.0 - mirrored) * inside;
      float back = b + sqrt(h), k = horizon * horizon - dot(o, o) + b * b, hole = k > 0.0 ? b - sqrt(k) : 1e6;
      light += in_ * threaded(o, d, min(back, hole), px);
      if (hole < 1e5) {
        vec3 y = normalize(o + hole * d);
        light += in_ * studio(reflect(d, y), 0.05) * (0.04 + 0.96 * pow(1.0 - max(0.0, -dot(y, d)), 5.0)) * 0.5;
      } else {
        vec3 m, s;
        light += in_ * 0.35 * skin(o + back * d, d, -1.0, m, s);
      }
    }
    through *= mirrored;
    d = r;
    o = x + 1e-3 * x;
    if (max(through.r, through.b) < 0.004) break;
  }
  colour = vec4(light, 1);
}
