// Rows of keys to choose from

import { button, el } from './dom.ts';

/** a row of keys where one is always pressed in */
export function keyRow<T>(
    name: string,
    options: [T, string][],
    pick: (value: T) => void,
): { node: HTMLElement; press(value: T): void } {
    const keys = options.map(([value, text]) => ({
        value,
        node: button(text, () => pick(value), 'fs-btn fs-key'),
    }));
    const node = el('div', 'fs-keys', ...keys.map((k) => k.node));
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', name);
    return {
        node,
        press: (value) => {
            for (const k of keys)
                k.node.setAttribute('aria-pressed', String(k.value === value));
        },
    };
}
