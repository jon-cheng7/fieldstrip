// The Auto button: press it to go by the whole photo, or drag its ring onto the subject to go by that

import { button, el } from './dom.ts';

export interface MeterHears {
    press(): void;
    /** the ring has come off the button */
    lift(): void;
    /** where the middle of the ring is, on the page */
    move(x: number, y: number): void;
    /** false when it was given up */
    drop(kept: boolean): void;
}

/** the ring's radius, in css pixels; it must match .fs-meter */
export const REACH = 22;
const CLICK = 5;
/** how far above a finger the ring floats, so it can be seen */
const ABOVE = 60;

export function buildMeter(hears: MeterHears): HTMLElement {
    const ring = el('div', 'fs-meter');
    ring.hidden = true;
    document.body.append(ring);
    let from: { x: number; y: number } | null = null;
    let dragged = false;

    const node = button(
        '',
        () => {
            if (!dragged) hears.press();
        },
        'fs-btn fs-auto',
    );
    node.append(el('i'), 'Auto');
    node.title = 'Press to suit the whole photo, or drag onto your subject';

    function end(kept: boolean): void {
        if (!from) return;
        from = null;
        ring.hidden = true;
        node.classList.remove('fs-lifted');
        if (dragged) hears.drop(kept);
    }

    node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        from = { x: e.clientX, y: e.clientY };
        dragged = false;
        node.setPointerCapture(e.pointerId);
    });
    node.addEventListener('pointermove', (e) => {
        if (!from) return;
        const { clientX: x, clientY } = e;
        if (!dragged) {
            if (Math.hypot(x - from.x, clientY - from.y) <= CLICK) return;
            dragged = true;
            ring.hidden = false;
            node.classList.add('fs-lifted');
            hears.lift();
        }
        const y = e.pointerType === 'touch' ? clientY - ABOVE : clientY;
        ring.style.translate = `${x}px ${y}px`;
        hears.move(x, y);
    });
    node.addEventListener('pointerup', () => end(true));
    node.addEventListener('pointercancel', () => end(false));
    window.addEventListener(
        'keydown',
        (e) => {
            if (!from || !dragged || e.key !== 'Escape') return;
            // only the drag is given up, not the open menu
            e.stopPropagation();
            end(false);
        },
        true,
    );
    // a drag may end without a click, which mustn't eat the next key press
    node.addEventListener('keydown', () => (dragged = false));
    return node;
}
