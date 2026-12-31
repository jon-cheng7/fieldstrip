// The tray's slider: a bar with a big thumb. Drag from anywhere along it, and tap twice to put it back

import { el } from './dom.ts';
import { onDouble, slack } from './touch.ts';

export interface Bit {
    node: HTMLElement;
    sync(): void;
}

export interface Range {
    name: string;
    low: number;
    top: number;
    start: number;
    /** 1 unless it says */
    step?: number;
    unit?: string;
    now(): number;
    /** `done` is false until it's let go */
    move(value: number, done: boolean): void;
}

/** left clear at the edge of the screen, where phones keep swipes for themselves */
const EDGE = 16;
/** the thumb's width, which the bar loses from its travel */
const THUMB = 24;

const clamp = (v: number, low: number, high: number): number =>
    Math.min(high, Math.max(low, v));

/**
 * How far a drag goes, in the slider's own units. `room` is how far the finger can
 * go that way; when that's short it goes faster, so both ends can be reached
 */
export function gone(
    moved: number,
    room: number,
    long: number,
    left: number,
    span: number,
): number {
    const rate = Math.max(span / long, left / Math.max(1, room));
    return Math.min(left, moved * rate);
}

/** `named` puts its name beside it, for where there are a few together */
export function buildSlide(range: Range, named = false): Bit {
    const { name, low, top, step = 1, unit = '', now, move } = range;
    const track = el(
        'div',
        'fs-track',
        el('i', 'fs-groove'),
        el('i', 'fs-fill'),
        el('i', 'fs-thumb'),
    );
    track.tabIndex = 0;
    track.setAttribute('role', 'slider');
    track.setAttribute('aria-label', name);
    track.setAttribute('aria-valuemin', String(low));
    track.setAttribute('aria-valuemax', String(top));
    track.classList.toggle('fs-centred', low < 0);
    const value = el('b', 'fs-reads');
    const node = el('div', 'fs-slide', track, value);
    if (named) {
        node.classList.add('fs-named');
        node.prepend(el('span', '', name));
    }

    const rounded = (v: number): number =>
        Number((Math.round(clamp(v, low, top) / step) * step).toFixed(2));
    let from: { x: number; value: number } | null = null;
    let dragged = false;
    let last = 0;
    track.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        from = { x: e.clientX, value: now() };
        dragged = false;
        last = from.value;
        track.setPointerCapture(e.pointerId);
    });
    track.addEventListener('pointermove', (e) => {
        if (!from) return;
        const moved = e.clientX - from.x;
        if (!dragged) {
            if (Math.abs(moved) <= slack(e)) return;
            dragged = true;
            // it follows from here, so it doesn't jump as it starts
            from.x = e.clientX;
            return;
        }
        const up = moved > 0;
        const by = gone(
            Math.abs(moved),
            (up ? innerWidth - from.x : from.x) - EDGE,
            Math.max(80, track.clientWidth - THUMB),
            up ? top - from.value : from.value - low,
            top - low,
        );
        const next = rounded(from.value + (up ? by : -by));
        if (next === last) return;
        last = next;
        move(next, false);
    });
    for (const end of ['pointerup', 'pointercancel'] as const)
        track.addEventListener(end, () => {
            if (!from) return;
            from = null;
            if (dragged) move(last, true);
        });
    onDouble(track, () => move(range.start, true));
    track.addEventListener('keydown', (e) => {
        const way = {
            ArrowUp: 1,
            ArrowRight: 1,
            ArrowDown: -1,
            ArrowLeft: -1,
        }[e.key];
        if (!way) return;
        e.preventDefault();
        move(rounded(now() + way * step), true);
    });

    return {
        node,
        sync: () => {
            const at = (v: number): number => (v - low) / (top - low);
            const v = now();
            const zero = at(clamp(0, low, top));
            track.style.setProperty('--fs-at', String(at(v)));
            track.style.setProperty('--fs-from', String(Math.min(zero, at(v))));
            track.style.setProperty('--fs-to', String(Math.max(zero, at(v))));
            const text = v.toFixed(step < 1 ? 1 : 0).replace('-', '−');
            const sign = low < 0 && v > 0 ? '+' : '';
            value.textContent = `${sign}${text}${unit}`;
            value.classList.toggle('fs-lit', v !== range.start);
            track.setAttribute('aria-valuenow', String(v));
        },
    };
}
