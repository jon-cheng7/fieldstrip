#version 300 es
// Develops one pixel: light, then the style's colours, then grain.
// The light and colour steps match paint() in preview.ts, which does the thumbnails

precision highp float;
precision highp int;
precision highp sampler2DArray;

uniform sampler2D uPhoto;
uniform sampler2D uRamp;
uniform sampler2DArray uGrain;

// the photo's size, and where each pixel of the framed picture lies in it
uniform vec2 uSize;
uniform vec2 uFrom;
uniform mat2 uTurn;
// what shows past the photo's edges
uniform vec3 uBack;
// the corner of the picture we start from, and picture pixels to each of ours

uniform vec2 uCorner;
uniform float uScale;
// rows count up on screen and down when saving
uniform float uHigh;
uniform float uUp;
uniform float uPhotoLod;

uniform float uGain;
uniform float uContrast;
uniform float uLift;
uniform float uPull;
uniform float uWarm;
uniform float uSaturation;
uniform vec2 uLevels;

uniform float uShift;
uniform float uStrength;
uniform float uKeep;
uniform float uKeepReds;

// 0 none, 1 film, 2 speckle, 3 dither
uniform int uKind;
uniform float uAmount;
uniform float uRough;
uniform float uStray;
// grain patch texels to a photo pixel, and a crystal's radius in photo pixels
uniform float uTexels;
uniform float uCrystal;
uniform float uCell;

out vec4 colour;

const float PATCH = 512.0;
const float LAST = 16.0;
// smaller than the patch, so each square of grain can come from anywhere in it
const float SQUARE = 384.0;

float luma(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
}

uint scramble(ivec2 square, uint seed) {
    uint h = uint(square.x) * 1597334677u ^ uint(square.y) * 3812015801u ^ seed * 2798796415u;
    h = (h ^ (h >> 16)) * 2654435769u;
    h = (h ^ (h >> 15)) * 2246822519u;
    return h ^ (h >> 13);
}

// one patch's take on how far the grain strays from a flat tone
float patchStray(float tone, vec2 q) {
    q /= PATCH;
    // blending between texels softens grain too, so lean towards the sharper copy
    float lod = log2(max(uTexels * uScale, 0.0001)) - 0.5;
    float s = clamp(tone, 0.0, 1.0) * LAST;
    float i = min(floor(s), LAST - 1.0);
    vec2 bright = mix(
        textureLod(uGrain, vec3(q, i), lod).rg,
        textureLod(uGrain, vec3(q, i + 1.0), lod).rg,
        s - i
    );
    vec2 d = bright - clamp(tone, 0.0, 1.0);
    return mix(d.x, d.y, uRough) / length(vec2(1.0 - uRough, uRough));
}

// the same, at any point in patch texels, without the patch ever visibly repeating
float stray(float tone, vec2 at, uint seed) {
    vec2 square = floor(at / SQUARE);
    uint h = scramble(ivec2(square), seed);
    vec2 from = vec2(float(h & 511u), float((h >> 9) & 511u));
    float d = patchStray(tone, (((h >> 18) & 1u) == 1u ? at.yx : at) + from);
    // squares meet over a strip of plain patch, so no seam shows
    vec2 inside = at - square * SQUARE;
    vec2 near = min(inside, SQUARE - inside);
    float mine = smoothstep(2.0, 22.0, min(near.x, near.y));
    if (mine < 1.0) {
        float plain = patchStray(tone, at + float(seed) * vec2(151.0, 97.0));
        d = mix(plain, d, mine) / length(vec2(mine, 1.0 - mine));
    }
    return d;
}

float bayer(ivec2 p) {
    int x = p.x ^ p.y;
    int v = 0;
    for (int bit = 0; bit < 3; bit++)
        v |= (((x >> bit) & 1) << (5 - 2 * bit)) | (((p.y >> bit) & 1) << (4 - 2 * bit));
    return (float(v) + 0.5) / 64.0;
}

void main() {
    vec2 at = uCorner + vec2(gl_FragCoord.x, uHigh + uUp * gl_FragCoord.y) * uScale;
    vec2 lies = uFrom + uTurn * at;
    if (any(lessThan(lies, vec2(-0.75))) || any(greaterThan(lies, uSize + 0.75))) {
        colour = vec4(uBack, 1.0);
        return;
    }
    vec2 speck = at * uTexels;

    // the crystals are what the picture is made of, so edges break along them
    vec2 from = at;
    if (uKind == 1)
        from += vec2(stray(0.5, speck, 11u), stray(0.5, speck, 12u)) * uCrystal * 2.5 * uAmount;
    vec3 c = textureLod(uPhoto, (uFrom + uTurn * from) / uSize, uPhotoLod).rgb;

    c *= uGain * vec3(1.0 + uWarm, 1.0, 1.0 - uWarm);
    float was = clamp(luma(c), 0.0, 1.0);
    float nudge = uLift * (1.0 - was) * (1.0 - was) * was * 4.0 + uPull * was * was;
    c = (c + nudge - 0.5) * uContrast + 0.5;
    float grey = luma(c);
    c = clamp(grey + (c - grey) * uSaturation, 0.0, 1.0);

    float tone = clamp((luma(c) - uLevels.x) / (uLevels.y - uLevels.x), 0.0, 1.0);
    if (uKind == 2) tone += stray(tone, speck, 0u) * uAmount;
    float place = clamp(tone + uShift, 0.0, 1.0);
    vec3 ink = textureLod(uRamp, vec2((place * 255.0 + 0.5) / 256.0, 0.5), 0.0).rgb;
    float red = clamp((c.r - max(c.g, c.b)) * 3.0, 0.0, 1.0) * uKeepReds;
    c = mix(c, ink, (1.0 - max(uKeep, red)) * uStrength);

    if (uKind == 1) {
        // one layer shared, and one for each colour; blue is the coarsest
        // the shared one follows brightness, and spares whatever is near pure black or white
        float l = clamp(luma(c), 0.0, 1.0);
        vec3 room = sqrt(c * (1.0 - c) / max(l * (1.0 - l), 0.0001));
        vec3 d = stray(l, speck, 0u) * min(room, 1.2);
        if (uStray > 0.0) {
            vec3 own = vec3(
                stray(c.r, speck, 1u),
                stray(c.g, speck * 1.08, 2u),
                stray(c.b, speck * 0.8, 3u) * 1.15
            );
            d = mix(d, own, uStray) / length(vec2(1.0 - uStray, uStray));
        }
        c += d * uAmount;
    } else if (uKind == 3) {
        float edge = bayer(ivec2(floor(at / uCell)) & 7);
        vec3 flatter = min(floor(c * 3.0 + edge), 3.0) / 3.0;
        // cells too small to see average out to the plain picture
        c = mix(c, flatter, uAmount * clamp(uCell / uScale, 0.0, 1.0));
    }

    colour = vec4(clamp(c, 0.0, 1.0), 1.0);
}
