#version 300 es
// Draws one shape of a layer's mask, over the whole photo. The engine blends each into the ones before it.
// Matches falling() in masks.ts

precision highp float;
precision highp int;

// 0 covers everything, for turning a mask inside out; then 1 linear, 2 radial and 3 alpha
uniform int uKind;
// the mask's own size in pixels, and the photo's in long sides
uniform vec2 uSpan;
uniform vec2 uSides;
// a radial's middle, or where a linear is full, then where it ends, in long sides
uniform vec4 uAt;
// a radial's size each way and how much of it fades, then which way it's turned
uniform vec3 uRound;
uniform vec2 uWay;
uniform sampler2D uPicture;
// the perspective, as develop.glsl has it
uniform mat3 uStraight;
uniform int uBent;

out vec4 much;

void main() {
    vec2 lies = gl_FragCoord.xy / uSpan;
    vec2 off = lies * uSides - uAt.xy;
    float falls = 1.0;
    if (uKind == 1) {
        vec2 along = uAt.zw - uAt.xy;
        falls = 1.0 - smoothstep(0.0, 1.0, dot(off, along) / max(dot(along, along), 1e-9));
    } else if (uKind == 2) {
        vec2 on = vec2(dot(off, uWay), off.y * uWay.x - off.x * uWay.y) / uRound.xy;
        falls = 1.0 - smoothstep(1.0 - uRound.z, 1.0, length(on));
    } else if (uKind == 3) {
        vec3 at = uBent == 1 ? uStraight * vec3(lies, 1.0) : vec3(lies, 1.0);
        falls = textureLod(uPicture, at.xy / at.z, 0.0).r;
    }
    much = vec4(falls);
}
