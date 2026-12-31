// The grip on the menu's edge: pull it, or press it, to push the menu shut

import { button } from './dom.ts';
import { narrow, slack } from './touch.ts';

export interface Pull {
    /** the menu follows the hand; how open it is now, 0-1 */
    pull(openness: number): void;
    /** let go: it shuts, or springs back */
    letGo(shut: boolean): void;
}

/** how much of the menu has to go before it shuts by itself; phones are pulled by a thumb */
const ENOUGH = 0.7;
const FLICK = 0.3;

/** `long` is how far the menu has to go: sideways, or down on phones, where it's a tray at the bottom */
export function buildGrip(
    long: () => number,
    { pull, letGo }: Pull,
): HTMLElement {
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
        if (!dragged) {
            if (Math.abs(moved) <= slack(e)) return;
            dragged = true;
        }
        gone = Math.min(1, Math.max(0, moved / long()));
        pull(1 - gone);
    });
    for (const [name, dropped] of [
        ['pointerup', true],
        ['pointercancel', false],
    ] as const)
        node.addEventListener(name, () => {
            if (from === null) return;
            from = null;
            const enough = narrow.matches ? FLICK : ENOUGH;
            if (dragged) letGo(dropped && gone > enough);
        });
    // a drag may end without a click, which mustn't eat the next key press
    node.addEventListener('keydown', () => (dragged = false));
    return node;
}
