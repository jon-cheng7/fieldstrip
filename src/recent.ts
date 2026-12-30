// The Recent list: the last photos you worked on, each as you left it

import { button, el } from './dom.ts';
import type { Recent } from './work.ts';

export interface RecentList {
    node: HTMLElement;
    /** `now` is the one on show, which can't be removed */
    show(list: readonly Recent[], now: string | null): void;
}

export function buildRecent(
    open: (id: string) => void,
    forget: (id: string) => void,
): RecentList {
    const node = el('div', 'fs-recents');
    return {
        node,
        show: (list, now) =>
            node.replaceChildren(
                ...list.map(({ id, name, picture }) => {
                    const image = el('img');
                    image.src = picture;
                    image.alt = '';
                    const key = button('', () => open(id), 'fs-recent');
                    key.append(image);
                    key.title = name;
                    key.setAttribute('aria-label', name);
                    if (id === now) {
                        key.setAttribute('aria-current', 'true');
                        return el('div', 'fs-saved', key);
                    }
                    // its edits go too, so it asks first
                    const remove = button(
                        '×',
                        () => {
                            if (remove.classList.contains('fs-sure'))
                                return forget(id);
                            remove.classList.add('fs-sure');
                            remove.textContent = 'Sure?';
                        },
                        'fs-forget',
                    );
                    remove.setAttribute('aria-label', `Remove ${name}`);
                    remove.addEventListener('blur', () => {
                        remove.classList.remove('fs-sure');
                        remove.textContent = '×';
                    });
                    return el('div', 'fs-saved', key, remove);
                }),
            ),
    };
}
