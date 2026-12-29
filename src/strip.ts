// The styles: your photo in every one, side by side

import { el, pen } from './dom.ts';
import { framed, type Frame } from './frame.ts';
import { GRADE } from './grade.ts';
import type { Look } from './look.ts';
import type { Photo } from './photo.ts';
import { paint } from './preview.ts';
import { splitUp } from './split.ts';
import { streaked } from './streak.ts';
import { STYLES } from './styles.ts';

/** a thumbnail's long side */
const LONG = 160;
/** how long a thumbnail takes to melt into its new self, and how far each trails the last, in ms */
const MELT = 280;
const TRAIL = 20;

/** the settings a thumbnail shows; the rest leave it as it was */
const seen = (look: Look, frame: Frame): string =>
    JSON.stringify([
        look.exposure,
        look.midtones,
        look.contrast,
        look.clarity,
        look.dehaze,
        look.highlights,
        look.shadows,
        look.warmth,
        look.saturation,
        look.swatches,
        look.split,
        look.splitWay,
        look.streak,
        look.way,
        look.still,
        look.feather,
        look.invert,
        ...GRADE.map((dial) => look[dial]),
        frame,
    ]);

export interface Strip {
    node: HTMLElement;
    sync(look: Look): void;
    draw(photo: Photo, look: Look, frame: Frame): void;
}

export function buildStrip(pick: (style: string) => void): Strip {
    const cards = STYLES.map((style) => {
        const canvas = el('canvas');
        const was = el('canvas', 'fs-was');
        const node = el(
            'button',
            'fs-card',
            canvas,
            was,
            el('span', '', style.name),
        );
        node.type = 'button';
        node.addEventListener('click', () => pick(style.id));
        return {
            id: style.id,
            node,
            canvas,
            ctx: pen(canvas),
            /** the thumbnail before this one, on top while it fades */
            was,
            wasCtx: pen(was),
        };
    });
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let drawn: { photo: Photo; as: string } | null = null;

    const node = el('nav', 'fs-cards', ...cards.map((card) => card.node));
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
        draw: (photo, look, frame) => {
            const as = seen(look, frame);
            if (drawn?.photo === photo && drawn.as === as) return;
            const melts = drawn !== null && !calm.matches;
            drawn = { photo, as };
            const { width, height, from, turn } = framed(photo, frame);
            const small = LONG / Math.max(width, height);
            const shrunk = photo.thumb.width / photo.width;
            const [a, b, c, d] = turn;
            const side = Math.max(width, height) * shrunk;
            const thumb = splitUp(
                streaked(photo.thumb, look, turn, side),
                look,
                turn,
                side,
            );
            const flat = el('canvas');
            flat.width = photo.thumb.width;
            flat.height = photo.thumb.height;
            const flatCtx = pen(flat);
            for (const [i, card] of cards.entries()) {
                const { image } = paint(
                    thumb,
                    photo.levels,
                    {
                        ...look,
                        style: card.id,
                        shift: 0,
                        strength: 100,
                    },
                    photo.stage,
                );
                flatCtx.putImageData(image, 0, 0);
                if (melts) {
                    card.was.width = card.canvas.width;
                    card.was.height = card.canvas.height;
                    card.wasCtx.drawImage(card.canvas, 0, 0);
                    for (const old of card.was.getAnimations()) old.cancel();
                    card.was.animate([{ opacity: 1 }, { opacity: 0 }], {
                        duration: MELT,
                        delay: i * TRAIL,
                        easing: 'ease-out',
                        fill: 'backwards',
                    });
                }
                card.canvas.width = Math.max(1, Math.round(width * small));
                card.canvas.height = Math.max(1, Math.round(height * small));
                // the framing run backwards, from photo to picture
                card.ctx.setTransform(
                    (a * small) / shrunk,
                    (c * small) / shrunk,
                    (b * small) / shrunk,
                    (d * small) / shrunk,
                    -(a * from[0] + b * from[1]) * small,
                    -(c * from[0] + d * from[1]) * small,
                );
                card.ctx.drawImage(flat, 0, 0);
            }
        },
    };
}
