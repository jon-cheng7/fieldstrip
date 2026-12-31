// The light leak pad: a small dark frame. Drag the knob in from any side to let light in there

import { button, el, pen } from './dom.ts';
import { leakAt, leakOf } from './leak.ts';
import { START, type Look } from './look.ts';
import type { Change } from './panel.ts';
import { buildSlider } from './slider.ts';
import { onDouble } from './touch.ts';

/** css pixels to each of the pad's own */
const CHUNK = 2;
const EDGE = 6;
/** how near the middle the knob goes, as a share of the way out */
const DEEPEST = 0.15;
export const SHAPES = 50;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function buildLeaker(change: Change): {
    node: HTMLElement;
    sync(look: Look): void;
} {
    const canvas = el('canvas', 'fs-pad');
    const ctx = pen(canvas);
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-label', 'Light leak');
    canvas.setAttribute('aria-valuemin', '0');
    canvas.setAttribute('aria-valuemax', '100');
    canvas.title = 'Double-click to reset';
    let look = START;
    let dragging = false;

    const set = (part: Partial<Look>, done: boolean): void => {
        look = { ...look, ...part };
        show();
        change(part, done);
    };
    const light = buildSlider('Brightness', 0, START.leakLight, (value, done) =>
        set({ leakLight: value }, done),
    );
    const hue = buildSlider('Hue', -100, 0, (value, done) =>
        set({ leakHue: value }, done),
    );
    const another = button(
        'New shape',
        () => set({ leakShape: (look.leakShape + 1) % SHAPES }, true),
        'fs-btn fs-wide',
    );
    const rest = el('fieldset', 'fs-set', light.node, hue.node, another);

    /** from the middle to where the knob stops, that way */
    function outer(x: number, y: number): number {
        const across = canvas.width / 2 - EDGE;
        const up = canvas.height / 2 - EDGE;
        return Math.min(
            across / Math.max(Math.abs(x), 1e-6),
            up / Math.max(Math.abs(y), 1e-6),
        );
    }

    function draw(): void {
        const width = Math.floor(canvas.clientWidth / CHUNK);
        const height = Math.floor(canvas.clientHeight / CHUNK);
        if (!width || !height) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        const image = ctx.createImageData(width, height);
        const leak = leakOf(look, { width, height });
        const long = Math.max(width, height);
        for (let y = 0, i = 0; y < height; y++)
            for (let x = 0; x < width; x++, i += 4) {
                const lands = leak
                    ? leakAt(
                          leak,
                          (x + 0.5 - width / 2) / long,
                          (y + 0.5 - height / 2) / long,
                      )
                    : 0;
                const grit = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
                for (let c = 0; c < 3; c++) {
                    const v =
                        1 - 0.992 * Math.exp(-lands * (leak?.ink[c] ?? 0));
                    const step = Math.floor(v ** (1 / 2.2) * 14 + grit) / 14;
                    image.data[i + c] = Math.min(1, step) * 255;
                }
                image.data[i + 3] = 255;
            }
        ctx.putImageData(image, 0, 0);

        const turn = (look.leakWay * Math.PI) / 180;
        const [dx, dy] = [Math.cos(turn), -Math.sin(turn)];
        const out = outer(dx, dy) * (1 - (1 - DEEPEST) * (look.leak / 100));
        const x = Math.round(width / 2 + dx * out);
        const y = Math.round(height / 2 + dy * out);
        const square = (half: number, colour: string): void => {
            ctx.fillStyle = colour;
            ctx.fillRect(x - half, y - half, half * 2, half * 2);
        };
        square(6, '#14191c');
        square(5, '#fff');
        square(3, getComputedStyle(canvas).getPropertyValue('--fs-accent'));
    }

    function show(): void {
        light.show(look.leakLight);
        hue.show(look.leakHue);
        rest.disabled = !look.leak;
        canvas.setAttribute('aria-valuenow', String(look.leak));
        draw();
    }

    function follow(e: PointerEvent): void {
        const box = canvas.getBoundingClientRect();
        const x = (e.clientX - box.left - box.width / 2) / CHUNK;
        const y = (e.clientY - box.top - box.height / 2) / CHUNK;
        const away = Math.hypot(x, y) || 1e-6;
        const out = away / outer(x / away, y / away);
        const leak = Math.round(
            Math.min(1, Math.max(0, (1 - out) / (1 - DEEPEST))) * 100,
        );
        // too near the middle to tell which side is meant
        if (out < DEEPEST) return set({ leak }, false);
        const leakWay =
            Math.round((Math.atan2(-y, x) * 180) / Math.PI + 360) % 360;
        set({ leakWay, leak }, false);
    }

    canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        dragging = true;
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
    onDouble(canvas, () =>
        set({ leak: START.leak, leakWay: START.leakWay }, true),
    );

    const KEYS: Record<string, () => Partial<Look>> = {
        ArrowLeft: () => ({ leakWay: (look.leakWay + 5) % 360 }),
        ArrowRight: () => ({ leakWay: (look.leakWay + 355) % 360 }),
        ArrowUp: () => ({ leak: Math.min(100, look.leak + 5) }),
        ArrowDown: () => ({ leak: Math.max(0, look.leak - 5) }),
    };
    canvas.addEventListener('keydown', (e) => {
        const step = KEYS[e.key];
        if (!step) return;
        e.preventDefault();
        set(step(), false);
    });
    canvas.addEventListener('keyup', (e) => {
        if (KEYS[e.key]) change({}, true);
    });

    // its menu may be shut when it's first drawn
    new ResizeObserver(draw).observe(canvas);

    return {
        node: el('div', '', canvas, rest),
        sync: (next) => {
            look = next;
            show();
        },
    };
}
