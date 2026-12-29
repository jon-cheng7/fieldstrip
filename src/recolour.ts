// Changes one colour and leaves the rest, for the swatches in the Lens menu.
// Works in OKLab, where turning a colour round the wheel doesn't change how bright it looks

import type { Swatch } from './look.ts';

/** as many as develop.glsl has room for */
export const MOST = 8;

/** a swatch before it changes anything */
export const freshSwatch = (at: Swatch['at']): Swatch => ({
    at,
    hue: 0,
    saturation: 0,
    lightness: 0,
    range: 50,
});

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smooth = (from: number, to: number, v: number): number => {
    const t = clamp((v - from) / (to - from));
    return t * t * (3 - 2 * t);
};

/** from rgb, 0-1 */
export function labOf(red: number, green: number, blue: number) {
    const [r, g, b] = [red ** 2.2, green ** 2.2, blue ** 2.2];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ] as const;
}

/** back to rgb, 0-1, put in `rgb` */
export function unlab(L: number, A: number, B: number, rgb: number[]): void {
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    const real = [
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    // a colour the screen can't show fades until it can, keeping its hue
    const grey = clamp(L ** 3);
    let keep = 1;
    for (const v of real) {
        if (v > 1) keep = Math.min(keep, (1 - grey) / (v - grey));
        if (v < 0) keep = Math.min(keep, grey / (grey - v));
    }
    for (let c = 0; c < 3; c++)
        rgb[c] = clamp(grey + (real[c]! - grey) * keep) ** (1 / 2.2);
}

/** the swatches as the shader takes them: each colour with its range, then what to do to it */
export function pack(swatches: readonly Swatch[]): {
    picks: Float32Array;
    tweaks: Float32Array;
} {
    const used = swatches.slice(0, MOST);
    return {
        picks: Float32Array.from(
            used.flatMap(({ at: [r, g, b], range }) => [
                ...labOf(r / 255, g / 255, b / 255),
                range / 100,
            ]),
        ),
        tweaks: Float32Array.from(
            used.flatMap(({ hue, saturation, lightness }) => [
                (hue / 100) * Math.PI,
                1 + saturation / 100,
                lightness / 100,
            ]),
        ),
    };
}

/** changes an rgb colour, 0-1, in place; matches recolour() in develop.glsl */
export function recolouring(
    swatches: readonly Swatch[],
): ((rgb: number[]) => void) | null {
    if (!swatches.length) return null;
    const { picks, tweaks } = pack(swatches);
    return (rgb) => {
        const [bright, a, b] = labOf(rgb[0]!, rgb[1]!, rgb[2]!);
        const vivid = Math.hypot(a, b);
        let [L, A, B] = [bright, a, b];
        let any = false;
        for (let i = 0, j = 0; i < picks.length; i += 4, j += 3) {
            const [pL, pA, pB] = [picks[i]!, picks[i + 1]!, picks[i + 2]!];
            const range = picks[i + 3]!;
            const strong = Math.hypot(pA, pB);
            // greys have no hue to go by, so they go by nearness instead
            const coloured = smooth(0.02, 0.05, strong);
            const off = Math.abs(
                Math.atan2(pA * b - pB * a, pA * a + pB * b + 1e-9),
            );
            const reach = 0.14 + 1.12 * range;
            const byHue =
                (1 - smooth(reach * 0.5, reach, off)) *
                smooth(0.1, 0.4, vivid / Math.max(strong, 1e-4));
            const near = 0.015 + 0.07 * range;
            const byGrey =
                1 - smooth(near * 0.5, near, Math.hypot(a - pA, b - pB));
            const deep = (0.1 + 0.3 * range) * (0.4 + 0.6 * coloured);
            const much =
                (byGrey + (byHue - byGrey) * coloured) *
                (1 - smooth(deep, deep * 2, Math.abs(bright - pL)));
            if (much <= 0) continue;
            any = true;
            const [cos, sin] = [Math.cos(tweaks[j]!), Math.sin(tweaks[j]!)];
            const lift = tweaks[j + 2]! * 0.6;
            // darker colours have less room to be vivid
            const times = tweaks[j + 1]! * (1 + Math.min(0, lift));
            const to = [
                lift < 0 ? L * (1 + lift) : L + (1 - L) * lift,
                (A * cos - B * sin) * times,
                (A * sin + B * cos) * times,
            ] as const;
            L += (to[0] - L) * much;
            A += (to[1] - A) * much;
            B += (to[2] - B) * much;
        }
        if (any) unlab(L, A, B, rgb);
    };
}
