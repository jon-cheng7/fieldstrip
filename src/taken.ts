// Finds the day a photo was taken, from the details its camera wrote in the file

export interface Day {
    y: number;
    /** 1-12 */
    m: number;
    d: number;
}

/** a camera writes its details near the start, at least in a JPEG */
const HEAD = 1 << 20;

/** the kinds of detail we want: when it was shot, then when it was made digital */
const SHOT = 0x9003;
const SCANNED = 0x9004;
/** and where most cameras keep them */
const MORE = 0x8769;

export const daysIn = (y: number, m: number): number =>
    new Date(y, m, 0).getDate();

export const isSame = (a: Day | null, b: Day | null): boolean =>
    a?.y === b?.y && a?.m === b?.m && a?.d === b?.d;

/** from '1998:07:24 16:32:00'; null for a clock that was never set */
function dayFrom(text: string): Day | null {
    const [, y = 0, m = 0, d = 0] = (
        /^(\d{4})[:-](\d\d)[:-](\d\d)/.exec(text) ?? []
    ).map(Number);
    return y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m)
        ? { y, m, d }
        : null;
}

/** reads the list of details that starts at `from`, which is laid out as a TIFF is */
function readList(file: DataView, from: number): Day | null {
    const little = file.getUint16(from) === 0x4949;
    const two = (at: number): number => file.getUint16(from + at, little);
    const four = (at: number): number => file.getUint32(from + at, little);
    let scanned: Day | null = null;
    const lists = [four(4)];
    for (let n = 0; n < lists.length; n++) {
        const list = lists[n]!;
        if (from + list + 2 > file.byteLength) continue;
        const count = two(list);
        for (let i = 0; i < count; i++) {
            const at = list + 2 + i * 12;
            if (from + at + 12 > file.byteLength) break;
            const kind = two(at);
            if (kind === MORE && n === 0) lists.push(four(at + 8));
            if (kind !== SHOT && kind !== SCANNED) continue;
            const words = from + four(at + 8);
            if (words + 10 > file.byteLength) continue;
            const day = dayFrom(
                String.fromCharCode(
                    ...new Uint8Array(file.buffer, file.byteOffset + words, 10),
                ),
            );
            if (day && kind === SHOT) return day;
            scanned ??= day;
        }
    }
    return scanned;
}

/** every place a list could start: 'II' or 'MM', then 42 in that order */
export function dayOf(bytes: Uint8Array<ArrayBuffer>): Day | null {
    const file = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    for (let i = 0; i + 8 <= bytes.length; i++) {
        const a = bytes[i];
        if ((a !== 0x49 && a !== 0x4d) || bytes[i + 1] !== a) continue;
        const little = a === 0x49;
        const c = bytes[i + 2];
        const d = bytes[i + 3];
        // some RAWs have a number of their own at the very start
        const isList = little ? c === 42 && d === 0 : c === 0 && d === 42;
        if (!isList && i > 0) continue;
        const day = readList(file, i);
        if (day) return day;
    }
    return null;
}

/** null when the file doesn't say */
export async function takenOn(file: File): Promise<Day | null> {
    try {
        const head = new Uint8Array(await file.slice(0, HEAD).arrayBuffer());
        const day = dayOf(head);
        const isJpeg = head[0] === 0xff && head[1] === 0xd8;
        if (day || isJpeg || file.size <= HEAD) return day;
        return dayOf(new Uint8Array(await file.arrayBuffer()));
    } catch {
        return null;
    }
}
