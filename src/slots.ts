// The trichrome's three slots, red, green and blue, each with the shot that colour comes from.
// Press an empty one to fill it, or a full one to move its shot; drag one onto another to swap them

import { button, el } from './dom.ts';
import type { Mix } from './frame.ts';
import { LAYERS, type Shot } from './trichrome.ts';
import { onDouble } from './touch.ts';

export interface SlotsHears {
    /** asks for a photo to put there */
    fill(slot: number): void;
    /** drags on the photo move this one's shot; null once they don't */
    hold(slot: number | null): void;
    swap(one: number, other: number): void;
    empty(slot: number): void;
    /** back to where it was lined up */
    reset(slot: number): void;
    /** by an arrow key, in the shot's own pixels; `done` once the key is let go */
    nudge(slot: number, x: number, y: number, done: boolean): void;
}

export interface Slots {
    node: HTMLElement;
    sync(mix: Mix | null, pool: readonly Shot[]): void;
    /** lets go of whichever shot was being moved */
    release(): void;
}

const CLICK = 5;
/** the pictures' size, in their own pixels */
const [WIDE, HIGH] = [120, 80];
const NAMES = ['Red', 'Green', 'Blue'];

const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

export function buildSlots(hears: SlotsHears): Slots {
    let mix: Mix | null = null;
    let held: number | null = null;

    const full = (slot: number): boolean => !!mix?.[slot];

    function hold(slot: number | null): void {
        if (held === slot) return;
        held = slot;
        mark();
        hears.hold(slot);
    }

    function mark(): void {
        slots.forEach(({ key }, i) => {
            if (full(i)) key.setAttribute('aria-pressed', String(held === i));
            else key.removeAttribute('aria-pressed');
        });
    }

    /** the slot under a point on the page */
    const slotAt = (x: number, y: number): number =>
        slots.findIndex(({ box }) => {
            const at = box.getBoundingClientRect();
            return (
                x >= at.left && x <= at.right && y >= at.top && y <= at.bottom
            );
        });

    const slots = NAMES.map((name, slot) => {
        const face = el('canvas');
        face.width = WIDE;
        face.height = HIGH;
        let from: { x: number; y: number } | null = null;
        let dragged = false;
        const key = button(
            '',
            () => {
                if (dragged) return;
                if (full(slot)) hold(held === slot ? null : slot);
                else hears.fill(slot);
            },
            'fs-slot-key',
        );
        key.append(face, el('i', '', '+'));
        const clear = button('×', () => hears.empty(slot), 'fs-forget');
        clear.setAttribute(
            'aria-label',
            `Remove the ${name.toLowerCase()} shot`,
        );
        const box = el('div', 'fs-saved fs-slot', key, clear);
        box.style.setProperty('--fs-layer', LAYERS[slot]!);

        key.addEventListener('pointerdown', (e) => {
            dragged = false;
            if (e.button !== 0 || !e.isPrimary || !full(slot)) return;
            from = { x: e.clientX, y: e.clientY };
            key.setPointerCapture(e.pointerId);
        });
        key.addEventListener('pointermove', (e) => {
            if (!from) return;
            const [x, y] = [e.clientX - from.x, e.clientY - from.y];
            if (!dragged && Math.hypot(x, y) <= CLICK) return;
            dragged = true;
            key.classList.add('fs-carried');
            key.style.translate = `${x}px ${y}px`;
            const over = slotAt(e.clientX, e.clientY);
            slots.forEach((other, i) =>
                other.box.classList.toggle(
                    'fs-over-it',
                    i === over && i !== slot,
                ),
            );
        });
        const drop = (e: PointerEvent, kept: boolean): void => {
            if (!from) return;
            from = null;
            key.classList.remove('fs-carried');
            key.style.translate = '';
            for (const other of slots) other.box.classList.remove('fs-over-it');
            const over = slotAt(e.clientX, e.clientY);
            if (kept && dragged && over >= 0 && over !== slot) {
                // the shot in hand stays in hand, wherever it went
                if (held === slot) hold(over);
                else if (held === over) hold(full(over) ? slot : null);
                hears.swap(slot, over);
            }
        };
        key.addEventListener('pointerup', (e) => drop(e, true));
        key.addEventListener('pointercancel', (e) => drop(e, false));
        onDouble(key, () => {
            if (full(slot)) hears.reset(slot);
        });
        key.addEventListener('keydown', (e) => {
            // a drag may end without a click, which mustn't eat the next key press
            dragged = false;
            const way = ARROWS[e.key];
            if (!way || !full(slot)) return;
            e.preventDefault();
            const far = e.shiftKey ? 10 : 1;
            hears.nudge(slot, way[0] * far, way[1] * far, false);
        });
        key.addEventListener('keyup', (e) => {
            if (ARROWS[e.key] && full(slot)) hears.nudge(slot, 0, 0, true);
        });
        return { key, box, face, clear, shown: null as Shot | null };
    });

    return {
        node: el('div', 'fs-slots', ...slots.map(({ box }) => box)),
        sync: (next, pool) => {
            mix = next;
            const filled = mix?.filter(Boolean).length ?? 0;
            slots.forEach((slot, i) => {
                const layer = mix?.[i];
                const shot = (layer && pool[layer.shot]) ?? null;
                const name = NAMES[i]!;
                slot.box.classList.toggle('fs-bare', !shot);
                slot.clear.hidden = !shot || filled < 2;
                slot.key.setAttribute(
                    'aria-label',
                    shot
                        ? `Move the ${name.toLowerCase()} shot`
                        : `Add a ${name.toLowerCase()} shot`,
                );
                slot.key.title = shot
                    ? 'Press to move it, drag to swap, double-click to line it up again'
                    : 'Choose a photo, or three together';
                if (slot.shown === shot) return;
                slot.shown = shot;
                const ctx = slot.face.getContext('2d');
                if (!ctx) return;
                ctx.globalCompositeOperation = 'source-over';
                ctx.clearRect(0, 0, WIDE, HIGH);
                if (!shot) return;
                const { small } = shot;
                const size = Math.max(WIDE / small.width, HIGH / small.height);
                const [w, h] = [small.width * size, small.height * size];
                ctx.drawImage(small, (WIDE - w) / 2, (HIGH - h) / 2, w, h);
                ctx.globalCompositeOperation = 'multiply';
                ctx.fillStyle = LAYERS[i]!;
                ctx.fillRect(0, 0, WIDE, HIGH);
            });
            if (held !== null && !full(held)) hold(null);
            mark();
        },
        release: () => hold(null),
    };
}
