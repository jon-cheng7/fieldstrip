// A button with a ring that drags off it onto the photo: Auto's, and the one that picks colours

import { button, el } from './dom.ts';
import { slack } from './touch.ts';

export interface RingHears {
    press(): void;
    /** the ring has come off the button */
    lift(): void;
    /** where the middle of the ring is, on the page; gives back a colour for the ring to wear */
    move(x: number, y: number): string | null;
    /** false when it was given up */
    drop(kept: boolean): void;
}

/** the ring's radius, in css pixels; it must match .fs-meter */
export const REACH = 22;
/** how far above a finger the ring floats, so it can be seen */
const ABOVE = 60;

export function buildRing(
    face: string | SVGElement,
    title: string,
    className: string,
    hears: RingHears,
): HTMLButtonElement {
    const ring = el('div', `fs-meter ${className}`);
    ring.hidden = true;
    document.body.append(ring);
    let from: { x: number; y: number } | null = null;
    let dragged = false;

    const node = button(
        '',
        () => {
            if (!dragged) hears.press();
        },
        `fs-btn fs-auto ${className}`,
    );
    if (typeof face === 'string') node.append(el('i'), face);
    else {
        node.append(face);
        node.setAttribute('aria-label', title);
    }
    node.title = title;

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
            if (Math.hypot(x - from.x, clientY - from.y) <= slack(e)) return;
            dragged = true;
            ring.hidden = false;
            node.classList.add('fs-lifted');
            hears.lift();
        }
        const y = e.pointerType === 'touch' ? clientY - ABOVE : clientY;
        ring.style.translate = `${x}px ${y}px`;
        ring.style.setProperty(
            '--fs-picked',
            hears.move(x, y) ?? 'transparent',
        );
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
