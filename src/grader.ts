// The grading pad: a colour wheel with a dot each for the shadows, midtones and highlights.
// Drag a dot towards a colour; the further out, the stronger the tint. The tray has the same wheel

import { button, el, pen } from './dom.ts';
import {
    DEEPEST,
    grading,
    hasRegions,
    isGraded,
    PLAIN,
    READY,
    readyIn,
    REGIONS,
} from './grade.ts';
import { keyRow } from './keys.ts';
import { START, type Look } from './look.ts';
import type { Change } from './panel.ts';
import { unlab } from './recolour.ts';
import { buildSlider } from './slider.ts';
import { onDouble } from './touch.ts';

/** css pixels to each of the pad's own */
const CHUNK = 2;
const EDGE = 6;
/** how near a dot a press picks it up */
const NEAR = 8;
/** this near the middle there's no tint */
const REST = 3;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const FACES = ['#14191c', '#8c8c8c', '#fff'];

const round = (hue: number): number => (Math.round(hue) + 360) % 360;

/** what a ready-made grade does to plain greys, dark to light */
function strip(grade: Partial<Look>): HTMLElement {
    const node = el('i');
    const recolour = grading({ ...START, ...grade });
    const stops = [0.1, 0.3, 0.5, 0.7, 0.9].map((v) => {
        const rgb = [v, v, v];
        recolour?.(rgb);
        return `rgb(${rgb.map((c) => Math.round(c * 255)).join(' ')})`;
    });
    node.style.background = `linear-gradient(to right, ${stops.join(', ')})`;
    return node;
}

export interface Wheel {
    node: HTMLElement;
    sync(look: Look): void;
    /** takes a region's dot in hand */
    hold(region: number): void;
}

/** the wheel and its dots; `picked` hears when another region's dot is taken in hand */
export function buildWheel(
    change: Change,
    picked: (region: number) => void,
): Wheel {
    const canvas = el('canvas', 'fs-pad fs-grade');
    const ctx = pen(canvas);
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-valuemin', '0');
    canvas.setAttribute('aria-valuemax', '100');
    canvas.title = 'Double-click to reset';
    let look = START;
    /** which region's dot is in hand */
    let held = 0;
    /** from the pointer to the dot it picked up */
    let grip: { x: number; y: number } | null = null;
    let wheel: ImageData | null = null;

    const region = () => REGIONS[held]!;
    const reach = (): number => canvas.height / 2 - EDGE;

    const move = (part: Partial<Look>, done: boolean): void => {
        look = { ...look, ...part };
        show();
        change(part, done);
    };

    /** where a region's dot is, from the middle */
    function dot(i: number): { x: number; y: number } {
        const { hue, tint } = REGIONS[i]!;
        const turn = (look[hue] * Math.PI) / 180;
        const out = (look[tint] / 100) * reach();
        return { x: Math.cos(turn) * out, y: -Math.sin(turn) * out };
    }

    function paintWheel(width: number, height: number): ImageData {
        const image = ctx.createImageData(width, height);
        const rgb = [0, 0, 0];
        for (let y = 0, i = 0; y < height; y++)
            for (let x = 0; x < width; x++, i += 4) {
                const across = x + 0.5 - width / 2;
                const up = height / 2 - y - 0.5;
                const out = Math.hypot(across, up) / (height / 2 - EDGE);
                image.data[i + 3] = 255;
                if (out > 1) {
                    image.data.set([20, 25, 28], i);
                    continue;
                }
                const much = DEEPEST / (height / 2 - EDGE);
                unlab(0.62, across * much, up * much, rgb);
                const grit = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
                for (let c = 0; c < 3; c++)
                    image.data[i + c] =
                        (Math.floor(rgb[c]! * 14 + grit) / 14) * 255;
            }
        return image;
    }

    function draw(): void {
        const width = Math.floor(canvas.clientWidth / CHUNK);
        const height = Math.floor(canvas.clientHeight / CHUNK);
        if (!width || !height) return;
        if (wheel?.width !== width || wheel.height !== height) {
            canvas.width = width;
            canvas.height = height;
            wheel = paintWheel(width, height);
        }
        ctx.putImageData(wheel, 0, 0);
        // the one in hand goes on top
        const order = [0, 1, 2].filter((i) => i !== held).concat(held);
        for (const i of order) {
            const { x, y } = dot(i);
            const left = Math.round(width / 2 + x);
            const top = Math.round(height / 2 + y);
            const size = i === held ? 5 : 4;
            const square = (half: number, colour: string): void => {
                ctx.fillStyle = colour;
                ctx.fillRect(left - half, top - half, half * 2, half * 2);
            };
            square(size + 1, '#14191c');
            square(size, '#fff');
            square(size - 1, '#14191c');
            square(size - 2, FACES[i]!);
        }
    }

    function show(): void {
        const { name, tint } = region();
        canvas.setAttribute('aria-label', `${name} tint`);
        canvas.setAttribute('aria-valuenow', String(look[tint]));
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
        if (!grip) return;
        const at = place(e);
        const [x, y] = [at.x + grip.x, at.y + grip.y];
        const away = Math.hypot(x, y);
        const { hue, tint } = region();
        if (away < REST) return move({ [tint]: 0 }, false);
        move(
            {
                [hue]: round((Math.atan2(-y, x) * 180) / Math.PI),
                [tint]: Math.round(Math.min(1, away / reach()) * 100),
            },
            false,
        );
    }

    canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const at = place(e);
        const far = (i: number): number =>
            Math.hypot(dot(i).x - at.x, dot(i).y - at.y);
        // the one in hand first, as they all start in the middle
        const near = [held, 0, 1, 2].find((i) => far(i) <= NEAR);
        if (near !== undefined && near !== held) {
            held = near;
            picked(near);
        }
        const from = near === undefined ? at : dot(near);
        grip = { x: from.x - at.x, y: from.y - at.y };
        canvas.setPointerCapture(e.pointerId);
        if (near === undefined) follow(e);
        else draw();
    });
    canvas.addEventListener('pointermove', follow);
    for (const name of ['pointerup', 'pointercancel'] as const)
        canvas.addEventListener(name, () => {
            if (!grip) return;
            grip = null;
            change({}, true);
        });
    onDouble(canvas, () => {
        const { hue, tint } = region();
        move({ [hue]: START[hue], [tint]: START[tint] }, true);
    });

    const KEYS: Record<string, () => Partial<Look>> = {
        ArrowLeft: () => ({ [region().hue]: round(look[region().hue] + 5) }),
        ArrowRight: () => ({ [region().hue]: round(look[region().hue] - 5) }),
        ArrowUp: () => ({
            [region().tint]: Math.min(100, look[region().tint] + 5),
        }),
        ArrowDown: () => ({
            [region().tint]: Math.max(0, look[region().tint] - 5),
        }),
    };
    canvas.addEventListener('keydown', (e) => {
        const step = KEYS[e.key];
        if (!step) return;
        e.preventDefault();
        move(step(), false);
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
        hold: (next) => {
            held = next;
            show();
        },
    };
}

/** what pressing a ready-made grade does: puts it on, or clears it when it's there already */
export function graded(look: Look, name: string): Partial<Look> {
    const ready = READY.find((r) => r.name === name);
    if (!ready || readyIn(look) === name) return PLAIN;
    // from one grade to the next, but never to one that can't be seen
    const strength = look.graded || START.graded;
    return { ...PLAIN, ...ready.grade, graded: strength };
}

/** `glide` moves the dots and sliders there instead of jumping */
export function buildGrader(
    change: Change,
    glide: (part: Partial<Look>) => void,
): {
    node: HTMLElement;
    sync(look: Look): void;
} {
    let look = START;
    /** which region the pad and the brightness are for */
    let held = 0;
    const region = () => REGIONS[held]!;

    const set = (part: Partial<Look>, done: boolean): void => {
        look = { ...look, ...part };
        show();
        change(part, done);
    };
    const wheel = buildWheel(set, (i) => {
        held = i;
        show();
    });
    const keys = keyRow<number>(
        'Tones to tint',
        REGIONS.map(({ name }, i) => [i, name]),
        (i) => {
            held = i;
            show();
        },
    );
    const light = buildSlider('Brightness', -100, 0, (value, done) =>
        set({ [region().light]: value }, done),
    );
    const strength = buildSlider('Strength', 0, START.graded, (value, done) =>
        set({ graded: value }, done),
    );
    const all = el('fieldset', 'fs-set', strength.node);
    const balance = buildSlider('Balance', -100, START.balance, (value, done) =>
        set({ balance: value }, done),
    );
    const blend = buildSlider('Blending', 0, START.blend, (value, done) =>
        set({ blend: value }, done),
    );
    // these do nothing until a region is graded
    const fine = el('fieldset', 'fs-set', balance.node, blend.node);

    const ready = READY.map(({ name, grade }) => {
        const node = button(
            '',
            () => glide(graded(look, name)),
            'fs-btn fs-key',
        );
        node.append(name, strip(grade));
        node.title = 'Press again to clear';
        return { name, node };
    });
    const shelf = el('div', 'fs-ready', ...ready.map((r) => r.node));
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', 'Ready-made grades');

    function show(): void {
        const { light: lit } = region();
        keys.press(held);
        const worn = readyIn(look);
        for (const r of ready)
            r.node.setAttribute('aria-pressed', String(r.name === worn));
        light.show(look[lit]);
        strength.show(look.graded);
        all.disabled = !isGraded(look);
        balance.show(look.balance);
        blend.show(look.blend);
        fine.disabled = !hasRegions(look);
        wheel.sync(look);
        wheel.hold(held);
    }

    return {
        node: el(
            'div',
            '',
            shelf,
            keys.node,
            wheel.node,
            light.node,
            all,
            fine,
        ),
        sync: (next) => {
            look = next;
            show();
        },
    };
}
