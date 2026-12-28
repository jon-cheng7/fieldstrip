// The strip: your photo in every style, one tap each

import { el, pen } from './dom.ts';
import type { Look } from './look.ts';
import type { Photo } from './photo.ts';
import { paint } from './preview.ts';
import { STYLES } from './styles.ts';

export interface Strip {
    node: HTMLElement;
    sync(look: Look): void;
    draw(photo: Photo, look: Look): void;
}

export function buildStrip(
    pick: (style: string) => void,
    className: string,
): Strip {
    const cards = STYLES.map((style) => {
        const canvas = el('canvas');
        const node = el(
            'button',
            'fs-card',
            canvas,
            el('span', '', style.name),
        );
        node.type = 'button';
        node.addEventListener('click', () => pick(style.id));
        return { id: style.id, node, canvas, ctx: pen(canvas) };
    });
    const node = el('nav', className, ...cards.map((card) => card.node));
    node.setAttribute('aria-label', 'Styles');

    return {
        node,
        sync: (look) => {
            for (const card of cards)
                card.node.setAttribute(
                    'aria-pressed',
                    String(card.id === look.style),
                );
        },
        draw: (photo, look) => {
            for (const card of cards) {
                const { image } = paint(
                    photo.thumb,
                    photo.levels,
                    { ...look, style: card.id, shift: 0, strength: 100 },
                    false,
                );
                card.canvas.width = image.width;
                card.canvas.height = image.height;
                card.ctx.putImageData(image, 0, 0);
            }
        },
    };
}
