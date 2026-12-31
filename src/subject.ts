// The subject: any layer, whose mask is kept out of the long exposure and the colour split, or is the only part in them.
// Choosing one opens the layers' floating menu

import { button, clearKey, el } from './dom.ts';
import type { Hand } from './hand.ts';
import { keyRow } from './keys.ts';
import { START, type Look } from './look.ts';
import type { Bit } from './slide.ts';

/** what goes when it's cleared */
export const SUBJECT = {
    subject: START.subject,
    subjectOnly: START.subjectOnly,
} as const;

export function buildSubject(
    hand: Hand,
    now: () => Look,
    change: (part: Partial<Look>, done: boolean) => void,
): Bit {
    const pick = button(
        '',
        () => hand.choose(!hand.choosing()),
        'fs-btn fs-key fs-whose',
    );
    const ways = keyRow<boolean>(
        'What the subject does',
        [
            [false, 'Sharp'],
            [true, 'Moving'],
        ],
        (subjectOnly) => change({ subjectOnly }, true),
    );
    const wipe = clearKey('Clear subject', () => {
        hand.choose(false);
        change(SUBJECT, true);
    });
    return {
        node: el('div', 'fs-keys fs-subject', pick, ways.node, wipe),
        sync: () => {
            const layer = hand.subject();
            pick.textContent = layer?.name ?? '+ Subject';
            pick.setAttribute('aria-pressed', String(hand.choosing()));
            ways.node.hidden = wipe.hidden = !layer;
            ways.press(now().subjectOnly);
        },
    };
}
