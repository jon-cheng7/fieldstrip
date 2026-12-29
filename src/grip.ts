// The grip on the menu's edge: pull it, or click it, to push the menu shut

import { button } from './dom.ts';

export interface Pull {
    /** the menu follows the hand; how open it is now, 0-1 */
    pull(openness: number): void;
    /** let go: it shuts, or springs back */
    letGo(shut: boolean): void;
}

/** how much of the menu has to go before it shuts by itself */
const ENOUGH = 0.7;
const CLICK = 5;

/** `menu` is what it pulls: sideways, or down on phones where the menu is at the bottom */
export function buildGrip(
    menu: HTMLElement,
    { pull, letGo }: Pull,
): HTMLElement {
    const narrow = matchMedia('(max-width: 760px)');
    let from: number | null = null;
    let dragged = false;
    let gone = 0;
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
        node.setPointerCapture(e.pointerId);
    });
    node.addEventListener('pointermove', (e) => {
        if (from === null) return;
        const moved = at(e) - from;
        if (Math.abs(moved) > CLICK) dragged = true;
        if (!dragged) return;
        const length = narrow.matches ? menu.offsetHeight : menu.offsetWidth;
        gone = Math.min(1, Math.max(0, moved / length));
        pull(1 - gone);
    });
    for (const [name, dropped] of [
        ['pointerup', true],
        ['pointercancel', false],
    ] as const)
        node.addEventListener(name, () => {
            if (from === null) return;
            from = null;
            if (dragged) letGo(dropped && gone > ENOUGH);
        });
    // a drag may end without a click, which mustn't eat the next key press
    node.addEventListener('keydown', () => (dragged = false));
    return node;
}
