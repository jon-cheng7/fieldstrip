// The photo's main colours, so the tray's Colours has some to change before any are picked

import { framed, type Frame } from './frame.ts';
import type { Swatch } from './look.ts';
import type { Photo } from './photo.ts';

type Colour = Swatch['at'];

/** the most it finds */
const MOST = 5;
/** hues are counted in this many parts of the wheel */
const PARTS = 12;
/** how far apart a colour's strongest and weakest channels are, at least, or it's nearly grey */
const VIVID = 45;
const FAINT = 14;
/** the least of all the colour that counts */
const LEAST = 0.01;

/** which part of the wheel a colour is in */
function partOf(r: number, g: number, b: number): number {
    const top = Math.max(r, g, b);
    const far = top - Math.min(r, g, b);
    const turn =
        top === r
            ? ((g - b) / far + 6) % 6
            : top === g
              ? (b - r) / far + 2
              : (r - g) / far + 4;
    return Math.round((turn / 6) * PARTS) % PARTS;
}

/** the biggest and most vivid first, from `seen`, the photo in its style; a photo with no colour gives its greys */
export function mainColours(
    photo: Photo,
    frame: Frame,
    seen: ImageData,
): Colour[] {
    const { from, turn, ...picture } = framed(photo, frame);
    const { data, width, height } = seen;
    const step = photo.width / width;
    const bins = (count: number) =>
        Array.from({ length: count }, () => ({ much: 0, sum: [0, 0, 0] }));
    const [strong, weak, greys] = [bins(PARTS), bins(PARTS), bins(3)];
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const dx = (x + 0.5) * step - from[0];
            const dy = (y + 0.5) * step - from[1];
            const across = turn[0] * dx + turn[1] * dy;
            const down = turn[2] * dx + turn[3] * dy;
            if (across < 0 || down < 0) continue;
            if (across > picture.width || down > picture.height) continue;
            const i = (y * width + x) * 4;
            const rgb = [data[i]!, data[i + 1]!, data[i + 2]!] as const;
            const top = Math.max(...rgb);
            const far = top - Math.min(...rgb);
            const add = (bin: { much: number; sum: number[] }, by: number) => {
                bin.much += by;
                rgb.forEach((v, c) => (bin.sum[c]! += v * by));
            };
            add(greys[Math.min(2, Math.floor(top / 86))]!, 1);
            if (far < FAINT) continue;
            add(weak[partOf(...rgb)]!, far);
            if (far >= VIVID) add(strong[partOf(...rgb)]!, far);
        }
    for (const found of [strong, weak, greys]) {
        const all = found.reduce((sum, { much }) => sum + much, 0);
        const colours = found
            .filter(({ much }) => much > all * LEAST)
            .sort((a, b) => b.much - a.much)
            .slice(0, MOST)
            .map(({ much, sum }): Colour => {
                const [r, g, b] = sum.map((v) => Math.round(v / much));
                return [r!, g!, b!];
            });
        if (colours.length) return colours;
    }
    return [];
}
