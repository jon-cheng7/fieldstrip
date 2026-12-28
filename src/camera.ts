// The camera in the dock. Shut, it waits in the corner; open, it comes apart and each part is a menu

import { button, el, pen } from './dom.ts';
import { FINISHES, type FinishName } from './finish.ts';
import type { Look } from './look.ts';
import { BANDS, PARTS, type PartName, type Vec } from './model.ts';
import { toneColour } from './preview.ts';
import { drawCamera, type Drawn } from './raster.ts';

/** css pixels to each of the camera's own */
const CHUNK = 2;
const OPENING = 750;
const LABEL_GAP = 82;
const TURN = { yaw: 1.05, tilt: 0.16 };

const LABELS: [PartName, string][] = [
    ['filter', 'Filter'],
    ['lens', 'Lens'],
    ['shutter', 'Shutter'],
    ['body', 'Body'],
    ['film', 'Film'],
];

export interface Camera {
    /** the strip of styles goes inside, and gives way when the camera opens */
    node: HTMLElement;
    close(): void;
    sync(look: Look): void;
    wear(finish: FinishName): void;
}

const clamp = (v: number, low: number, high: number): number =>
    Math.min(high, Math.max(low, v));
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const ease = (t: number): number =>
    t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

/**
 * `onHold` hears which part is in hand, or null once the camera shuts.
 * `onMove` hears how open it is, 0-1, on every frame that changes it
 */
export function buildCamera(
    strip: HTMLElement,
    onHold: (part: PartName | null) => void,
    onMove: (openness: number) => void,
): Camera {
    const canvas = el('canvas', 'fs-camera');
    const ctx = pen(canvas);
    const opener = button('', () => hold(held), 'fs-opener');
    opener.setAttribute('aria-label', 'Open the camera');
    opener.setAttribute('aria-expanded', 'false');
    const tags = LABELS.map(([part, text]) => ({
        part,
        node: button(text, () => hold(part), 'fs-tag'),
    }));
    const tagRow = el('div', 'fs-tags', ...tags.map((tag) => tag.node));
    const node = el('section', 'fs-dock', strip, canvas, tagRow, opener);
    node.setAttribute('aria-label', 'Camera');

    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let open = false;
    let held: PartName = 'filter';
    /** 0-1, even over time; easing comes after */
    let opened = 0;
    /** a small stir when the pointer is over the shut camera */
    let peek = 0;
    let peeking = false;
    const lifts = PARTS.map(() => 0);
    const turn = { ...TURN };
    let bands: Vec[] = [];
    let finish = FINISHES.khaki;
    let drawn: Drawn | null = null;
    let due = 0;
    let last = 0;

    const wake = (): void => {
        if (due) return;
        last = performance.now();
        due = requestAnimationFrame(frame);
    };

    function frame(now: number): void {
        due = 0;
        const gone = Math.max(0, Math.min(50, now - last));
        last = now;
        const before = opened;
        const goal = open ? 1 : 0;
        const stride = calm.matches ? 1 : gone / OPENING;
        opened = clamp(goal, opened - stride, opened + stride);
        let moving = opened !== goal;

        const settle = calm.matches ? 1 : 1 - Math.exp(-gone / 70);
        const near = (from: number, to: number): number => {
            if (Math.abs(to - from) < 0.003) return to;
            moving = true;
            return from + (to - from) * settle;
        };
        peek = near(peek, peeking && !open ? 0.16 : 0);
        PARTS.forEach((part, i) => {
            const up = open && part.name === held && part.name !== 'body';
            lifts[i] = near(lifts[i]!, up ? 0.22 : 0);
        });
        if (!open) {
            turn.yaw = near(turn.yaw, TURN.yaw);
            turn.tilt = near(turn.tilt, TURN.tilt);
        }

        if (opened !== before) onMove(ease(opened));
        draw();
        if (moving) due = requestAnimationFrame(frame);
    }

    function draw(): void {
        const width = Math.floor(canvas.clientWidth / CHUNK);
        const height = Math.floor(canvas.clientHeight / CHUNK);
        if (!width || !height) return;
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;

        const t = ease(opened);
        const corner = {
            wide: opener.offsetWidth / CHUNK,
            high: opener.offsetHeight / CHUNK,
        };
        // room for the labels: above the camera, or below it on phones
        const below = tagRow.offsetHeight < canvas.offsetHeight;
        const head = below ? 8 : 26;
        const foot = below ? 20 : 6;
        drawn = drawCamera(
            width,
            height,
            {
                apart: Math.max(t, peek),
                yaw: mix(turn.yaw - 0.45, turn.yaw, t),
                tilt: mix(turn.tilt + 0.14, turn.tilt, t),
                x: mix(width - corner.wide / 2, width / 2, t),
                y: mix(height - corner.high / 2, (head + height - foot) / 2, t),
                wide: mix(corner.wide - 10, width - 24, t),
                high: mix(corner.high - 12, height - head - foot, t),
            },
            lifts,
            open ? held : null,
            bands,
            finish,
        );
        ctx.putImageData(drawn.image, 0, 0);
        // labels run left to right, and nudge along rather than overlap
        let clear = -Infinity;
        for (const { part, node: tag } of tags) {
            const [x, y] = drawn.pins.get(part)!;
            const at = Math.max(clear, Math.round(x * CHUNK));
            clear = at + LABEL_GAP;
            tag.style.setProperty('--fs-x', `${at}px`);
            tag.style.setProperty('--fs-y', `${Math.round(y * CHUNK)}px`);
            tag.style.setProperty(
                '--fs-lean',
                `${Math.round(x * CHUNK) - at}px`,
            );
        }
    }

    function hold(part: PartName): void {
        const opening = !open;
        const focused = document.activeElement === opener;
        open = true;
        held = part;
        show();
        onHold(part);
        if (opening && focused)
            tags.find((tag) => tag.part === part)?.node.focus();
        wake();
    }

    function close(): void {
        if (!open) return;
        open = false;
        peeking = false;
        show();
        onHold(null);
        opener.focus({ preventScroll: true });
        wake();
    }

    function show(): void {
        node.classList.toggle('fs-open', open);
        opener.inert = open;
        opener.setAttribute('aria-expanded', String(open));
        strip.inert = open;
        tagRow.inert = !open;
        for (const tag of tags)
            tag.node.setAttribute(
                'aria-pressed',
                String(open && tag.part === held),
            );
    }

    for (const [name, on] of [
        ['pointerenter', true],
        ['pointerleave', false],
    ] as const)
        opener.addEventListener(name, () => {
            peeking = on;
            wake();
        });

    // click a part to hold it, drag to turn the whole thing
    let grab: { x: number; y: number; yaw: number; tilt: number } | null = null;
    let dragged = false;
    const under = (e: PointerEvent): PartName | null =>
        drawn?.partAt(e.offsetX / CHUNK, e.offsetY / CHUNK) ?? null;
    canvas.addEventListener('pointerdown', (e) => {
        if (!open || e.button !== 0) return;
        grab = { x: e.clientX, y: e.clientY, ...turn };
        dragged = false;
        canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
        if (!grab) {
            canvas.style.cursor = under(e) ? 'pointer' : 'grab';
            return;
        }
        const across = e.clientX - grab.x;
        const down = e.clientY - grab.y;
        if (Math.hypot(across, down) > 5) dragged = true;
        if (!dragged) return;
        canvas.style.cursor = 'grabbing';
        turn.yaw = clamp(grab.yaw + across / 260, 0.8, 1.4);
        turn.tilt = clamp(grab.tilt + down / 260, 0.02, 0.45);
        wake();
    });
    canvas.addEventListener('pointerup', (e) => {
        const part = grab && !dragged ? under(e) : null;
        grab = null;
        if (part) hold(part);
    });
    canvas.addEventListener('pointercancel', () => (grab = null));

    new ResizeObserver(() => {
        if (!due) draw();
    }).observe(node);
    show();

    return {
        node,
        close,
        wear: (name) => {
            finish = FINISHES[name];
            wake();
        },
        sync: (look) => {
            bands = Array.from({ length: BANDS }, (_, i) => {
                const rgb = toneColour(look, i / (BANDS - 1)).match(/\d+/g);
                return (rgb ?? [0, 0, 0]).map(Number) as Vec;
            });
            wake();
        },
    };
}
