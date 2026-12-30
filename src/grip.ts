// The grip on the menu's edge: pull it, or click it, to push the menu shut. On phones it sets the menu's height too

import { button } from './dom.ts';
import { narrow } from './knob.ts';

export interface Pull {
    /** the menu follows the hand; how open it is now, 0-1 */
    pull(openness: number): void;
    /** let go: it shuts, or springs back */
    letGo(shut: boolean): void;
}

/** the menu's height on phones, in css pixels */
export interface Height {
    now(): number;
    /** as near as it can get to this; gives what it got */
    set(tall: number): number;
    /** it's folding, so it comes back as tall as it was before the pull */
    restore(): void;
}

/** how much of the menu has to go before it shuts by itself */
const ENOUGH = 0.7;
const CLICK = 5;

/** `menu` is what it pulls: sideways, or up and down on phones where the menu is at the bottom */
export function buildGrip(
    menu: HTMLElement,
    { pull, letGo }: Pull,
    height: Height,
): HTMLElement {
    let from: number | null = null;
    let dragged = false;
    let gone = 0;
    let tall = 0;
    const at = (e: PointerEvent): number =>
        narrow.matches ? e.clientY : e.clientX;

    const node = button(
        '',
        () => {
            if (!dragged) letGo(true);
        },
        'fs-grip',
    );
    node.setAttribute('aria-label', 'Close the camera');
    node.title = 'Pull or click to close';

    node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        from = at(e);
        dragged = false;
        gone = 0;
        tall = height.now();
        node.setPointerCapture(e.pointerId);
    });
    node.addEventListener('pointermove', (e) => {
        if (from === null) return;
        const moved = at(e) - from;
        if (Math.abs(moved) > CLICK) dragged = true;
        if (!dragged) return;
        if (narrow.matches) {
            // as short as it goes, it starts to fold instead
            const least = height.set(tall - moved);
            gone = Math.min(1, Math.max(0, 1 - (tall - moved) / least));
        } else gone = Math.min(1, Math.max(0, moved / menu.offsetWidth));
        pull(1 - gone);
    });
    for (const [name, dropped] of [
        ['pointerup', true],
        ['pointercancel', false],
    ] as const)
        node.addEventListener(name, () => {
            if (from === null) return;
            from = null;
            if (!dragged) return;
            const shuts = dropped && gone > ENOUGH;
            if (shuts && narrow.matches) height.restore();
            letGo(shuts);
        });
    // a drag may end without a click, which mustn't eat the next key press
    node.addEventListener('keydown', (e) => {
        dragged = false;
        if (!narrow.matches || !/^Arrow(Up|Down)$/.test(e.key)) return;
        e.preventDefault();
        height.set(height.now() + (e.key === 'ArrowUp' ? 24 : -24));
    });
    return node;
}
