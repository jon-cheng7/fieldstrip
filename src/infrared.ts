// Flamingo's colours, after infrared film: it saw infrared as red, red as green and green as blue.
// A photo has no infrared in it, so that's guessed: leaves shine with it, and skies have next to none

const step = (from: number, to: number, v: number): number => {
    const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
    return t * t * (3 - 2 * t);
};

/** what one colour becomes; everything is 0-1 */
export function infrared(r: number, g: number, b: number): number[] {
    // too dark to tell, and it counts for less
    const most = Math.max(r, g, b) + 0.06;
    const leafy =
        step(0.02, 0.32, (g - b) / most) * step(-0.2, 0.1, (g - r) / most);
    const [red, green, blue] = [r ** 2.2, g ** 2.2, b ** 2.2];
    const plain = Math.max(0, red - 0.5 * Math.max(0, blue - red));
    const shine = 1 - Math.exp(-7 * green);
    const seen = [
        plain + (Math.max(plain, shine) - plain) * leafy,
        // all red would turn faces yellow
        (red * 0.8 + green * 0.2) * (1 - 0.35 * leafy),
        green * (1 - 0.1 * leafy),
    ];
    return seen.map((v) => Math.min(1, v) ** (1 / 2.2));
}
