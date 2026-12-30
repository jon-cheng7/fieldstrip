// A knob, which phones have instead of a slider: drag it up or down, or sideways, from anywhere on it

import { el } from './dom.ts';
import { onDouble } from './touch.ts';

export interface Knob {
    node: HTMLElement;
    /** `text` is what it reads while it turns */
    show(now: number, text: string): void;
}

interface Turning {
    now(): number;
    turn(value: number, done: boolean): void;
    /** a press that doesn't turn it */
    tap?(): void;
    /** a double tap; without one, taps don't wait to see if there's another */
    twice?(): void;
}

/** a phone, or a window as narrow as one, where the menu is at the bottom */
export const narrow = matchMedia('(max-width: 760px)');

const SVG = 'http://www.w3.org/2000/svg';
/** css pixels from one end to the other, where there's room for it */
const TRAVEL = 220;
/** further than this is a drag, in css pixels */
const STILL = 6;
/** left clear at the edge of the screen, where phones keep swipes for themselves */
const EDGE = 16;
/** how far it turns either way, in degrees */
const SWEEP = 135;

function drawn(tag: string, className: string, d = ''): SVGElement {
    const node = document.createElementNS(SVG, tag);
    node.setAttribute('class', className);
    if (d) node.setAttribute('d', d);
    return node;
}

/** a point round the knob, clockwise from the top */
function spot(degrees: number, out: number): string {
    const turn = (degrees * Math.PI) / 180;
    const x = 20 + Math.sin(turn) * out;
    const y = 20 - Math.cos(turn) * out;
    return `${x.toFixed(2)} ${y.toFixed(2)}`;
}

function arc(from: number, to: number): string {
    const [a, b] = from < to ? [from, to] : [to, from];
    if (b - a < 0.5) return '';
    return `M${spot(a, 17)}A17 17 0 ${b - a > 180 ? 1 : 0} 1 ${spot(b, 17)}`;
}

/**
 * How far a drag turns it, in its own units. `room` is how far the finger can
 * go that way; when that's short it turns faster, so both ends can be reached
 */
export function turned(
    moved: number,
    room: number,
    left: number,
    span: number,
): number {
    const rate = Math.max(span / TRAVEL, left / Math.max(1, room));
    return Math.min(left, moved * rate);
}

/** `top` is always 100 */
export function buildKnob(
    name: string,
    low: number,
    { now, turn, tap, twice }: Turning,
): Knob {
    const face = document.createElementNS(SVG, 'svg');
    face.setAttribute('viewBox', '0 0 40 40');
    const lit = drawn('path', 'fs-knob-lit');
    const cap = drawn('g', '');
    const ridges = Array.from(
        { length: 12 },
        (_, i) => `M${spot(i * 30, 10)}L${spot(i * 30, 13.5)}`,
    );
    const disc = drawn('circle', 'fs-knob-cap');
    for (const [key, value] of [
        ['cx', '20'],
        ['cy', '20'],
        ['r', '11'],
    ] as const)
        disc.setAttribute(key, value);
    cap.append(
        drawn('path', 'fs-knob-edge', ridges.join('')),
        disc,
        drawn('path', 'fs-knob-mark', `M${spot(0, 4)}L${spot(0, 11)}`),
    );
    face.append(drawn('path', 'fs-knob-track', arc(-SWEEP, SWEEP)), lit, cap);
    const node = el('span', 'fs-knob');
    node.append(face);

    let reads = '';
    /** the panel shows it over the photo, clear of the finger */
    const read = (on: boolean): void => {
        node.dispatchEvent(
            new CustomEvent('fs-read', {
                bubbles: true,
                detail: on ? `${name} ${reads}` : '',
            }),
        );
    };

    let from: { x: number; y: number; value: number } | null = null;
    /** settled as the drag starts, so a thumb's curve doesn't count against it */
    let along: 'x' | 'y' | null = null;
    let last = 0;
    node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        if (node.closest(':disabled')) return;
        from = { x: e.clientX, y: e.clientY, value: now() };
        along = null;
        last = from.value;
        node.setPointerCapture(e.pointerId);
    });
    node.addEventListener('pointermove', (e) => {
        if (!from) return;
        const across = e.clientX - from.x;
        const up = from.y - e.clientY;
        if (!along) {
            if (Math.hypot(across, up) < STILL) return;
            along = Math.abs(across) > Math.abs(up) ? 'x' : 'y';
        }
        const moved = along === 'x' ? across : up;
        const more = moved > 0;
        const room =
            along === 'x'
                ? more
                    ? innerWidth - from.x
                    : from.x
                : more
                  ? from.y
                  : innerHeight - from.y;
        const by = turned(
            Math.abs(moved),
            room - EDGE,
            more ? 100 - from.value : from.value - low,
            100 - low,
        );
        const value = Math.round(from.value + (more ? by : -by));
        if (value !== last) {
            last = value;
            turn(value, false);
        }
        read(true);
    });
    for (const name of ['pointerup', 'pointercancel'] as const)
        node.addEventListener(name, () => {
            if (!from) return;
            from = null;
            read(false);
            if (along) turn(last, true);
            else if (name === 'pointerup') tap?.();
        });
    // it sits in a slider's label, which would pass the press on
    node.addEventListener('click', (e) => e.preventDefault());
    if (twice) onDouble(node, twice);

    return {
        node,
        show: (value, text) => {
            reads = text;
            const at = ((value - low) / (100 - low)) * 2 * SWEEP - SWEEP;
            cap.setAttribute('transform', `rotate(${at.toFixed(1)} 20 20)`);
            lit.setAttribute('d', arc(low < 0 ? 0 : -SWEEP, at));
        },
    };
}
