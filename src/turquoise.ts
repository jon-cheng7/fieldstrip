// Turquoise's colours, after LomoChrome Turquoise: warm colours turn blue, and blue ones gold.
// Matched by eye to photos taken on it

const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** a little more contrast, with black and white left where they are */
const firm = (v: number): number => v + 0.35 * v * (1 - v) * (2 * v - 1);

/** what one colour becomes; everything is 0-1 */
export function turquoise(r: number, g: number, b: number): number[] {
    const cool = Math.max(0, b - r);
    const warm = Math.max(0, r - b);
    const leafy = Math.max(0, g - Math.max(r, b));
    // reds go to turquoise with the yellows, not to a plain blue
    const ruddy = Math.max(0, Math.min(r - g, r - b));
    // greys lean to teal, but white stays white, and pale skies would go green
    const grey = r * 0.299 + g * 0.587 + b * 0.114;
    const teal = 4 * grey * (1 - grey) * Math.max(0, 1 - cool * 5);
    return [
        b - 0.35 * warm - 0.09 * teal + 0.05 * cool,
        g - 0.38 * cool - 0.35 * leafy + 0.4 * ruddy + 0.01 * teal,
        r - 0.85 * cool - 0.22 * warm + 0.02 * teal,
    ].map((v) => clamp(firm(clamp(v))));
}
