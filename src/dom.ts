// Small helpers for building the page

export function el<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className = '',
    ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
}

export function button(
    text: string,
    onClick: () => void,
    className = 'fs-btn',
): HTMLButtonElement {
    const node = el('button', className, text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
}

/** a small × that goes beside a button, to undo what it did */
export function clearKey(name: string, onClick: () => void): HTMLButtonElement {
    const node = button('×', onClick, 'fs-btn fs-clear');
    node.setAttribute('aria-label', name);
    node.title = name;
    return node;
}

/** a canvas's 2d context, which every browser we run in has */
export function pen(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('no 2d canvas');
    return ctx;
}
