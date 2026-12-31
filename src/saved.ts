// Your own looks, kept in the browser. A look leaves out the layers and the subject, as those belong to one photo

import { mended, START, type Look } from './look.ts';

type Worn = Omit<Look, 'layers' | 'subject' | 'subjectOnly'>;

export interface Saved {
    name: string;
    look: Worn;
}

const KEPT = 'fs-looks';

export function wornOf(look: Look): Worn {
    const { layers: _, subject: _s, subjectOnly: _o, ...worn } = look;
    return worn;
}

/** the same but for what's left out */
export function alike(a: Worn, b: Worn): boolean {
    const keys = Object.keys(wornOf(START)) as (keyof Worn)[];
    return keys.every(
        (key) => JSON.stringify(a[key]) === JSON.stringify(b[key]),
    );
}

export function readSaved(): Saved[] {
    try {
        const kept: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '[]');
        if (!Array.isArray(kept)) return [];
        return (kept as Saved[]).map(({ name, look }) => ({
            name: String(name),
            look: wornOf(mended(look)),
        }));
    } catch {
        return [];
    }
}

/** false when the browser won't keep them */
export function keepSaved(saved: readonly Saved[]): boolean {
    try {
        localStorage.setItem(KEPT, JSON.stringify(saved));
        return true;
    } catch {
        return false;
    }
}

/** hears when another tab saves or deletes one */
export const onSaved = (hear: () => void): void =>
    window.addEventListener('storage', (e) => {
        if (e.key === KEPT) hear();
    });

/** the first of Look 1, Look 2 and so on that's free */
export function freshName(saved: readonly Saved[]): string {
    let n = 1;
    while (saved.some(({ name }) => name === `Look ${n}`)) n++;
    return `Look ${n}`;
}
