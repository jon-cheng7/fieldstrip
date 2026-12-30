// Tells when two photos look alike: shots from one burst, or a smaller copy of the same one

/** a photo boiled down to where it gets brighter, across and down */
export interface Print {
    /** width over height */
    ratio: number;
    /** a 1 wherever the next square along is brighter */
    marks: string;
}

const SQUARES = 8;
/** the most marks, of 128, that can differ. Shots of other things start at about twice this */
const MOST = 24;
/** how far apart their shapes can be */
const STRETCH = 0.02;

/** the average brightness of each square in a grid */
function gridOf(image: ImageData, across: number, down: number): number[] {
    const { width, height, data } = image;
    const sums = new Array<number>(across * down).fill(0);
    const counts = new Array<number>(across * down).fill(0);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const i =
                Math.floor((y * down) / height) * across +
                Math.floor((x * across) / width);
            const p = (y * width + x) * 4;
            sums[i]! +=
                0.3 * data[p]! + 0.59 * data[p + 1]! + 0.11 * data[p + 2]!;
            counts[i]!++;
        }
    return sums.map((sum, i) => sum / Math.max(1, counts[i]!));
}

export function printOf(image: ImageData, ratio: number): Print {
    const across = gridOf(image, SQUARES + 1, SQUARES);
    const down = gridOf(image, SQUARES, SQUARES + 1);
    let marks = '';
    for (let y = 0; y < SQUARES; y++)
        for (let x = 0; x < SQUARES; x++) {
            const a = y * (SQUARES + 1) + x;
            const d = y * SQUARES + x;
            marks += across[a]! < across[a + 1]! ? '1' : '0';
            marks += down[d]! < down[d + SQUARES]! ? '1' : '0';
        }
    return { ratio, marks };
}

/** how many marks differ, or null when they aren't alike */
export function apart(a: Print, b: Print): number | null {
    if (Math.abs(Math.log(a.ratio / b.ratio)) > STRETCH) return null;
    const count = [...a.marks].filter((mark, i) => mark !== b.marks[i]).length;
    return count <= MOST ? count : null;
}
