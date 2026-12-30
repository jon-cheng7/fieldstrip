// The ribbed glass pad: drag the knob round to turn the ribs, and out to widen them

import { el, pen } from './dom.ts';
import { START, type Look } from './look.ts';
import type { Change } from './panel.ts';
import { onDouble } from './touch.ts';

/** css pixels to each of the pad's own */
const CHUNK = 2;
const EDGE = 6;
/** this near the middle they're at their narrowest */
const REST = 4;
/** degrees from straight across or straight up that count as it */
const SNAP = 4;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function buildRibber(change: Change): {
    node: HTMLElement;
    sync(look: Look): void;
} {
    const canvas = el('canvas', 'fs-pad');
    const ctx = pen(canvas);
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-label', 'Rib width');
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
        const turn = (look.ribsWay * Math.PI) / 180;
        const out = (look.ribsWide / 100) * reach();
        const [dx, dy] = [Math.cos(turn), -Math.sin(turn)];
        const image = ctx.createImageData(width, height);
        // the narrowest ribs would be too fine to draw here
        const wide = 6 + look.ribsWide * 0.3;
        for (let y = 0, i = 0; y < height; y++)
            for (let x = 0; x < width; x++, i += 4) {
                const u =
                    ((x + 0.5 - width / 2) * dx + (y + 0.5 - height / 2) * dy) /
                        wide +
                    0.5;
                const g = (u - Math.floor(u)) * 2 - 1;
                const grit = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
                const step = Math.floor((1 - g * g) * 0.7 * 5 + grit) / 5;
                image.data[i] = 20 + step * 139;
                image.data[i + 1] = 25 + step * 183;
                image.data[i + 2] = 28 + step * 202;
                image.data[i + 3] = 255;
            }
        ctx.putImageData(image, 0, 0);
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
        canvas.setAttribute('aria-valuenow', String(look.ribsWide));
        draw();
    }

    function follow(e: PointerEvent): void {
        const box = canvas.getBoundingClientRect();
        const x = (e.clientX - box.left - box.width / 2) / CHUNK;
        const y = (e.clientY - box.top - box.height / 2) / CHUNK;
        const away = Math.hypot(x, y);
        if (away < REST) return set({ ribsWide: 0 }, false);
        let way = Math.round((Math.atan2(-y, x) * 180) / Math.PI + 360) % 360;
        const straight = Math.round(way / 90) * 90;
        if (Math.abs(way - straight) <= SNAP) way = straight % 360;
        const ribsWide = Math.round(Math.min(1, away / reach()) * 100);
        set({ ribsWay: way, ribsWide }, false);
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
        set({ ribsWide: START.ribsWide, ribsWay: START.ribsWay }, true),
    );

    const KEYS: Record<string, () => Partial<Look>> = {
        ArrowLeft: () => ({ ribsWay: (look.ribsWay + 5) % 360 }),
        ArrowRight: () => ({ ribsWay: (look.ribsWay + 355) % 360 }),
        ArrowUp: () => ({ ribsWide: Math.min(100, look.ribsWide + 5) }),
        ArrowDown: () => ({ ribsWide: Math.max(0, look.ribsWide - 5) }),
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
