// The settings of the mask in hand: how soft it is, what picture it uses, and turning its layer inside out

import { button, el } from './dom.ts';
import type { Hand } from './hand.ts';
import { LIGHT } from './layers.ts';
import type { Bit } from './slide.ts';

/** `feather` is its slider, whichever kind the menu has. `open` asks for a picture to mask with */
export function buildMasker(hand: Hand, feather: Bit, open: () => void): Bit {
    const invert = button('Invert', hand.invert, 'fs-btn fs-key fs-skin');
    const light = button(
        'Photo’s light',
        () => hand.reshape({ map: LIGHT }, true),
        'fs-btn fs-key',
    );
    const picture = button('Picture…', open, 'fs-btn fs-key');
    const from = el('div', 'fs-keys', light, picture);
    return {
        node: el(
            'div',
            'fs-tool-box fs-masker',
            el('div', 'fs-tool-head', el('h3', '', 'Mask'), invert),
            feather.node,
            from,
        ),
        sync: () => {
            const layer = hand.layer();
            const shape = hand.shape();
            invert.setAttribute('aria-pressed', String(!!layer?.invert));
            const alpha = shape?.kind === 'alpha';
            from.hidden = !alpha;
            feather.node.hidden = alpha;
            // a linear is as soft as its two lines are far apart
            feather.node.classList.toggle('fs-gone', shape?.kind === 'linear');
            feather.sync();
            light.setAttribute('aria-pressed', String(shape?.map === LIGHT));
            picture.setAttribute('aria-pressed', String(shape?.map !== LIGHT));
        },
    };
}
