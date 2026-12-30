// The tool bar: what a drag on the photo does. A tool with options opens them beside it, and Compare has a bar of its own above.
// Phones only have Grab, and two ways to compare: pinching zooms, and a drag moves the photo

import { button, el } from './dom.ts';
import { icon, type IconName } from './icons.ts';
import { phone } from './touch.ts';

export type Tool = 'pan' | 'zoom' | 'grab';
/** the ways the zoom tool can work */
export type ZoomWay = 'scrub' | 'box';
/** the original in place of the edits, next to them, or over part of them */
export type CompareWay = 'toggle' | 'beside' | 'slide';

export interface Tools {
    node: HTMLElement;
    /** lights up the tool in hand, and the way it works */
    press(tool: Tool, way: ZoomWay): void;
    /** lights up Compare, and the way it works; null when it's off */
    compare(way: CompareWay | null): void;
    /** hides the tools, leaving Compare where it is */
    stow(on: boolean): void;
    /** puts the options away */
    close(): void;
}

const ZOOM_WAYS: [way: ZoomWay, name: string, icon: IconName][] = [
    ['scrub', 'Scrub', 'scrub'],
    ['box', 'Box', 'box'],
];
const COMPARE_WAYS: [way: CompareWay, name: string, icon: IconName][] = [
    ['toggle', 'Toggle', 'toggle'],
    ['beside', 'Side by side', 'beside'],
    ['slide', 'Slide', 'slide'],
];

function toolKey(
    name: string,
    hint: string,
    picture: IconName,
    onClick: () => void,
): HTMLButtonElement {
    const node = button('', onClick, 'fs-btn fs-tool');
    node.append(icon(picture, 2));
    node.setAttribute('aria-label', name);
    node.title = `${name} (${hint})`;
    return node;
}

/** how long the pointer can stray from a menu before it folds away, in ms */
const STRAY = 200;

/** a tool with a menu of the ways it can work, which unfolds under the pointer, or at a tap */
function withWays<T>(
    tool: HTMLButtonElement,
    label: string,
    options: [way: T, name: string, icon: IconName][],
    pick: (way: T) => void,
): {
    node: HTMLElement;
    isOpen(): boolean;
    /** it stays open under the pointer either way */
    open(on: boolean): void;
    shut(): void;
    press(way: T): void;
    /** takes one of the ways away, or puts it back */
    hide(way: T, on: boolean): void;
} {
    let hovered = false;
    let leaving = 0;
    const ways = options.map(([way, name, picture]) => {
        const node = button(
            '',
            () => {
                open(false);
                pick(way);
            },
            'fs-btn fs-way',
        );
        node.append(icon(picture, 2), name);
        return { way, node };
    });
    const menu = el('div', 'fs-ways', ...ways.map((w) => w.node));
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', label);
    const open = (on: boolean): void => {
        menu.hidden = !on && !hovered;
        tool.setAttribute('aria-expanded', String(!menu.hidden));
    };
    const shut = (): void => {
        clearTimeout(leaving);
        hovered = false;
        open(false);
    };
    shut();
    tool.classList.add('fs-more');
    const node = el('div', 'fs-item', tool, menu);
    node.addEventListener('pointerenter', (e) => {
        // a tap opens it by itself, and a drag is only passing
        if (e.pointerType === 'touch' || e.buttons) return;
        clearTimeout(leaving);
        hovered = true;
        open(true);
    });
    node.addEventListener('pointerleave', (e) => {
        if (e.pointerType === 'touch') return;
        clearTimeout(leaving);
        leaving = window.setTimeout(shut, STRAY);
    });
    return {
        node,
        isOpen: () => !menu.hidden,
        open,
        shut,
        press: (way) => {
            for (const w of ways)
                w.node.setAttribute('aria-pressed', String(w.way === way));
        },
        hide: (way, on) => {
            for (const w of ways) if (w.way === way) w.node.hidden = on;
        },
    };
}

export function buildTools(
    pick: (tool: Tool) => void,
    pickWay: (way: ZoomWay) => void,
    pickCompare: (way: CompareWay | null) => void,
): Tools {
    /** off, or the way it's working */
    let comparing: CompareWay | null = null;
    /** the way it starts with */
    let last: CompareWay = 'toggle';
    const close = (): void => {
        zooms.shut();
        compares.shut();
    };
    const pan = toolKey('Pan', 'hold Space', 'hand', () => {
        close();
        pick('pan');
    });
    const zoom = toolKey('Zoom', 'hold Z', 'loupe', () => {
        compares.shut();
        zooms.open(!zooms.isOpen());
        pick('zoom');
    });
    const zooms = withWays(zoom, 'Ways to zoom', ZOOM_WAYS, pickWay);
    const grab = toolKey('Grab', 'hold G', 'grab', () => {
        close();
        // without Pan beside it, it's put down by pressing it again
        const held = grab.getAttribute('aria-pressed') === 'true';
        pick(phone.matches && held ? 'pan' : 'grab');
    });
    const compare = toolKey('Compare', 'hold \\', 'compare', () => {
        const on = !comparing;
        zooms.shut();
        compares.open(on);
        pickCompare(on ? last : null);
    });
    compare.setAttribute('aria-pressed', 'false');
    const compares = withWays(
        compare,
        'Ways to compare',
        COMPARE_WAYS,
        (way) => {
            last = way;
            pickCompare(way);
        },
    );
    compares.press(last);

    const suit = (): void => {
        pan.hidden = zooms.node.hidden = phone.matches;
        compares.hide('beside', phone.matches);
    };
    phone.addEventListener('change', suit);
    suit();

    const bar = el('div', 'fs-tools', pan, zooms.node, grab);
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Tools');
    bar.setAttribute('aria-orientation', 'vertical');
    const node = el(
        'div',
        'fs-rail',
        el('div', 'fs-tools', compares.node),
        bar,
    );
    return {
        node,
        press: (tool, way) => {
            pan.setAttribute('aria-pressed', String(tool === 'pan'));
            zoom.setAttribute('aria-pressed', String(tool === 'zoom'));
            grab.setAttribute('aria-pressed', String(tool === 'grab'));
            zooms.press(way);
        },
        compare: (way) => {
            comparing = way;
            compare.setAttribute('aria-pressed', String(way !== null));
            compares.press(way ?? last);
        },
        stow: (on) => {
            close();
            bar.classList.toggle('fs-stowed', on);
        },
        close,
    };
}
