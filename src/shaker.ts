// The long exposure pad: lights in the dark, streaked by where you drag the knob

import { el, pen } from './dom.ts';
import { START, type Look } from './look.ts';
import type { Change } from './panel.ts';
import { onDouble } from './touch.ts';

/** css pixels to each of the pad's own */
const CHUNK = 2;
const EDGE = 6;
/** this near the middle nothing moves */
const REST = 4;
/** degrees from straight across or straight up that count as it */
const SNAP = 4;

/** the lights: across and down as shares of the pad, then a colour */
const LIGHTS: [number, number, string][] = [
    [0.08, 0.24, '#ffd9a0'],
    [0.17, 0.7, '#ffffff'],
    [0.27, 0.42, '#ff8a4a'],
    [0.36, 0.86, '#9fd0e6'],
    [0.41, 0.16, '#ffffff'],
    [0.55, 0.64, '#ffd9a0'],
    [0.63, 0.3, '#9fd0e6'],
    [0.71, 0.82, '#ff8a4a'],
    [0.8, 0.5, '#ffffff'],
    [0.86, 0.14, '#ff8a4a'],
    [0.93, 0.74, '#ffd9a0'],
];

export function buildShaker(change: Change): {
    node: HTMLElement;
    sync(look: Look): void;
} {
    const canvas = el('canvas', 'fs-pad');
    const ctx = pen(canvas);
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-label', 'Streak');
    canvas.setAttribute('aria-valuemin', '0');
    canvas.setAttribute('aria-valuemax', '100');
    canvas.title = 'Double-click to reset';
    let look = START;
    let dragging = false;

    const reach = (): number => canvas.height / 2 - EDGE;

    const set = (part: Partial<Look>, done: boolean): void => {
        look = { ...look, ...part };
        show();
        change(part, done);
    };

    function draw(): void {
        const width = Math.floor(canvas.clientWidth / CHUNK);
        const height = Math.floor(canvas.clientHeight / CHUNK);
        if (!width || !height) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        ctx.fillStyle = '#14191c';
        ctx.fillRect(0, 0, width, height);
        const turn = (look.way * Math.PI) / 180;
        const out = (look.streak / 100) * reach();
        const [dx, dy] = [Math.cos(turn), -Math.sin(turn)];
        const half = Math.round(out * 0.6);
        for (const [x, y, colour] of LIGHTS) {
            ctx.fillStyle = colour;
            for (let i = -half; i <= half; i++) {
                ctx.globalAlpha = 1 - 0.75 * (Math.abs(i) / (half + 1));
                ctx.fillRect(
                    Math.round(x * width + dx * i) - 1,
                    Math.round(y * height + dy * i) - 1,
                    2,
                    2,
                );
            }
        }
        ctx.globalAlpha = 1;
        const [x, y] = [
            Math.round(width / 2 + dx * out),
            Math.round(height / 2 + dy * out),
        ];
        const square = (half: number, colour: string): void => {
            ctx.fillStyle = colour;
            ctx.fillRect(x - half, y - half, half * 2, half * 2);
        };
        square(6, '#14191c');
        square(5, '#fff');
        square(3, getComputedStyle(canvas).getPropertyValue('--fs-accent'));
    }

    function show(): void {
        canvas.setAttribute('aria-valuenow', String(look.streak));
        draw();
    }

    function follow(e: PointerEvent): void {
        const box = canvas.getBoundingClientRect();
        const x = (e.clientX - box.left - box.width / 2) / CHUNK;
        const y = (e.clientY - box.top - box.height / 2) / CHUNK;
        const away = Math.hypot(x, y);
        if (away < REST) return set({ streak: 0 }, false);
        let way = Math.round((Math.atan2(-y, x) * 180) / Math.PI + 360) % 360;
        const straight = Math.round(way / 90) * 90;
        if (Math.abs(way - straight) <= SNAP) way = straight % 360;
        const streak = Math.round(Math.min(1, away / reach()) * 100);
        set({ way, streak }, false);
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
    onDouble(canvas, () => set({ streak: START.streak, way: START.way }, true));

    const KEYS: Record<string, () => Partial<Look>> = {
        ArrowLeft: () => ({ way: (look.way + 5) % 360 }),
        ArrowRight: () => ({ way: (look.way + 355) % 360 }),
        ArrowUp: () => ({ streak: Math.min(100, look.streak + 5) }),
        ArrowDown: () => ({ streak: Math.max(0, look.streak - 5) }),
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
        node: canvas,
        sync: (next) => {
            look = next;
            show();
        },
    };
}
