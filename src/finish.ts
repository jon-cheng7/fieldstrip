// The finishes: the colours the camera and the page around it come in

import type { Vec } from './model.ts';

export type FinishName = 'khaki' | 'silver';

export interface Finish {
    /** whatever is active, its shadow, and text on top of it */
    accent: string;
    accentDark: string;
    onAccent: string;
    /** the top bar and the dock, text on them, and marks that stand out */
    bar: string;
    barText: string;
    mark: string;
    /** headings and shadows, then keys and the panel, then their lit edges */
    mid: string;
    pale: string;
    white: string;
    /** text and outlines */
    ink: string;
    /** behind the photo */
    stage: string;
    leather: string;
}

export const FINISHES: Record<FinishName, Finish> = {
    khaki: {
        accent: '#f26b43',
        accentDark: '#9c3a1c',
        onAccent: '#1a0c06',
        bar: '#232b26',
        barText: '#d6cfae',
        mark: '#f26b43',
        mid: '#a39d7f',
        pale: '#d6cfae',
        white: '#efe9cd',
        ink: '#141a17',
        stage: '#141a17',
        leather: '#56675a',
    },
    silver: {
        accent: '#e8452c',
        accentDark: '#8f2113',
        onAccent: '#160504',
        bar: '#cfcec8',
        barText: '#1b1c1e',
        mark: '#9c2410',
        mid: '#a9a9a4',
        pale: '#eceae4',
        white: '#ffffff',
        ink: '#1b1c1e',
        stage: '#2a2b2d',
        leather: '#4a4c50',
    },
};

const KEPT = 'fs-finish';

/** the finish picked last time, or khaki */
export function lastFinish(): FinishName {
    try {
        return localStorage.getItem(KEPT) === 'silver' ? 'silver' : 'khaki';
    } catch {
        return 'khaki';
    }
}

/** hands the colours to the stylesheet, and remembers the choice */
export function wearFinish(name: FinishName): void {
    const { style } = document.documentElement;
    for (const [part, colour] of Object.entries(FINISHES[name]))
        style.setProperty(
            `--fs-${part.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
            colour,
        );
    document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', FINISHES[name].bar);
    try {
        localStorage.setItem(KEPT, name);
    } catch {
        // private windows may refuse, and it only matters next time
    }
}

export const rgbOf = (hex: string): Vec => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
];
