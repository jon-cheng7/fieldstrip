// The tool bar: what a drag on the photo does. A tool with options opens them beside it

import { button, el } from './dom.ts';
import { icon, type IconName } from './icons.ts';

export type Tool = 'pan' | 'zoom';
/** the ways the zoom tool can work */
export type ZoomWay = 'scrub' | 'box';

export interface Tools {
    node: HTMLElement;
    /** lights up the tool in hand, and the way it works */
    press(tool: Tool, way: ZoomWay): void;
    /** puts the options away */
    close(): void;
}

const ZOOM_WAYS: [way: ZoomWay, name: string, icon: IconName][] = [
    ['scrub', 'Scrub', 'scrub'],
    ['box', 'Box', 'box'],
];

function toolKey(
    name: string,
    held: string,
    picture: IconName,
    onClick: () => void,
): HTMLButtonElement {
    const node = button('', onClick, 'fs-btn fs-tool');
    node.append(icon(picture, 2));
    node.setAttribute('aria-label', name);
    node.title = `${name} (hold ${held})`;
    return node;
}

export function buildTools(
    pick: (tool: Tool) => void,
    pickWay: (way: ZoomWay) => void,
): Tools {
    const open = (on: boolean): void => {
        menu.hidden = !on;
        zoom.setAttribute('aria-expanded', String(on));
    };
    const pan = toolKey('Pan', 'Space', 'hand', () => {
        open(false);
        pick('pan');
    });
    const zoom = toolKey('Zoom', 'Z', 'loupe', () => {
        open(Boolean(menu.hidden));
        pick('zoom');
    });
    zoom.classList.add('fs-more');

    const ways = ZOOM_WAYS.map(([way, name, picture]) => {
        const node = button(
            '',
            () => {
                open(false);
                pickWay(way);
            },
            'fs-btn fs-way',
        );
        node.append(icon(picture, 2), name);
        return { way, node };
    });
    const menu = el('div', 'fs-ways', ...ways.map((w) => w.node));
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', 'Ways to zoom');
    open(false);

    const node = el('div', 'fs-tools', pan, el('div', 'fs-item', zoom, menu));
    node.setAttribute('role', 'toolbar');
    node.setAttribute('aria-label', 'Tools');
    node.setAttribute('aria-orientation', 'vertical');
    return {
        node,
        press: (tool, way) => {
            pan.setAttribute('aria-pressed', String(tool === 'pan'));
            zoom.setAttribute('aria-pressed', String(tool === 'zoom'));
            for (const w of ways)
                w.node.setAttribute('aria-pressed', String(w.way === way));
        },
        close: () => open(false),
    };
}
