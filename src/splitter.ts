// The colour split pad. For Shift it's red, green and blue lights that make white together: drag red or blue away from green.
// For Twist and Warp it's a white grid that comes apart the way the photo will

import { el, pen } from './dom.ts';
import { START, type Look } from './look.ts';
import type { Change } from './panel.ts';
import { drift } from './split.ts';
import { onDouble } from './touch.ts';

/** css pixels to each of the pad's own */
const CHUNK = 2;
const EDGE = 6;
/** each light's radius */
const LAMP = 20;
/** the grid's squares, and how thick its lines are */
const SQUARE = 16;
const LINE = 3;
/** this near the middle nothing splits */
const REST = 4;
/** degrees from straight across or straight up that count as it */
const SNAP = 4;

export function buildSplitter(change: Change): {
    node: HTMLElement;
    sync(look: Look): void;
} {
    const canvas = el('canvas', 'fs-pad');
    const ctx = pen(canvas);
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-label', 'Colour split');
    canvas.setAttribute('aria-valuemin', '0');
    canvas.setAttribute('aria-valuemax', '100');
    canvas.title = 'Double-click to reset';
    let look = START;
    /** 1 while red is in hand, -1 for blue */
    let hand: 1 | -1 | null = null;

    const reach = (): number => canvas.height / 2 - EDGE;

    const set = (part: Partial<Look>, done: boolean): void => {
        look = { ...look, ...part };
        show();
        change(part, done);
    };

    /** the grid with each colour gone its own way, more than it will in the photo or it wouldn't show */
    function lit(c: number, x: number, y: number): boolean {
        const turn = (look.splitWay * Math.PI) / 180;
        const much = look.split / 100;
        const far: [number, number] =
            look.splitKind === 'twist'
                ? [Math.cos(turn) * much * 0.3, Math.sin(turn) * much * 0.3]
                : [much * 9, turn];
        const [dx, dy] =
            c === 1
                ? [0, 0]
                : drift(look.splitKind, far, canvas.width, x, y, 1 - c);
        const on = (v: number): boolean => {
            const at = v + LINE / 2;
            return at - Math.floor(at / SQUARE) * SQUARE < LINE;
        };
        return on(x - dx) || on(y - dy);
    }

    /** where red is, from the middle */
    function red(): { x: number; y: number } {
        const turn = (look.splitWay * Math.PI) / 180;
        const out = (look.split / 100) * reach();
        return { x: Math.cos(turn) * out, y: -Math.sin(turn) * out };
    }

    function draw(): void {
        const width = Math.floor(canvas.clientWidth / CHUNK);
        const height = Math.floor(canvas.clientHeight / CHUNK);
        if (!width || !height) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        const { x, y } = red();
        const image = ctx.createImageData(width, height);
        const lamps = [
            { x, y },
            { x: 0, y: 0 },
            { x: -x, y: -y },
        ];
        const shifts = look.splitKind === 'shift';
        for (let j = 0, i = 0; j < height; j++)
            for (let k = 0; k < width; k++, i += 4) {
                const across = k + 0.5 - width / 2;
                const down = j + 0.5 - height / 2;
                lamps.forEach((lamp, c) => {
                    const on = shifts
                        ? Math.hypot(across - lamp.x, down - lamp.y) < LAMP
                        : lit(c, across, down);
                    image.data[i + c] = on ? 255 : [20, 25, 28][c]!;
                });
                image.data[i + 3] = 255;
            }
        ctx.putImageData(image, 0, 0);
        if (shifts) return;
        const square = (half: number, colour: string): void => {
            ctx.fillStyle = colour;
            ctx.fillRect(
                Math.round(width / 2 + x) - half,
                Math.round(height / 2 + y) - half,
                half * 2,
                half * 2,
            );
        };
        square(6, '#14191c');
        square(5, '#fff');
        square(3, getComputedStyle(canvas).getPropertyValue('--fs-accent'));
    }

    function show(): void {
        canvas.setAttribute('aria-valuenow', String(look.split));
        draw();
    }

    const place = (e: PointerEvent): { x: number; y: number } => {
        const box = canvas.getBoundingClientRect();
        return {
            x: (e.clientX - box.left - box.width / 2) / CHUNK,
            y: (e.clientY - box.top - box.height / 2) / CHUNK,
        };
    };

    function follow(e: PointerEvent): void {
        if (!hand) return;
        const at = place(e);
        const [x, y] = [at.x * hand, at.y * hand];
        const away = Math.hypot(x, y);
        if (away < REST) return set({ split: 0 }, false);
        let splitWay =
            Math.round((Math.atan2(-y, x) * 180) / Math.PI + 360) % 360;
        const straight = Math.round(splitWay / 90) * 90;
        if (Math.abs(splitWay - straight) <= SNAP) splitWay = straight % 360;
        const split = Math.round(Math.min(1, away / reach()) * 100);
        set({ splitWay, split }, false);
    }

    canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const at = place(e);
        const { x, y } = red();
        hand = look.splitKind === 'shift' && at.x * x + at.y * y < 0 ? -1 : 1;
        canvas.setPointerCapture(e.pointerId);
        follow(e);
    });
    canvas.addEventListener('pointermove', follow);
    for (const name of ['pointerup', 'pointercancel'] as const)
        canvas.addEventListener(name, () => {
            if (!hand) return;
            hand = null;
            change({}, true);
        });
    onDouble(canvas, () =>
        set({ split: START.split, splitWay: START.splitWay }, true),
    );

    const KEYS: Record<string, () => Partial<Look>> = {
        ArrowLeft: () => ({ splitWay: (look.splitWay + 5) % 360 }),
        ArrowRight: () => ({ splitWay: (look.splitWay + 355) % 360 }),
        ArrowUp: () => ({ split: Math.min(100, look.split + 5) }),
        ArrowDown: () => ({ split: Math.max(0, look.split - 5) }),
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
