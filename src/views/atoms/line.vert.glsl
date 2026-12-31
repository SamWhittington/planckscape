/* A line on the glass, from one place to another, as wide as it is drawn. */
in vec2 corner;
in vec4 ends;
in vec4 ink; /* a colour, and half its width in units of the picture */
uniform mat4 projectionMatrix, viewMatrix;
uniform vec2 pixel; /* a unit of the picture in the coordinates of the card, both ways */
out vec3 tint;
out float across;
void main() {
  mat4 m = projectionMatrix * viewMatrix;
  vec4 a = m * vec4(ends.xy, .002, 1), b = m * vec4(ends.zw, .002, 1), p = mix(a, b, .5 + .5 * corner.x);
  vec2 t = normalize((b.xy / b.w - a.xy / a.w) / pixel);
  p.xy += vec2(-t.y, t.x) * pixel * corner.y * ink.a * p.w;
  gl_Position = p;
  tint = ink.rgb;
  across = corner.y;
}
