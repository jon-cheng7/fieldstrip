// The finishes: which camera it is, and the colours it and the page around it come in

import type { BuildName, Tint, Vec } from './model.ts';

export type FinishName =
    'khaki' | 'silver' | 'black' | 'walnut' | 'instant' | 'toy';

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
    build: BuildName;
    /** parts of the camera that don't match the page */
    camera?: Partial<Record<Exclude<Tint, number | 'gap'>, string>>;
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
        build: 'reflex',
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
        build: 'reflex',
    },
    black: {
        accent: '#e2382f',
        accentDark: '#8c1a15',
        onAccent: '#160303',
        bar: '#bab8b2',
        barText: '#131314',
        mark: '#8c1a15',
        mid: '#a8a6a0',
        pale: '#d9d7d1',
        white: '#f4f3ef',
        ink: '#131314',
        stage: '#36373a',
        leather: '#2b2b2e',
        build: 'rangefinder',
        camera: { metal: '#56575c', trim: '#c4c2bb' },
    },
    walnut: {
        accent: '#e0a030',
        accentDark: '#85560f',
        onAccent: '#1f120b',
        bar: '#4b2b1b',
        barText: '#f0dcb4',
        mark: '#e0a030',
        mid: '#b3966a',
        pale: '#e8d6b3',
        white: '#f8edd4',
        ink: '#1f120b',
        stage: '#211a16',
        leather: '#8a4f2c',
        build: 'bellows',
        camera: { metal: '#d3a550', trim: '#9c7434', film: '#8f2d25' },
    },
    instant: {
        accent: '#4597dc',
        accentDark: '#1f5688',
        onAccent: '#04121f',
        bar: '#f1ece0',
        barText: '#20201f',
        mark: '#1f5688',
        mid: '#b5aea0',
        pale: '#e9e3d5',
        white: '#ffffff',
        ink: '#20201f',
        stage: '#2c2c2b',
        leather: '#efe9db',
        build: 'instant',
        camera: { metal: '#ffffff', trim: '#4c4b49', hole: '#2f2e2d' },
    },
    toy: {
        accent: '#ff6b9a',
        accentDark: '#a82455',
        onAccent: '#2a0614',
        bar: '#f4c63a',
        barText: '#2a1530',
        mark: '#a82455',
        mid: '#c79aa9',
        pale: '#f6dfe5',
        white: '#fff6f8',
        ink: '#2a1530',
        stage: '#29262c',
        leather: '#2fb5aa',
        build: 'toy',
        camera: { metal: '#f4c63a', trim: '#7d55b8', hole: '#1d4b4d' },
    },
};

const KEPT = 'fs-finish';

/** the finish picked last time, or khaki */
export function lastFinish(): FinishName {
    try {
        const kept = localStorage.getItem(KEPT) ?? '';
        return kept in FINISHES ? (kept as FinishName) : 'khaki';
    } catch {
        return 'khaki';
    }
}

/** hands the colours to the stylesheet, and remembers the choice */
export function wearFinish(name: FinishName): void {
    const { style } = document.documentElement;
    const { build: _, camera: _c, ...colours } = FINISHES[name];
    for (const [part, colour] of Object.entries(colours))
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
