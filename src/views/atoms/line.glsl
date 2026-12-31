in vec3 tint;
in float across;
out vec4 colour;
void main() { colour = vec4(tint * (1. - across * across), 1); }
