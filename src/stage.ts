// The stage: the photo as large as it will go, measured like a drawing

import { el, pen } from './dom.ts';
import type { Photo } from './photo.ts';

export interface Stage {
    node: HTMLElement;
    show(photo: Photo): void;
    draw(image: ImageData): void;
    say(text: string): void;
}

export function buildStage(): Stage {
    const canvas = el('canvas', 'fs-photo');
    canvas.setAttribute('role', 'img');
    const ctx = pen(canvas);
    const wide = el('span', 'fs-measure fs-measure-wide');
    const high = el('span', 'fs-measure fs-measure-high');
    const figure = el('figure', 'fs-figure', canvas, wide, high);
    const note = el('p', 'fs-note');
    note.setAttribute('role', 'status');
    const node = el('main', 'fs-stage', figure, note);
    let shape = 1;
    let hush = 0;

    const fit = (): void => {
        const css = getComputedStyle(node);
        const roomX =
            node.clientWidth -
            parseFloat(css.paddingLeft) -
            parseFloat(css.paddingRight);
        const roomY =
            node.clientHeight -
            parseFloat(css.paddingTop) -
            parseFloat(css.paddingBottom);
        const width = Math.max(1, Math.min(roomX, roomY * shape));
        figure.style.width = `${Math.floor(width)}px`;
        figure.style.height = `${Math.floor(width / shape)}px`;
    };
    new ResizeObserver(fit).observe(node);

    return {
        node,
        show: (photo) => {
            canvas.width = photo.stage.width;
            canvas.height = photo.stage.height;
            canvas.setAttribute('aria-label', photo.name);
            shape = photo.width / photo.height;
            wide.replaceChildren(el('b', '', `${photo.width} px`));
            high.replaceChildren(el('b', '', `${photo.height} px`));
            note.textContent = '';
            fit();
        },
        draw: (image) => ctx.putImageData(image, 0, 0),
        say: (text) => {
            note.textContent = text;
            clearTimeout(hush);
            hush = window.setTimeout(() => (note.textContent = ''), 6000);
        },
    };
}
