// Light and colour, before any style: exposure, white balance, contrast, saturation and midtones.
// Colours that run out of room pale towards white instead of changing hue. Matches lit() in develop.glsl

import { balanceOf, START, type Look } from './look.ts';

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const luma = (r: number, g: number, b: number): number =>
    r * 0.299 + g * 0.587 + b * 0.114;
const smooth = (from: number, to: number, v: number): number => {
    const t = clamp((v - from) / (to - from));
    return t * t * (3 - 2 * t);
};

/** where brightened tones start to ease off */
const KNEE = 0.6;

/** eases tones that go up to `top` back under white, so bright detail isn't lost; tones with room are left alone */
export function eased(tone: number, top: number): number {
    if (top <= 1 || tone <= KNEE) return Math.min(tone, 1);
    const along = Math.min(1, (tone - KNEE) / (top - KNEE));
    const bend = (top - KNEE) / (1 - KNEE);
    return KNEE + (1 - KNEE) * (1 - (1 - along) ** bend);
}

/** contrast about the middle, which bends near black and white and never cuts them off */
export function bowed(tone: number, contrast: number): number {
    if (contrast <= 1) return (tone - 0.5) * contrast + 0.5;
    const off = clamp(tone) * 2 - 1;
    const far = 1 - (1 - Math.abs(off)) ** contrast;
    return 0.5 + (Math.sign(off) * far) / 2;
}

/** puts back a colour as its grey and how far each channel is from it, paled until it fits */
function fit(rgb: number[], grey: number, r: number, g: number, b: number) {
    const base = clamp(grey);
    let keep = 1;
    for (const off of [r, g, b]) {
        if (off > 1 - base) keep = Math.min(keep, (1 - base) / off);
        if (off < -base) keep = Math.min(keep, base / -off);
    }
    rgb[0] = base + r * keep;
    rgb[1] = base + g * keep;
    rgb[2] = base + b * keep;
}

/** 0-1, how much a colour looks like skin: a soft orange, and not as strong as an autumn leaf */
function skinned(r: number, g: number, b: number, strong: number): number {
    if (r < g || g < b) return 0;
    const hue = (g - b) / Math.max(r - b, 1e-4);
    return (
        (1 - smooth(0.15, 0.38, Math.abs(hue - 0.42))) *
        smooth(0.05, 0.15, strong) *
        (1 - smooth(0.55, 0.75, strong))
    );
}

/** the settings that do it, whether the whole photo's or a layer's */
export type Lit = Pick<
    Look,
    | 'exposure'
    | 'contrast'
    | 'midtones'
    | 'highlights'
    | 'shadows'
    | 'warmth'
    | 'tint'
    | 'saturation'
>;

/** lights an rgb colour, 0-1, in place; `range` is how bright its 1 is, and `relief` is what clarity adds there */
export function lighting(
    look: Lit,
    range: number,
): (rgb: number[], relief: number) => void {
    const gain = range * 2 ** (look.exposure / 50 / 2.2);
    const white = balanceOf(look);
    const top = gain * Math.max(...white);
    const contrast = 1 + look.contrast / 100;
    // more contrast makes colours stronger too, but not by as much
    const richer = contrast > 1 ? Math.sqrt(contrast) : contrast;
    const lift = look.shadows / 200;
    const pull = look.highlights / 200;
    const more = look.saturation / 100;
    const bend = 2 ** (-look.midtones / 50) - 1;
    return (rgb, relief) => {
        let r = rgb[0]! * gain * white[0];
        let g = rgb[1]! * gain * white[1];
        let b = rgb[2]! * gain * white[2];

        // halfway between keeping a bright colour's strength and letting it pale
        if (top > 1) {
            const most = Math.max(r, g, b, 1e-4);
            const whole = Math.max(luma(r, g, b), 1e-4);
            const strong = eased(most, top) / most;
            const pale = eased(whole, gain);
            const times = pale / whole;
            fit(
                rgb,
                pale,
                (r - whole) * times,
                (g - whole) * times,
                (b - whole) * times,
            );
            r = (rgb[0]! + r * strong) / 2;
            g = (rgb[1]! + g * strong) / 2;
            b = (rgb[2]! + b * strong) / 2;
        }

        const was = clamp(luma(r, g, b));
        const nudge =
            lift * (1 - was) * (1 - was) * was * 4 +
            pull * was * was +
            relief * Math.min(1, 6 * was * (1 - was));
        const tone = bowed(was + nudge, contrast);
        fit(
            rgb,
            tone,
            (r - was) * richer,
            (g - was) * richer,
            (b - was) * richer,
        );
        [r, g, b] = rgb as [number, number, number];

        let grey = luma(r, g, b);
        let times = 1 + more;
        if (more > 0) {
            const most = Math.max(r, g, b);
            const strong = (most - Math.min(r, g, b)) / Math.max(most, 1e-4);
            // dull colours gain the most, and strong ones go deeper instead
            times =
                1 +
                more *
                    1.2 *
                    (1 - 0.75 * strong) *
                    (1 - 0.45 * skinned(r, g, b, strong));
            const deep = 1 - 0.12 * more * strong * strong;
            times *= deep;
            const from = grey;
            grey *= deep;
            fit(
                rgb,
                grey,
                (r - from) * times,
                (g - from) * times,
                (b - from) * times,
            );
        } else if (more < 0)
            fit(
                rgb,
                grey,
                (r - grey) * times,
                (g - grey) * times,
                (b - grey) * times,
            );
        [r, g, b] = rgb as [number, number, number];

        // midtones: black and white stay put, and colour grows less than light, or dark skin turns orange
        grey = luma(r, g, b);
        times = Math.max(0.001, grey) ** bend;
        const tint = Math.min(times, times ** 0.25);
        fit(
            rgb,
            grey * times,
            (r - grey) * tint,
            (g - grey) * tint,
            (b - grey) * tint,
        );
    };
}

/** a photo as it looks before any change, from one that goes past white */
export function shown(image: ImageData, range: number): ImageData {
    const light = lighting(START, range);
    const { data, width, height } = image;
    const now = new ImageData(width, height);
    const rgb = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
        for (let c = 0; c < 3; c++) rgb[c] = data[i + c]! / 255;
        light(rgb, 0);
        for (let c = 0; c < 3; c++) now.data[i + c] = rgb[c]! * 255;
        now.data[i + 3] = 255;
    }
    return now;
}

/** the Temp and Tint that turn a colour, 0-255, grey; undoes balanceOf() */
export function neutral([r, g, b]: readonly [number, number, number]): Pick<
    Look,
    'warmth' | 'tint'
> {
    const warm = (b - r) / Math.max(1, b + r);
    const level = r * (1 + warm);
    const pink = (g - level) / Math.max(1, level + g * (0.413 / 0.587));
    const held = (v: number): number =>
        Math.round(Math.max(-100, Math.min(100, v)));
    return { warmth: held(warm * 500), tint: held(pink * 700) };
}
