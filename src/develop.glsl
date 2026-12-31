#version 300 es
// Develops one pixel: light, then the style's colours, then the shutter's effects, the glow round bright lights, and grain.
// A photo that streaks or splits is drawn twice: up to its colours, then again with those moved about
// The light and colour steps match paint() in preview.ts, which does the thumbnails

precision highp float;
precision highp int;
precision highp sampler2DArray;

uniform sampler2D uPhoto;
uniform sampler2D uRamp;
uniform sampler2DArray uGrain;
uniform highp sampler2D uLight;
uniform highp sampler3D uFilm;
uniform highp sampler2D uRelief;
uniform highp sampler2D uVeil;
uniform highp sampler2D uHeld;
// how much of each layer falls on each place in the straightened photo, four layers to a sheet
uniform sampler2DArray uMasks;

// a swirl's lights, plain in pass 4 and streaked after it, and how much of the picture they cover
uniform highp sampler2D uLights;
uniform vec2 uLightsSpan;
uniform float uLightsScale;

// 0 does everything at once, 1 stops at the colours, and 2 carries on from them. 4 finds a swirl's lights in them, and 3 streaks those.
// what 1 drew is in uHeld: its corner in the picture, its size, and picture pixels to each of its own
uniform int uPass;
uniform vec2 uHeldFrom;
uniform vec2 uHeldSpan;
uniform float uHeldScale;

// the photo's size, and where each pixel of the framed picture lies in it
uniform vec2 uSize;
uniform vec2 uFrom;
uniform mat2 uTurn;
// the perspective, from shares of the straightened photo to the photo as it was; an area of 0 is none
uniform mat3 uStraight;
uniform float uStraightArea;
// what shows past the photo's edges
uniform vec3 uBack;
// the border's outer corners, in picture pixels, and its colour
uniform vec4 uMat;
uniform vec3 uMatInk;
// the date: how much of it lands on each pixel, and its glow or shadow; 0 for none, 1 as light, 2 as ink, 3 as video.
// then its drawing's corner and size in picture pixels, its colour, and how far its light spreads
uniform sampler2D uStamp;
uniform int uStampAs;
uniform vec4 uStampAt;
uniform vec3 uStampInk;
uniform vec2 uStampHalo;
// the corner of the picture we start from, and picture pixels to each of ours

uniform vec2 uCorner;
uniform float uScale;
// rows count up on screen and down when saving
uniform float uHigh;
uniform float uUp;
uniform float uPhotoLod;

// the long exposure: from a streak's middle to its end in picture pixels
uniform vec2 uStreak;
// the colour split: 0 slides, 1 twists and 2 warps, and what splitOf() in split.ts gives for each
uniform int uSplitKind;
uniform vec2 uSplit;
// which layer is the subject, which stays put, and -1 for none; then 1 when it's all that moves
uniform int uSubject;
uniform int uSubjectOnly;

uniform float uGain;
// how bright the photo's 1 is; more than white in a RAW
uniform float uRange;
uniform float uContrast;
uniform float uLift;
uniform float uPull;
uniform float uBend;
uniform float uDepth;
// how much haze to clear, or add below 0, and its colour
uniform float uDehaze;
uniform vec3 uAir;
uniform vec3 uWhite;
uniform float uSharpen;
uniform float uMore;
uniform vec2 uLevels;
// the same for a film, which may take the light as it is
uniform vec2 uFilmLevels;

uniform float uShift;
uniform float uStrength;
uniform float uKeep;
uniform float uKeepReds;
// 1 when the style is a real film, looked up in uFilm
uniform float uIsFilm;
// for Solarise: how brightly outlines glow, none at 0, and the tone they glow at;
// then how far apart the tones either side of one are, in photo pixels
uniform vec2 uRim;
uniform float uApart;
// and how far round a place counts towards it being among leaves
uniform float uAmong;

// false leaves out the slow effects, so the page can start on a shader that's quick to build;
// needsWhole() in engine.ts says which those are
const bool WHOLE = IS_WHOLE;

const int MOST = MOST_SWATCHES;
// changes to single colours: each one in OKLab with its range, then its turn, saturation and lightness
uniform int uSwatches;
uniform vec4 uPicks[MOST];
uniform vec3 uTweaks[MOST];
// 1 to grey everything they don't reach
uniform int uOnly;

const int MOST_ON = MOST_LAYERS;
// each layer that does something, lowest first: its light, contrast, shadows and highlights,
// then its midtones, saturation, clarity and how much of the filter shows,
// then its white balance, and 1 when any of that but the filter does something
uniform int uLayers;
uniform vec4 uLayerLight[MOST_ON];
uniform vec4 uLayerRest[MOST_ON];
uniform vec4 uLayerWhite[MOST_ON];
// which of the masks is its own, and how many sheets those are on
uniform int uLayerMask[MOST_ON];
uniform int uSheets;
// the layer to show in red, and -1 for none
uniform int uReddened;

// 1 when graded: the tints for shadows, midtones and highlights with their light, then the middle tone, the blending and how vivid all colours are
uniform int uGraded;
uniform vec3 uTints[3];
uniform vec3 uRegions;

// 0 none, 1 film, 2 speckle, 3 dither
uniform int uKind;
uniform float uAmount;
uniform float uRough;
uniform float uStray;
// grain patch texels to a photo pixel, and a crystal's radius in photo pixels
uniform float uTexels;
uniform float uCrystal;
uniform float uCell;

// how strong the glow is, its colour, and which sizes of the light make its near and far parts
uniform float uGlow;
uniform vec3 uGlowTint;
uniform vec2 uGlowSizes;
// 1 when every light glows in its own colour
uniform float uGlowOwn;
uniform float uThreshold;
uniform float uMist;

// the framed picture's size
uniform vec2 uPicture;

// darkens the edges below 0 and pales them above, from where, and over how far; a corner is 1 from the middle
uniform float uVignette;
uniform float uVignetteFrom;
uniform float uVignetteSoft;

// 1 when light leaks in: the side it comes from, how far off that is and how far in it comes, then its light and shape
// the flare's kind, and none at 0; its light; its brightness, size, hue and how vivid it is
uniform int uFlares;
uniform vec2 uFlareAt;
uniform vec4 uFlare;
uniform vec3 uFlareInk;

// the oil film's strength, bands and hue
uniform vec3 uOil;

// the ribs: which way they repeat, how wide each is and how strongly they bend, in long sides
uniform vec4 uRibs;
// the prism and the diopter, as glass.ts has them
uniform vec4 uPrism;
uniform vec3 uSlices;
uniform vec4 uSwirl;
uniform vec4 uDiopter;
uniform vec2 uCloser;
// how far the glass blurs here, in long sides
float blurred = 0.0;
// how much smaller the glass makes things, in mipmap levels
float shrunk = 0.0;

uniform int uLeaks;
uniform vec4 uLeak;
uniform vec2 uLeakKind;
uniform vec3 uLeakInk;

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

// brightened tones ease off under white; this and the next two match light.ts
float eased(float tone, float top) {
    if (top <= 1.0 || tone <= 0.6) return min(tone, 1.0);
    float along = min(1.0, (tone - 0.6) / (top - 0.6));
    return 0.6 + 0.4 * (1.0 - pow(1.0 - along, (top - 0.6) / 0.4));
}

float bowed(float tone, float contrast) {
    if (contrast <= 1.0) return (tone - 0.5) * contrast + 0.5;
    float off = clamp(tone, 0.0, 1.0) * 2.0 - 1.0;
    return 0.5 + sign(off) * (1.0 - pow(1.0 - abs(off), contrast)) * 0.5;
}

// a colour as its grey and how far each channel is from it, paled until it fits
vec3 fitted(float grey, vec3 off) {
    float base = clamp(grey, 0.0, 1.0);
    vec3 room = mix(vec3(base), vec3(1.0 - base), step(0.0, off)) / max(abs(off), 1e-5);
    return base + off * min(1.0, min(room.r, min(room.g, room.b)));
}

// what's brighter than white brought back under it, halfway between keeping its colour and letting it pale
vec3 under(vec3 c, float gain, float top) {
    if (top <= 1.0) return c;
    float most = max(max(c.r, max(c.g, c.b)), 1e-4);
    float whole = max(luma(c), 1e-4);
    float pale = eased(whole, gain);
    return 0.5 * (fitted(pale, (c - whole) * pale / whole) + c * eased(most, top) / most);
}

// bright light in real amounts, as gather() in halation.ts has it
vec3 bright(vec3 c) {
    vec3 real = pow(under(c * uRange, uRange, uRange), vec3(2.2));
    float all = max(dot(real, vec3(0.6, 0.35, 0.05)), real.r * 0.9);
    if (uGlowOwn > 0.5) all = max(all, max(real.g, real.b) * 0.9);
    float over = max(0.0, (all - uThreshold) / (1.0 - uThreshold));
    float light = over * over * over;
    return uGlowOwn > 0.5 ? light * real / max(max(real.r, max(real.g, real.b)), 0.0001) : vec3(light);
}

// where a place in the straightened photo is in the textures
vec2 source(vec2 lies) {
    if (uStraightArea == 0.0) return lies / uSize;
    vec3 at = uStraight * vec3(lies / uSize, 1.0);
    return at.xy / at.z;
}

// how much smaller to look for it there, as perspective shrinks some places more than others
float lodAt(vec2 lies) {
    if (uStraightArea == 0.0) return uPhotoLod + shrunk;
    float deep = (uStraight * vec3(lies / uSize, 1.0)).z;
    return max(0.0, uPhotoLod + 0.5 * log2(uStraightArea / (deep * deep * deep))) + shrunk;
}

// one size of a small texture, smoothed so its pixels never show
vec3 smoothly(highp sampler2D from, vec2 at, float size) {
    vec2 wide = vec2(textureSize(from, int(size)));
    vec2 p = at * wide - 0.5;
    vec2 f = fract(p);
    p -= f;
    vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
    vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
    vec2 w3 = f * f * f / 6.0;
    vec2 near = w0 + w1;
    vec2 far = 1.0 - near;
    vec2 a = (p - 0.5 + w1 / near) / wide;
    vec2 b = (p + 1.5 + w3 / far) / wide;
    return near.y * (near.x * textureLod(from, a, size).rgb + far.x * textureLod(from, vec2(b.x, a.y), size).rgb)
        + far.y * (near.x * textureLod(from, vec2(a.x, b.y), size).rgb + far.x * textureLod(from, b, size).rgb);
}

// how much of a layer falls on a place in the photo, 0-1
float falls(int layer, vec2 lies) {
    return textureLod(uMasks, vec3(lies / uSize, float(layer / 4)), 0.0)[layer % 4];
}

// every layer's share of one place, read once for all of them
vec4 shares[2];
void share(vec2 lies) {
    shares[0] = textureLod(uMasks, vec3(lies / uSize, 0.0), 0.0);
    if (uSheets > 1) shares[1] = textureLod(uMasks, vec3(lies / uSize, 1.0), 0.0);
}
float shareOf(int i) {
    int mask = uLayerMask[i];
    return shares[mask / 4][mask % 4];
}

// how much a place in the photo moved, 0-1; matches stirred() in masks.ts
float moves(vec2 lies) {
    if (uSubject < 0) return 1.0;
    float on = falls(uSubject, lies);
    return uSubjectOnly == 1 ? on : 1.0 - on;
}

// how much a point of a streak counts, from -1 to 1 along it
float counts(vec2 lies, float t) {
    if (any(lessThan(lies, vec2(0.0))) || any(greaterThan(lies, uSize))) return 0.0;
    return (1.0 - smoothstep(0.6, 1.1, abs(t))) * max(0.001, moves(lies));
}

// a place in the photo: as it was taken, or with its colours done and its tone last
vec4 taken(vec2 lies, float lod, bool done) {
    if (!done) return vec4(textureLod(uPhoto, source(lies), lod).rgb, 0.0);
    return textureLod(uHeld, (transpose(uTurn) * (lies - uFrom) - uHeldFrom) / uHeldSpan, lod);
}

// the photo's finest detail made clearer, at whatever size it's drawn
vec3 sharper(vec3 c, vec2 lies) {
    if (uSharpen == 0.0) return c;
    float far = max(1.0, uScale) * exp2(shrunk);
    float lod = lodAt(lies);
    float own = luma(c);
    float sum = own * 4.0;
    float low = own;
    float high = own;
    for (int y = -1; y <= 1; y++)
        for (int x = -1; x <= 1; x++) {
            if (x == 0 && y == 0) continue;
            float near = luma(taken(clamp(lies + vec2(x, y) * far, vec2(0.0), uSize), lod, false).rgb);
            sum += near * (x == 0 || y == 0 ? 2.0 : 1.0);
            low = min(low, near);
            high = max(high, near);
        }
    float fine = own - sum / 16.0;
    // faint specks are the camera's own noise, so they're left
    fine *= smoothstep(0.002, 0.01, abs(fine)) * uSharpen * 3.0;
    // a little past its neighbours is crisp, and more is a halo
    return c + clamp(own + fine, low - 0.06 * uSharpen, high + 0.06 * uSharpen) - own;
}

// the photo with the shutter held open; matches streaked() in streak.ts
vec4 expose(vec2 lies, vec2 along, float jitter, bool done) {
    float far = length(along) * 2.0;
    float least = done ? shrunk : lodAt(lies);
    vec4 plain = taken(lies, least, done);
    if (far < uScale) return plain;
    int steps = int(clamp(far / uScale / 1.5, 2.0, 96.0));
    float texels = far / float(steps) * (done ? 1.0 / uHeldScale : float(textureSize(uPhoto, 0).x) / uSize.x);
    float lod = max(least, log2(texels) - 1.0);
    vec4 sum = vec4(0.0);
    float all = 0.0;
    for (int i = 0; i < steps; i++) {
        float t = (float(i) + jitter) / float(steps) * 2.0 - 1.0;
        vec2 spot = lies + along * t;
        float much = counts(spot, t);
        if (much == 0.0) continue;
        // lights were brighter than the photo could hold, so they leave trails
        vec4 real = pow(taken(spot, lod, done), vec4(2.2));
        sum += real / (1.0 - 0.8 * real) * much;
        all += much;
    }
    if (all == 0.0) return plain;
    sum /= all;
    return pow(sum / (1.0 + 0.8 * sum), vec4(1.0 / 2.2));
}

// a place past the edges, brought back in as if mirrored
vec2 inside(vec2 lies) {
    return uSize - abs(uSize - mod(lies, uSize * 2.0));
}

// where a colour that moved came from, past the edges as if mirrored; matches splitUp() in split.ts
vec2 apart(vec2 lies, vec2 far) {
    far *= moves(lies);
    // nor does it take any of the sharp subject's colour
    vec2 spot = lies + far * moves(lies + far);
    return uSize - abs(uSize - abs(spot));
}

vec3 lightAt(vec2 at, float size) {
    vec3 all = smoothly(uLight, at, size);
    return uGlowOwn > 0.5 ? all : all.rrr;
}

vec3 softLight(vec2 at, float size) {
    float below = min(floor(size), 6.0);
    return mix(lightAt(at, below), lightAt(at, below + 1.0), size - below);
}

// matches labOf() in recolour.ts
vec3 toLab(vec3 c) {
    vec3 real = pow(c, vec3(2.2));
    vec3 lms = pow(max(vec3(
        dot(real, vec3(0.4122214708, 0.5363325363, 0.0514459929)),
        dot(real, vec3(0.2119034982, 0.6806995451, 0.1073969566)),
        dot(real, vec3(0.0883024619, 0.2817188376, 0.6299787005))
    ), 0.0), vec3(1.0 / 3.0));
    return vec3(
        dot(lms, vec3(0.2104542553, 0.793617785, -0.0040720468)),
        dot(lms, vec3(1.9779984951, -2.428592205, 0.4505937099)),
        dot(lms, vec3(0.0259040371, 0.7827717662, -0.808675766))
    );
}

// matches unlab()
vec3 fromLab(vec3 lab) {
    vec3 lms = vec3(
        dot(lab, vec3(1.0, 0.3963377774, 0.2158037573)),
        dot(lab, vec3(1.0, -0.1055613458, -0.0638541728)),
        dot(lab, vec3(1.0, -0.0894841775, -1.291485548))
    );
    lms *= lms * lms;
    vec3 real = vec3(
        dot(lms, vec3(4.0767416621, -3.3077115913, 0.2309699292)),
        dot(lms, vec3(-1.2684380046, 2.6097574011, -0.3413193965)),
        dot(lms, vec3(-0.0041960863, -0.7034186147, 1.707614701))
    );
    // a colour the screen can't show fades until it can, keeping its hue
    float grey = clamp(lab.x * lab.x * lab.x, 0.0, 1.0);
    float keep = 1.0;
    for (int i = 0; i < 3; i++) {
        if (real[i] > 1.0) keep = min(keep, (1.0 - grey) / (real[i] - grey));
        if (real[i] < 0.0) keep = min(keep, grey / (grey - real[i]));
    }
    return pow(clamp(grey + (real - grey) * keep, 0.0, 1.0), vec3(1.0 / 2.2));
}

// matches grading() in grade.ts
vec3 grade(vec3 c) {
    vec3 lab = toLab(c);
    float low = uRegions.x - 0.15;
    float high = uRegions.x + 0.15;
    float dark = 1.0 - smoothstep(low - uRegions.y, low + uRegions.y, lab.x);
    float light = smoothstep(high - uRegions.y, high + uRegions.y, lab.x);
    vec3 tint = dark * uTints[0] + max(0.0, 1.0 - dark - light) * uTints[1] + light * uTints[2];
    return fromLab(vec3(clamp(lab.x + tint.z, 0.0, 1.0), lab.yz * uRegions.z + tint.xy));
}

// matches recolouring() in recolour.ts
vec3 recolour(vec3 c) {
    vec3 lab = toLab(c);
    vec3 now = lab;
    float most = 0.0;
    for (int i = 0; i < uSwatches; i++) {
        vec4 pick = uPicks[i];
        float strong = length(pick.yz);
        // greys have no hue to go by, so they go by nearness instead
        float coloured = smoothstep(0.02, 0.05, strong);
        float off = abs(atan(pick.y * lab.z - pick.z * lab.y, dot(pick.yz, lab.yz) + 1e-9));
        float reach = 0.14 + 1.12 * pick.w;
        float byHue = (1.0 - smoothstep(reach * 0.5, reach, off))
            * smoothstep(0.1, 0.4, length(lab.yz) / max(strong, 1e-4));
        float near = 0.015 + 0.07 * pick.w;
        float byGrey = 1.0 - smoothstep(near * 0.5, near, distance(lab.yz, pick.yz));
        float deep = (0.1 + 0.3 * pick.w) * (0.4 + 0.6 * coloured);
        float much = mix(byGrey, byHue, coloured) * (1.0 - smoothstep(deep, deep * 2.0, abs(lab.x - pick.x)));
        most = max(most, much);
        vec3 tweak = uTweaks[i];
        float lift = tweak.z * 0.6;
        vec2 turn = vec2(cos(tweak.x), sin(tweak.x)) * tweak.y * (1.0 + min(0.0, lift));
        vec3 to = vec3(
            lift < 0.0 ? now.x * (1.0 + lift) : now.x + (1.0 - now.x) * lift,
            now.y * turn.x - now.z * turn.y,
            now.y * turn.y + now.z * turn.x
        );
        now = mix(now, to, much);
    }
    vec3 made = most > 0.0 ? fromLab(now) : c;
    return uOnly == 1 ? mix(vec3(luma(c) * 0.35), made, most) : made;
}

// the light round a place, streaked too
vec3 glowAt(vec2 lies, vec2 along, float size) {
    if (length(along) * 2.0 < uScale) return softLight(source(lies), size);
    vec3 sum = vec3(0.0);
    float all = 0.0001;
    for (int i = 0; i < 12; i++) {
        float t = (float(i) + 0.5) / 6.0 - 1.0;
        vec2 spot = lies + along * t;
        float much = counts(spot, t);
        sum += softLight(source(spot), size) * much;
        all += much;
    }
    return sum / all;
}

float ripple(float u) {
    float shape = uLeakKind.y;
    return 0.5 + 0.25 * sin(u * 5.0 + shape * 1.7) + 0.15 * sin(u * 11.0 + shape * 2.9) + 0.1 * sin(u * 19.0 + shape * 4.1);
}

// matches leakAt() in leak.ts
float leaked(vec2 p) {
    float reach = uLeak.w;
    float deep = max(0.0, 0.5 - dot(p, uLeak.xy) / uLeak.z / 2.0);
    float u = p.y * uLeak.x - p.x * uLeak.y;
    float wide = reach * (0.35 + 0.9 * ripple(u));
    float wash = exp(-1.5 * deep * deep / (wide * wide));
    // where most of it gets in
    float off = (u - (fract(uLeakKind.y * 0.618) - 0.5) * 0.7) / 0.16;
    float core = exp(-off * off) * exp(-deep / reach / 0.35);
    return uLeakKind.x * (wash * (0.3 + 0.9 * ripple(u + 3.0)) + core * 5.0);
}

float bayer(ivec2 p) {
    int x = p.x ^ p.y;
    int v = 0;
    for (int bit = 0; bit < 3; bit++)
        v |= (((x >> bit) & 1) << (5 - 2 * bit)) | (((p.y >> bit) & 1) << (4 - 2 * bit));
    return (float(v) + 0.5) / 64.0;
}

// a colour round the wheel, as a coated lens would tint it
vec3 coating(float turn) {
    vec3 hue = 0.5 + 0.5 * cos(6.28318 * (turn + uFlare.z + vec3(0.0, -0.3333, 0.3333)));
    return mix(vec3(0.6), hue, 0.8 * uFlare.w);
}

// one reflection of the shutter's six-sided hole; brighter at its rim
float ghost(vec2 p, float radius, float soft) {
    vec2 q = abs(p);
    float d = max(q.y, dot(q, vec2(0.866, 0.5))) / radius;
    return smoothstep(1.0, 1.0 - soft, d) * (0.45 + 0.55 * d * d * d);
}

// the light a flare adds at a place, measured from the middle in long sides
vec3 flared(vec2 p) {
    float size = uFlare.y;
    vec2 off = (p - uFlareAt) / size;
    float d = length(off);
    vec3 light = (uFlareInk * 0.5 + 0.5) * exp(-d * d * 2000.0) * 3.0;
    light += uFlareInk * (0.55 * exp(-d * 14.0) + 0.16 * exp(-d * 3.5));

    if (uFlares == 1) {
        // where each lies on the line from the light through the middle, its size, and how strong
        const vec3 GHOSTS[8] = vec3[8](
            vec3(0.62, 0.028, 0.22), vec3(0.40, 0.013, 0.45),
            vec3(0.18, 0.045, 0.12), vec3(-0.30, 0.022, 0.32),
            vec3(-0.52, 0.065, 0.11), vec3(-0.86, 0.036, 0.24),
            vec3(-1.20, 0.110, 0.08), vec3(-1.55, 0.050, 0.16)
        );
        for (int i = 0; i < 8; i++) {
            vec3 g = GHOSTS[i];
            float soft = i % 2 == 0 ? 0.35 : 0.12;
            light += coating(float(i) * 0.23 + 0.05) * ghost(p - uFlareAt * g.x, g.y * size, soft) * g.z;
        }
        // a thin rainbow round the light
        float band = (d - 0.3) / 0.022;
        light += coating(0.35 - band * 0.16) * exp(-band * band) * 0.07;
    } else if (uFlares == 2) {
        float x = abs(off.x);
        float y = abs(off.y);
        light += (uFlareInk * 0.8 + 0.2) * exp(-y / 0.0028) * exp(-x * 2.2) * 1.6;
        light += uFlareInk * exp(-y / 0.014) * exp(-x * 3.2) * 0.45;
        for (int i = 0; i < 3; i++) {
            vec2 at = p + uFlareAt * (0.45 + 0.5 * float(i));
            light += uFlareInk * ghost(at * vec2(1.0, 0.45), (0.02 + 0.012 * float(i)) * size, 0.5) * 0.14;
        }
    } else {
        // six blades, six long rays and six short
        for (int i = 0; i < 6; i++) {
            float turn = 0.2 + float(i) * 0.5236;
            vec2 way = vec2(cos(turn), sin(turn));
            float along = abs(dot(off, way));
            float beside = abs(dot(off, vec2(-way.y, way.x)));
            float fade = i % 2 == 0 ? 8.0 : 18.0;
            vec3 tint = mix(uFlareInk, coating(along * 2.5), 0.25);
            light += tint * exp(-beside / (0.0016 + 0.004 * exp(-along * 30.0))) * exp(-along * fade) * 1.3;
        }
    }
    return light * uFlare.x;
}

// the colours an oil film throws back: light off its top and bottom meets, and each colour cancels
// at its own thickness. The film is thicker where the photo is lighter, and it runs a little
vec3 oiled(vec2 lies) {
    vec2 spot = source(lies);
    vec2 p = spot * uSize / max(uSize.x, uSize.y);
    vec2 q = p * 5.0;
    q += 0.7 * vec2(sin(q.y * 1.3 + 0.8), sin(q.x * 1.1 + 2.1));
    q += 0.35 * vec2(sin(q.y * 2.9 + 4.0), sin(q.x * 2.3 + 1.2));
    float run = sin(q.x + 0.6 * q.y) * 0.5 + sin(q.y * 1.7 - 0.4 * q.x) * 0.3;
    vec2 shape = smoothly(uRelief, spot, 0.0).rg;
    float thick = shape.g + shape.r * 0.4 + run * 0.16;
    // in nanometres, there and back
    float path = 560.0 + uOil.z * 280.0 + thick * mix(250.0, 3200.0, uOil.y * uOil.y);
    vec3 turns = path / vec3(640.0, 540.0, 450.0);
    // thicker film goes paler, as more colours overlap
    return 0.5 - 0.5 * cos(6.28318 * turns) * exp(-turns * turns * 0.012);
}

// where in the picture you see through the glass, in picture pixels; matches the reach in glass.ts.
// way runs from red above 0 to blue below, as thick glass bends each differently.
// shade is how much light gets through, and how much the glass adds
vec2 glassy(vec2 at, float way, out vec2 shade) {
    shade = vec2(1.0, 0.0);
    shrunk = 0.0;
    blurred = 0.0;
    float side = max(uPicture.x, uPicture.y);
    vec2 p = (at - uPicture * 0.5) / side;

    if (uCloser.x + uCloser.y > 0.0) {
        // the edge of the glass is thick, and smears what's behind it
        float under = smoothstep(-0.02, 0.02, dot(p - uDiopter.zw, uDiopter.xy));
        float edge = 4.0 * under * (1.0 - under);
        p = uDiopter.zw + (p - uDiopter.zw) / (1.0 + uCloser.x * under * (1.0 + 0.04 * way));
        p += uDiopter.xy * edge * 0.006 * way;
        blurred = uCloser.y * under + 0.004 * edge;
        shade.x *= 1.0 - 0.12 * edge;
    }

    if (uSlices.x > 0.0) {
        vec2 q = p - uPrism.xy;
        float r = length(q);
        float clear = uPrism.z;
        float slice = 6.28318 / uSlices.x;
        float turn = atan(q.y, q.x) - uSlices.y + 1.5708;
        float which = floor(turn / slice + 0.5);
        float off = turn - which * slice;
        float past = smoothstep(clear, clear * 1.35 + 0.001, r);
        // where two slices meet, or the clear spot ends
        float seam = min(r * sin(max(0.0, slice * 0.5 - abs(off))), 1.0);
        if (uSlices.z > 0.5) {
            if (r > clear) {
                float on = abs(off) + uSlices.y - 1.5708;
                p = uPrism.xy + r * (1.0 + 0.05 * uPrism.w * way * past) * vec2(cos(on), sin(on));
            }
        } else {
            float on = which * slice + uSlices.y - 1.5708;
            p -= vec2(cos(on), sin(on)) * clear * 2.3 * past * (1.0 + 0.17 * uPrism.w * way);
            shrunk += 5.0 * past * (1.0 - past);
            shade.x *= 1.0 - 0.3 * past * (1.0 - smoothstep(0.0, 0.004, seam));
        }
    }

    if (uRibs.w > 0.0) {
        float u = dot(p, uRibs.xy) / uRibs.z + 0.5;
        float g = fract(u) * 2.0 - 1.0;
        p += uRibs.xy * uRibs.z * uRibs.w * g * (0.5 + g * g);
        // it only squeezes one way, so half of that is kept sharp
        shrunk += 0.5 * log2(1.0 + uRibs.w * (1.0 + 6.0 * g * g));
        float seam = pow(abs(g), 8.0);
        shade.x *= 1.0 - 0.35 * uRibs.w * seam;
        float gleam = (g + 0.62) / 0.14;
        shade.y += 0.06 * uRibs.w * exp(-gleam * gleam);
    }
    return p * side + uPicture * 0.5;
}

// how far a colour goes from a place, in picture pixels; way is 1 for red and -1 for blue. Matches drift() in split.ts
vec2 drift(vec2 lies, float way) {
    if (uSplitKind == 0) return uSplit * way;
    vec2 at = transpose(uTurn) * (lies - uFrom) - uPicture * 0.5;
    if (uSplitKind == 1) return (uSplit.x * vec2(-at.y, at.x) + uSplit.y * at) * way;
    vec2 u = at / max(uPicture.x, uPicture.y) * 7.0 + way * vec2(1.3, -2.1);
    float b = uSplit.y;
    vec2 p = u + 0.8 * vec2(sin(u.y * 0.9 + b + way), sin(u.x * 1.1 - b + 2.0));
    return uSplit.x * vec2(
        0.65 * sin(p.y + b) + 0.35 * sin(p.x * 1.9 - b + 4.0 * way),
        0.65 * sin(p.x - b + 1.0) + 0.35 * sin(p.y * 2.1 + b - way)
    );
}

// streaked, then split
vec4 moved(vec2 spot, vec2 along, float jitter, bool done) {
    if (!WHOLE) return taken(spot, lodAt(spot), false);
    vec4 c = expose(spot, along, jitter, done);
    if (uSplit != vec2(0.0)) {
        c.r = expose(apart(spot, -(uTurn * drift(spot, 1.0))), along, jitter, done).r;
        c.b = expose(apart(spot, -(uTurn * drift(spot, -1.0))), along, jitter, done).b;
    }
    return c;
}

// how far each way the rainbow runs, so that its reds average 1 and its blues -1
const float WAVES = 1.5;

// what the eye makes of one place in the rainbow. Together they make white
vec3 spectrum(float wave) {
    return max(vec3(0.0), 1.0 - abs(wave - vec3(1.0, 0.0, -1.0)));
}

// the finished colours through a prism or diopter, a little at a time along the rainbow
vec4 through(vec2 at, vec2 rough, vec2 along, float jitter) {
    vec2 shade;
    float side = max(uPicture.x, uPicture.y);
    float far = length(glassy(at, WAVES, shade) - glassy(at, -WAVES, shade)) / uHeldScale;
    float soft = blurred * side / uHeldScale;
    bool blurs = soft >= 1.0;
    int many = int(clamp(ceil(far / 1.5), 3.0, 24.0));
    if (blurs) many = 48;
    // a streak hides the steps, and would be slow to do so many times
    if (uStreak != vec2(0.0)) many = min(many, 6);
    float gap = max(far / float(many), blurs ? soft * 2.0 / sqrt(float(many)) : 0.0);
    vec4 sum = vec4(0.0);
    vec3 all = vec3(0.0);
    for (int i = 0; i < many; i++) {
        float wave = ((float(i) + 0.5) / float(many) * 2.0 - 1.0) * WAVES;
        vec2 spot = uFrom + uTurn * (glassy(at, wave, shade) + rough);
        shrunk += log2(max(1.0, gap));
        if (blurs) {
            float turn = float(i) * 2.39996;
            spot += sqrt(fract(float(i) * 0.61803 + 0.5)) * blurred * side * vec2(cos(turn), sin(turn));
        }
        spot = inside(spot);
        vec3 ink = spectrum(wave);
        all += ink;
        if (uSplit == vec2(0.0)) {
            vec4 c = expose(spot, along, jitter, true);
            sum += vec4(pow(c.rgb, vec3(2.2)) * ink, c.a * ink.g);
            continue;
        }
        for (int c = 0; c < 3; c++) {
            if (ink[c] == 0.0) continue;
            vec2 near = c == 1 ? spot : apart(spot, -(uTurn * drift(spot, 1.0 - float(c))));
            vec4 seen = expose(near, along, jitter, true);
            sum[c] += pow(seen[c], 2.2) * ink[c];
            if (c == 1) sum.a += seen.a * ink.g;
        }
    }
    return vec4(pow(sum.rgb / all, vec3(1.0 / 2.2)), sum.a / all.g);
}

// a copy's turn from the one before; matches TO_A_RING in glass.ts
const float NEXT = 0.628318;

// the light at a place, given from the clear spot's middle in long sides. Only what stands out
// from round about counts, or a bright sky would be one big light
vec3 lampOf(vec2 q) {
    float side = max(uPicture.x, uPicture.y);
    vec2 at = ((q + uPrism.xy) * side + uPicture * 0.5) / uHeldSpan;
    vec3 real = pow(textureLod(uHeld, at, 0.0).rgb, vec3(2.2));
    float broad = max(0.0, floor(log2(side / uHeldScale * 0.02)));
    vec3 round = pow(smoothly(uHeld, at, broad), vec3(2.2));
    float peak = max(real.r, max(real.g, real.b));
    float over = peak - 1.5 * max(round.r, max(round.g, round.b));
    // lights near the clear spot make rings, and those far off only a haze
    float near = exp(-dot(q, q) * 14.0);
    // the brightest were brighter than the photo could hold
    return real * smoothstep(0.3, 0.6, over) * (1.0 + 3.0 * smoothstep(0.6, 1.0, peak)) * near;
}

// and once those have been found
vec3 lampAt(vec2 q, float lod) {
    vec2 at = ((q + uPrism.xy) * max(uPicture.x, uPicture.y) + uPicture * 0.5) / uLightsSpan;
    vec2 room = min(at, 1.0 - at);
    return min(room.x, room.y) <= 0.0 ? vec3(0.0) : textureLod(uLights, at, lod).rgb;
}

// the lights with a streak outwards from each, and a thin line to where its next copy will be
vec3 gathered(vec2 q) {
    vec2 way = q / max(length(q), 0.0001);
    vec3 streak = vec3(0.0);
    vec3 all = vec3(0.0001);
    for (int i = 0; i < 48; i++) {
        float t = (float(i) + 0.5) / 48.0;
        float wave = (fract(float(i) * 0.61803 + 0.5) * 2.0 - 1.0) * WAVES;
        vec3 ink = spectrum(wave) * exp(-3.5 * t);
        streak += lampAt(q - way * (t * 0.055 - wave * uPrism.w * 0.008), 1.0) * ink;
        all += ink;
    }
    vec3 line = vec3(0.0);
    for (int i = 0; i < 64; i++) {
        float t = (float(i) + 0.5) / 64.0;
        vec2 on = vec2(cos(t * NEXT), sin(t * NEXT)) / pow(uSwirl.y, t);
        vec2 from = vec2(on.x * q.x + on.y * q.y, on.x * q.y - on.y * q.x);
        // it's too thin for more of the rainbow than this
        vec2 off = way * uPrism.w * 0.003;
        line += vec3(lampAt(from + off, 2.0).r, lampAt(from, 2.0).g, lampAt(from - off, 2.0).b);
    }
    return lampAt(q, 0.0) + 3.0 * streak / all + 0.07 * line;
}

// what a swirl adds at a place in the picture
vec3 swirled(vec2 at) {
    float side = max(uPicture.x, uPicture.y);
    vec2 p = (at - uPicture * 0.5) / side - uPrism.xy;
    float past = smoothstep(uPrism.z * 0.8, uPrism.z * 1.2, length(p));
    if (past == 0.0) return vec3(0.0);
    float lod = log2(uScale / uLightsScale);
    vec3 sum = vec3(0.0);
    float grown = 1.0;
    for (int i = 1; i <= int(uSwirl.x); i++) {
        grown *= uSwirl.y;
        vec2 on = vec2(cos(float(i) * NEXT), sin(float(i) * NEXT)) / grown;
        vec2 q = p - uSwirl.zw * (grown - 1.0);
        q = vec2(on.x * q.x + on.y * q.y, on.x * q.y - on.y * q.x);
        vec2 spot = ((q + uPrism.xy) * side + uPicture * 0.5) / uLightsSpan;
        vec2 room = min(spot, 1.0 - spot);
        float edge = min(room.x, room.y);
        if (edge <= 0.0) continue;
        sum += textureLod(uLights, spot, max(0.0, lod - log2(grown))).rgb
            * smoothstep(0.0, 0.02, edge) / grown;
    }
    // more rings are each a little fainter, or many would be all glare
    return sum * past * sqrt(40.0 / uSwirl.x);
}

float dustAt(float tone, vec2 speck) {
    return uKind == 2 ? stray(tone, speck, 0u) * uAmount : 0.0;
}

vec3 inkAt(float tone) {
    float place = clamp(tone + uShift, 0.0, 1.0);
    return textureLod(uRamp, vec2((place * 255.0 + 0.5) / 256.0, 0.5), 0.0).rgb;
}

float skinned(vec3 c, float strong) {
    if (c.r < c.g || c.g < c.b) return 0.0;
    float hue = (c.g - c.b) / max(c.r - c.b, 1e-4);
    return (1.0 - smoothstep(0.15, 0.38, abs(hue - 0.42)))
        * smoothstep(0.05, 0.15, strong)
        * (1.0 - smoothstep(0.55, 0.75, strong));
}

// matches lighting() in light.ts. light is its gain, contrast, shadows and highlights; rest its midtones and saturation
vec3 lit(vec3 c, float relief, vec3 white, vec4 light, vec2 rest) {
    float contrast = light.y;
    float more = rest.y;
    c *= light.x * white;
    float top = light.x * max(white.r, max(white.g, white.b));
    c = under(c, light.x, top);

    float was = clamp(luma(c), 0.0, 1.0);
    // spares whatever is near black or white
    float nudge = light.z * (1.0 - was) * (1.0 - was) * was * 4.0 + light.w * was * was
        + relief * min(1.0, 6.0 * was * (1.0 - was));
    c = fitted(bowed(was + nudge, contrast), (c - was) * (contrast > 1.0 ? sqrt(contrast) : contrast));

    float grey = luma(c);
    if (more > 0.0) {
        float most = max(c.r, max(c.g, c.b));
        float strong = (most - min(c.r, min(c.g, c.b))) / max(most, 1e-4);
        // dull colours gain the most, and strong ones go deeper instead
        float deep = 1.0 - 0.12 * more * strong * strong;
        float times = 1.0 + more * 1.2 * (1.0 - 0.75 * strong) * (1.0 - 0.45 * skinned(c, strong));
        c = fitted(grey * deep, (c - grey) * times * deep);
    } else if (more < 0.0) c = fitted(grey, (c - grey) * (1.0 + more));

    // midtones: black and white stay put, and colour grows less than light, or dark skin turns orange
    grey = luma(c);
    float times = pow(max(grey, 0.001), rest.x);
    return fitted(grey * times, (c - grey) * min(times, pow(times, 0.25)));
}

// a place's colour with its haze and light done
vec3 lightened(vec3 c, vec2 lies) {
    if (uDehaze != 0.0) {
        vec2 veil = smoothly(uVeil, source(lies), 0.0).rg;
        float thick = clamp(luma(c) * veil.x + veil.y, 0.0, 1.0);
        float times = uDehaze > 0.0 ? 1.0 / (1.0 - uDehaze * 0.85 * thick) : 1.0 + uDehaze * (0.25 + 0.5 * thick);
        c = clamp(uAir + (c - uAir) * times, 0.0, 1.0);
    }

    float relief = uDepth != 0.0 ? smoothly(uRelief, source(lies), 0.0).r * uDepth : 0.0;
    return lit(c, relief, uWhite, vec4(uGain, uContrast, uLift, uPull), vec2(uBend, uMore));
}

// how much of the filter the layers leave, 0-1: the highest one that changes it decides. This and the next match layering() in masks.ts
float filtered(vec2 lies) {
    float much = 1.0;
    if (uLayers == 0) return much;
    share(lies);
    for (int i = 0; i < uLayers; i++)
        if (uLayerRest[i].w != 1.0) much = mix(much, uLayerRest[i].w, shareOf(i));
    return much;
}

// the layers' light and colour, from the lowest up. filtered() has read their shares
vec3 layered(vec3 c, vec2 lies) {
    float relief = 0.0;
    for (int i = 0; i < uLayers; i++)
        if (uLayerRest[i].z != 0.0) {
            relief = smoothly(uRelief, source(lies), 0.0).r;
            break;
        }
    for (int i = 0; i < uLayers; i++) {
        if (uLayerWhite[i].w == 0.0) continue;
        float on = shareOf(i);
        if (on == 0.0) continue;
        c = clamp(c, 0.0, 1.0);
        vec4 rest = uLayerRest[i];
        c = mix(c, lit(c, relief * rest.z, uLayerWhite[i].rgb, uLayerLight[i], rest.xy), on);
    }
    return c;
}

float levelled(vec3 c) {
    return clamp((luma(c) - uLevels.x) / (uLevels.y - uLevels.x), 0.0, 1.0);
}

// the photo round a place, softened over so many of its pixels
vec3 roundAt(vec2 lies, float far) {
    // smoothed, each size of the photo spreads about 0.76 of its own pixels
    float size = max(0.0, log2(far * 1.5 * float(textureSize(uPhoto, 0).x) / uSize.x));
    vec2 at = source(clamp(lies, vec2(0.0), uSize));
    float below = floor(size);
    return mix(smoothly(uPhoto, at, below), smoothly(uPhoto, at, below + 1.0), size - below);
}

float toneRound(vec2 lies) {
    lies = clamp(lies, vec2(0.0), uSize);
    return clamp(levelled(lightened(roundAt(lies, uApart), lies)) + uShift, 0.0, 1.0);
}

// how much a place is among leaves; matches leavesOf() in solarise.ts
float leafAt(vec2 lies) {
    vec3 c = roundAt(lies, uAmong);
    float most = max(c.r, max(c.g, c.b)) + 0.02;
    vec3 own = roundAt(lies, uApart);
    return smoothstep(0.0, 0.12, (c.g - c.b) / most)
        * smoothstep(-0.02, 0.06, (c.g - c.r) / most)
        * smoothstep(-0.14, -0.04, (own.g - own.r) / (max(own.r, own.g) + 0.02));
}

// how brightly a place's outline glows; matches rimsOf() in solarise.ts
float rimAt(vec2 lies) {
    float steep = length(vec2(
        toneRound(lies + vec2(uApart, 0.0)) - toneRound(lies - vec2(uApart, 0.0)),
        toneRound(lies + vec2(0.0, uApart)) - toneRound(lies - vec2(0.0, uApart))
    ));
    float off = (toneRound(lies) - uRim.y) / max(0.05, steep * 0.7);
    return min(1.0, exp(-off * off) * smoothstep(0.05, 0.2, steep) * uRim.x);
}

// the date over whatever is there
vec3 dated(vec3 c, vec2 at) {
    if (uStampAs == 0) return c;
    vec2 on = (at - uStampAt.xy) / uStampAt.zw;
    if (any(lessThan(on, vec2(0.0))) || any(greaterThan(on, vec2(1.0)))) return c;
    float lod = max(0.0, log2(uScale * float(textureSize(uStamp, 0).x) / uStampAt.z));
    vec2 lands = textureLod(uStamp, on, lod).rg;
    if (uStampAs == 1) {
        vec3 light = uStampInk * lands.r * uStampHalo.x + uStampInk * uStampInk / uStampInk.r * lands.g * uStampHalo.y;
        return 1.0 - (1.0 - c) * exp(-light);
    }
    if (uStampAs == 2) return c * (1.0 - lands.r * (1.0 - uStampInk));
    return c * (1.0 - lands.g) * (1.0 - lands.r) + uStampInk * lands.r;
}

// a place in the photo with its light and colours done, and its tone last.
vec4 tuned(vec3 c, vec2 lies, vec2 speck) {
    c = lightened(c, lies);
    float tone = levelled(c);
    float strength = uStrength * filtered(lies);
    // dust that moved would be a smear, so it waits
    float dust = uPass == 1 ? 0.0 : dustAt(tone, speck);
    float red = clamp((c.r - max(c.g, c.b)) * 3.0, 0.0, 1.0) * uKeepReds;
    if (uIsFilm > 0.5) {
        float side = float(textureSize(uFilm, 0).x);
        vec3 lit = clamp((c - uFilmLevels.x) / (uFilmLevels.y - uFilmLevels.x) + uShift + dust, 0.0, 1.0);
        c = mix(c + dust, textureLod(uFilm, (lit * (side - 1.0) + 0.5) / side, 0.0).rgb, strength);
    } else {
        // colours the style leaves alone get plain flecks
        vec3 ink = inkAt(tone + dust);
        if (WHOLE && uAmong > 0.0) {
            float leaf = leafAt(lies);
            float hushed = uRim.y * pow(clamp(tone + dust + uShift, 0.0, 1.0) * 0.5, 1.0 / 1.5);
            ink = mix(ink, inkAt(hushed - uShift), leaf);
            if (uRim.x > 0.0) ink += (1.0 - ink) * rimAt(lies) * (1.0 - leaf) * inkAt(uRim.y - uShift);
        }
        c = mix(c + dust, ink, (1.0 - max(uKeep, red)) * strength);
    }

    if (uSwatches > 0) c = recolour(clamp(c, 0.0, 1.0));
    if (uGraded == 1) c = grade(clamp(c, 0.0, 1.0));
    if (uLayers > 0) c = layered(c, lies);
    return vec4(clamp(c, 0.0, 1.0), tone);
}

void main() {
    vec2 at = uCorner + vec2(gl_FragCoord.x, uHigh + uUp * gl_FragCoord.y) * uScale;
    vec2 lies = uFrom + uTurn * at;
    vec2 speck = at * uTexels;
    if (WHOLE && uPass == 1) {
        lies = clamp(lies, vec2(0.0), uSize);
        colour = tuned(sharper(taken(lies, lodAt(lies), false).rgb, lies), lies, speck);
        return;
    }
    bool within = all(greaterThan(at, vec2(0.0))) && all(lessThan(at, uPicture));
    if (WHOLE && uPass > 2) {
        vec2 q = (at - uPicture * 0.5) / max(uPicture.x, uPicture.y) - uPrism.xy;
        colour = vec4(uPass == 4 ? lampOf(q) : gathered(q), 1.0);
        return;
    }
    if (!within && all(greaterThan(at, uMat.xy)) && all(lessThan(at, uMat.zw))) {
        colour = vec4(dated(uMatInk, at), 1.0);
        return;
    }
    if (any(lessThan(lies, vec2(-0.75))) || any(greaterThan(lies, uSize + 0.75))) {
        colour = vec4(uBack, 1.0);
        return;
    }

    // the crystals are what the picture is made of, so edges break along them
    vec2 from = at;
    vec2 shade = vec2(1.0, 0.0);
    bool deep = WHOLE && uSlices.x + uCloser.x + uCloser.y > 0.0;
    bool glazed = WHOLE && (deep || uRibs.w > 0.0);
    if (glazed) {
        from = glassy(at, 0.0, shade);
        lies = inside(uFrom + uTurn * from);
    }
    vec2 rough = vec2(0.0);
    if (uKind == 1)
        rough = vec2(stray(0.5, speck, 11u), stray(0.5, speck, 12u)) * uCrystal * 2.5 * uAmount;
    vec2 spot = uFrom + uTurn * (from + rough);
    if (glazed) spot = inside(spot);
    vec2 along = uTurn * uStreak * moves(lies);
    // each pixel starts its streak a little apart, or the steps would show
    float jitter = float(scramble(ivec2(floor(at / uScale)), 7u) & 1023u) / 1024.0;
    bool glows = WHOLE && uGlow + uMist > 0.0;
    vec3 raw = !WHOLE || uPass == 0 || glows ? moved(spot, along, jitter, false).rgb : vec3(0.0);
    vec3 own = glows ? bright(raw) : vec3(0.0);

    vec3 c;
    if (!WHOLE || uPass == 0) c = tuned(sharper(raw, spot), lies, speck).rgb;
    else {
        vec4 held = deep ? through(at, rough, along, jitter) : moved(spot, along, jitter, true);
        c = held.rgb;
        float dust = dustAt(held.a, speck);
        c += uIsFilm > 0.5
            ? vec3(dust)
            : mix(vec3(dust), inkAt(held.a + dust) - inkAt(held.a), (1.0 - uKeep) * uStrength * filtered(lies));
        c = clamp(c, 0.0, 1.0);
    }

    if (glazed) {
        vec3 lit = pow(clamp(c, 0.0, 1.0), vec3(2.2)) * shade.x;
        c = pow(lit + (1.0 - lit) * shade.y, vec3(1.0 / 2.2));
    }

    if (WHOLE && uSwirl.x > 0.0) {
        vec3 lit = pow(clamp(c, 0.0, 1.0), vec3(2.2));
        c = pow(1.0 - (1.0 - lit) * exp(-swirled(from)), vec3(1.0 / 2.2));
    }

    if (WHOLE && uOil.x > 0.0) {
        vec3 film = oiled(lies);
        vec3 lit = pow(clamp(c, 0.0, 1.0), vec3(2.2));
        // it tints what's behind it, and shines a little of its own
        vec3 tinted = lit * film / max(luma(film), 0.2);
        vec3 sheen = film * film * (0.05 + 0.25 * sqrt(luma(lit)));
        lit = mix(lit, tinted, uOil.x * 0.75);
        lit += (1.0 - clamp(lit, 0.0, 1.0)) * sheen * uOil.x;
        c = pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2));
    }

    if (uVignette != 0.0) {
        float away = length((at / uPicture - 0.5) * 2.0) / sqrt(2.0);
        float much = smoothstep(uVignetteFrom, uVignetteFrom + uVignetteSoft, away) * uVignette;
        vec3 lit = pow(clamp(c, 0.0, 1.0), vec3(2.2));
        // three stops at most, as a lens loses light
        lit = much < 0.0 ? lit * exp2(much * 3.0) : mix(lit, vec3(1.0), much * 0.85);
        c = pow(lit, vec3(1.0 / 2.2));
    }

    if (glows) {
        vec3 near = glowAt(lies, along, uGlowSizes.x);
        vec3 far = glowAt(lies, along, uGlowSizes.y);
        float gain = pow(uGain / uRange, 2.2);
        // only what spills past the light itself, so a bright sky isn't tinted all over
        vec3 spill = max(vec3(0.0), 0.6 * near + 0.4 * far - own);
        vec3 lit = pow(c, vec3(2.2));
        lit += (1.0 - lit) * uGlowTint * (1.0 - exp(-spill * uGlow * gain));
        // mist scatters the light itself too, and is paler than the glow
        lit *= 1.0 - 0.2 * uMist * own;
        vec3 veil = 1.0 - exp(-(0.4 * near + 0.6 * far) * uMist * 3.0 * gain);
        lit += (1.0 - lit) * veil * mix(vec3(1.0), uGlowTint, 0.3);
        c = pow(lit, vec3(1.0 / 2.2));
    }

    if (WHOLE && uFlares > 0) {
        vec3 lands = flared((at - uPicture * 0.5) / max(uPicture.x, uPicture.y));
        vec3 lit = pow(clamp(c, 0.0, 1.0), vec3(2.2));
        c = pow(1.0 - (1.0 - lit) * exp(-lands), vec3(1.0 / 2.2));
    }

    if (WHOLE && uLeaks == 1) {
        float lands = leaked((at - uPicture * 0.5) / max(uPicture.x, uPicture.y));
        vec3 lit = pow(clamp(c, 0.0, 1.0), vec3(2.2));
        c = pow(1.0 - (1.0 - lit) * exp(-lands * uLeakInk), vec3(1.0 / 2.2));
    }

    if (uReddened >= 0) c = mix(c, vec3(0.784, 0.0, 0.0), 0.5 * falls(uReddened, uFrom + uTurn * at));

    c = dated(clamp(c, 0.0, 1.0), at);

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
