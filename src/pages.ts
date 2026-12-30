// The menus on phones: a front page of knobs and keys, and a page behind each one that has more to it

import { button, el } from './dom.ts';
import { buildKnob, narrow } from './knob.ts';
import { START, type Look } from './look.ts';
import type { Change } from './panel.ts';

/** an effect's main dial, and what switches it on if it has a switch */
export interface Front {
    page: string;
    name: string;
    dial: 'streak' | 'split' | Lit;
    on?: Switch;
}

type Lit =
    | 'flare'
    | 'oil'
    | 'prismFringe'
    | 'diopter'
    | 'ribs'
    | 'leak'
    | 'vignette'
    | 'amount'
    | 'halation';
type Switch =
    | 'flareOn'
    | 'oilOn'
    | 'prismOn'
    | 'diopterOn'
    | 'ribsOn'
    | 'leakOn'
    | 'vignetteOn'
    | 'grainOn'
    | 'halationOn';

export interface Pages {
    /** goes first in the menu's body */
    node: HTMLElement;
    sync(look: Look): void;
    /** back to the front page */
    front(): void;
}

/** marks what's on a page; the desktop shows it all at once */
export function onPage<T extends HTMLElement>(page: string, node: T): T {
    node.dataset.page = page;
    return node;
}

/** `keys` are pages without a dial of their own; `moved` hears when a page turns, as they're not all as tall */
export function buildPages(
    fronts: Front[],
    keys: [page: string, name: string][],
    change: Change,
    moved: () => void,
): Pages {
    let look = START;
    const back = button('', () => open(null), 'fs-back-key');
    const node = el('div', 'fs-fronts');

    /** the knob keeps up with the finger, whatever else has to be redrawn */
    const set = (part: Partial<Look>, done: boolean): void => {
        look = { ...look, ...part };
        for (const knob of knobs) knob.sync();
        change(part, done);
    };

    function open(page: string | null, name = ''): void {
        const body = node.parentElement!;
        body.classList.toggle('fs-inside', !!page);
        for (const child of body.children) {
            const pages = (child as HTMLElement).dataset.page?.split(' ');
            child.classList.toggle('fs-at', !!page && !!pages?.includes(page));
        }
        back.replaceChildren(el('i', '', '‹'), name);
        moved();
    }

    const knobs = fronts.map(({ page, name, dial, on }) => {
        const low = dial === 'vignette' ? -100 : 0;
        const now = (): number => (on && !look[on] ? 0 : look[dial]);
        const turn = (value: number, done: boolean): void => {
            if (!on) return set({ [dial]: value }, done);
            // turned right down it's off, and comes back on where it started
            const kept = value || (done ? START[dial] : 0);
            set({ [on]: value !== 0, [dial]: kept }, done);
        };
        const enter = (): void => {
            // there'd be nothing to see on its page otherwise
            if (on && !look[on]) set({ [on]: true }, true);
            open(page, name);
        };
        const knob = buildKnob(name, low, { now, turn, tap: enter });
        const value = el('b');
        const cell = el(
            'div',
            'fs-row fs-front',
            knob.node,
            value,
            el('span', '', name),
        );
        cell.tabIndex = 0;
        cell.setAttribute('role', 'slider');
        cell.setAttribute('aria-label', name);
        cell.setAttribute('aria-valuemin', String(low));
        cell.setAttribute('aria-valuemax', '100');
        cell.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') return enter();
            const by = {
                ArrowUp: 1,
                ArrowRight: 1,
                ArrowDown: -1,
                ArrowLeft: -1,
            }[e.key];
            if (!by) return;
            e.preventDefault();
            turn(Math.min(100, Math.max(low, now() + by)), true);
        });
        return {
            cell,
            sync: () => {
                const at = now();
                const text = low < 0 && at > 0 ? `+${at}` : String(at);
                knob.show(at, text);
                value.textContent = text;
                cell.setAttribute('aria-valuenow', String(at));
                cell.classList.toggle('fs-lit', at !== 0);
            },
        };
    });
    const row = el(
        'div',
        'fs-doors',
        ...keys.map(([page, name]) => button(name, () => open(page, name))),
    );
    node.append(back, row, ...knobs.map((k) => k.cell));
    row.hidden = !keys.length;
    // a wider window shows everything, so no page is left half open
    narrow.addEventListener('change', () => open(null));

    return {
        node,
        sync: (next) => {
            look = next;
            for (const knob of knobs) knob.sync();
        },
        front: () => open(null),
    };
}
