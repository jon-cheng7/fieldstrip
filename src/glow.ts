// The glow pad: a lamp in the dark. Drag round it for the glow's colour, and in or out for its size.
// When lights glow in their own colours it goes grey, and only sets the size

import { el, pen } from './dom.ts';
import { glowInk, spreadOf, wheel } from './halation.ts';
import { START, type Look } from './look.ts';
import type { Change } from './panel.ts';

/** css pixels to each of the pad's own */
const CHUNK = 2;
const LAMP = 6;
/** how near the knob comes to the lamp, and how far it stays from the edge */
const NEAREST = 15;
const EDGE = 5;
/** the glow a drag starts with when there was none */
const LIT = 60;
/** degrees off its spoke before a drag in or out counts as a new colour */
const SLACK = 12;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const clamp = (v: number, low: number, high: number): number =>
    Math.min(high, Math.max(low, v));
const round = (hue: number): number => (Math.round(hue) + 360) % 360;

export interface GlowPad {
    node: HTMLElement;
    sync(look: Look): void;
    /** a change made elsewhere, while it's still being dragged */
    show(part: Partial<Look>): void;
}

export function buildGlow(change: Change): GlowPad {
    const canvas = el('canvas', 'fs-pad');
    const ctx = pen(canvas);
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-label', 'Glow colour and size');
    canvas.setAttribute('aria-valuemin', '0');
    canvas.setAttribute('aria-valuemax', '359');
    canvas.title = 'Double-click to reset';
    let look = START;
    /** the hue a drag began on, until it strays from it */
    let spoke: number | null = null;
    let dragging = false;

    /** how far out the knob can go */
    const reach = (): number => canvas.height / 2 - EDGE;

    function draw(): void {
        const width = Math.floor(canvas.clientWidth / CHUNK);
        const height = Math.floor(canvas.clientHeight / CHUNK);
        if (!width || !height) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        const image = ctx.createImageData(width, height);
        const to = image.data;
        const ink = glowInk(look);
        const near = 2.5 * spreadOf(look);
        const far = 9 * spreadOf(look);
        const glow = (look.halation / 100) * 8;
        const mist = (look.mist / 100) * 3;
        // a lamp's light thins as it spreads, but stays strong enough to judge
        const part = (d: number, wide: number): number =>
            Math.max(0.12, 1 - Math.exp(-(LAMP ** 2) / (2 * wide ** 2))) *
            Math.exp(-(d ** 2) / (2 * wide ** 2 + LAMP ** 2));
        for (let y = 0, i = 0; y < height; y++)
            for (let x = 0; x < width; x++, i += 4) {
                const d = Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2);
                const lamp = d < LAMP;
                const [a, b] = [part(d, near), part(d, far)];
                const lit = lamp
                    ? 0
                    : 1 - Math.exp(-(a * 0.6 + b * 0.4) * glow);
                const veil = 1 - Math.exp(-(a * 0.4 + b * 0.6) * mist);
                const grit = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
                for (let c = 0; c < 3; c++) {
                    let v = lamp ? 1 - 0.2 * (look.mist / 100) : 0.0031;
                    v += (1 - v) * lit * ink[c]!;
                    v += (1 - v) * veil * (0.7 + 0.3 * ink[c]!);
                    // a few flat steps, dithered, like the camera
                    const step = Math.floor(v ** (1 / 2.2) * 14 + grit) / 14;
                    to[i + c] = Math.min(1, step) * 255;
                }
                to[i + 3] = 255;
            }
        ctx.putImageData(image, 0, 0);

        const out = NEAREST + (look.spread / 100) * (reach() - NEAREST);
        const at = (hue: number): [number, number] => {
            const turn = (hue * Math.PI) / 180;
            return [
                Math.round(width / 2 + Math.sin(turn) * out),
                Math.round(height / 2 - Math.cos(turn) * out),
            ];
        };
        const fill = (hue: number): void => {
            if (look.own) ctx.fillStyle = '#9a9a9a';
            else
                ctx.fillStyle = `rgb(${wheel(hue)
                    .map((v) => Math.round(v * 255))
                    .join(' ')})`;
        };
        for (let hue = 0; hue < 360; hue += 15) {
            const [x, y] = at(hue);
            fill(hue);
            ctx.fillRect(x - 1, y - 1, 2, 2);
        }
        const [x, y] = at(look.hue);
        ctx.fillStyle = '#000';
        ctx.fillRect(x - 5, y - 5, 10, 10);
        ctx.fillStyle = '#fff';
        ctx.fillRect(x - 4, y - 4, 8, 8);
        fill(look.hue);
        ctx.fillRect(x - 3, y - 3, 6, 6);
    }

    function show(part: Partial<Look>): void {
        look = { ...look, ...part };
        canvas.setAttribute('aria-valuenow', String(look.hue));
        canvas.setAttribute(
            'aria-valuetext',
            look.own
                ? `Size ${look.spread}`
                : `Colour ${look.hue}°, size ${look.spread}`,
        );
        draw();
    }

    function set(part: Partial<Look>, done: boolean): void {
        // there's nothing to see until it's on
        if (!look.halation) part = { halation: LIT, ...part };
        show(part);
        change(part, done);
    }

    function follow(e: PointerEvent): void {
        const box = canvas.getBoundingClientRect();
        const across = (e.clientX - box.left - box.width / 2) / CHUNK;
        const down = (e.clientY - box.top - box.height / 2) / CHUNK;
        const away = Math.hypot(across, down);
        const spread = Math.round(
            clamp((away - NEAREST) / (reach() - NEAREST), 0, 1) * 100,
        );
        // over the lamp itself there's no telling which way is meant
        if (look.own || away < LAMP) return set({ spread }, false);
        const hue = round((Math.atan2(across, -down) * 180) / Math.PI);
        if (spoke !== null) {
            const off = Math.abs(((hue - spoke + 540) % 360) - 180);
            if (off <= SLACK) return set({ spread }, false);
            spoke = null;
        }
        set({ hue, spread }, false);
    }

    canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        dragging = true;
        spoke = look.hue;
        canvas.setPointerCapture(e.pointerId);
        follow(e);
    });
    canvas.addEventListener('pointermove', (e) => {
        if (dragging) follow(e);
    });
    for (const name of ['pointerup', 'pointercancel'] as const)
        canvas.addEventListener(name, () => {
            if (!dragging) return;
            dragging = false;
            change({}, true);
        });
    canvas.addEventListener('dblclick', () => {
        const { hue, spread } = START;
        set(look.own ? { spread } : { hue, spread }, true);
    });

    const KEYS: Record<string, () => Partial<Look>> = {
        ArrowLeft: () => ({ hue: round(look.hue - 5) }),
        ArrowRight: () => ({ hue: round(look.hue + 5) }),
        ArrowUp: () => ({ spread: Math.min(100, look.spread + 5) }),
        ArrowDown: () => ({ spread: Math.max(0, look.spread - 5) }),
    };
    canvas.addEventListener('keydown', (e) => {
        const step = KEYS[e.key];
        if (!step) return;
        e.preventDefault();
        if (look.own && 'hue' in step()) return;
        set(step(), false);
    });
    canvas.addEventListener('keyup', (e) => {
        if (KEYS[e.key]) change({}, true);
    });

    // its menu may be shut when it's first drawn
    new ResizeObserver(draw).observe(canvas);

    return { node: canvas, sync: show, show };
}
