/* The halo that bright light has in every eye and lens: the picture at half size, again and again
   (`up` false), and back up, each size mixed into the next. After the "dual filter" of Bjorge (ARM). */
uniform sampler2D from;
uniform vec2 used; /* the part of `from` that holds the picture, in its coordinates */
uniform vec2 size; /* of what is drawn, in pixels */
uniform bool up;
out vec4 colour;
vec3 at(vec2 uv) { return texture(from, clamp(uv, vec2(0), used - 0.5 / vec2(textureSize(from, 0)))).rgb; }
void main() {
  vec2 uv = gl_FragCoord.xy / size * used, d = used / size * (up ? 0.5 : 0.25);
  vec3 c = up
    ? (at(uv + vec2(-2, 0) * d) + at(uv + vec2(2, 0) * d) + at(uv + vec2(0, 2) * d) + at(uv + vec2(0, -2) * d)
      + 2.0 * (at(uv + d) + at(uv - d) + at(uv + vec2(d.x, -d.y)) + at(uv + vec2(-d.x, d.y)))) / 12.0
    : (4.0 * at(uv) + at(uv + 2.0 * d) + at(uv - 2.0 * d) + at(uv + vec2(2.0 * d.x, -2.0 * d.y)) + at(uv + vec2(-2.0 * d.x, 2.0 * d.y))) / 8.0;
  colour = vec4(c, 0.5);
}
