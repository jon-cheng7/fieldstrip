// A panel that drops from a key in the top bar

import { el } from './dom.ts';

export interface Drop {
    node: HTMLElement;
    toggle(): void;
    /** true when it was open */
    close(): boolean;
}

/** `onOpen` runs just before it shows */
export function buildDrop(
    key: HTMLButtonElement,
    name: string,
    inside: Node[],
    onOpen: () => void,
): Drop {
    const panel = el('div', 'fs-drop', ...inside);
    panel.hidden = true;
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', name);
    const node = el('div', 'fs-dropper', key, panel);
    key.setAttribute('aria-expanded', 'false');

    const show = (open: boolean): void => {
        panel.hidden = !open;
        key.setAttribute('aria-expanded', String(open));
    };
    const close = (): boolean => {
        if (panel.hidden) return false;
        if (panel.contains(document.activeElement)) key.focus();
        show(false);
        return true;
    };
    document.addEventListener('pointerdown', (e) => {
        if (!node.contains(e.target as Node)) close();
    });
    return {
        node,
        close,
        toggle: () => {
            if (close()) return;
            onOpen();
            show(true);
        },
    };
}
