// Pixel icons, one character per pixel

const ICONS = {
    logo: [
        '...####......',
        '#############',
        '#...........#',
        '#...#####...#',
        '#..##...##..#',
        '#..#..#..#..#',
        '#..##...##..#',
        '#...#####...#',
        '#...........#',
        '#############',
    ],
    open: [
        '.####......',
        '#....#####.',
        '#.........#',
        '#.#########',
        '#.#.......#',
        '##.......#.',
        '##.......#.',
        '#.......#..',
        '#########..',
    ],
    undo: [
        '...#.......',
        '..##.......',
        '.########..',
        '##########.',
        '.###.....##',
        '..##.....##',
        '...#.....##',
        '........##.',
        '...#####...',
    ],
    compare: [
        '###########',
        '#....######',
        '#....######',
        '#....######',
        '#....######',
        '#....######',
        '#....######',
        '#....######',
        '###########',
    ],
    save: [
        '....###....',
        '....###....',
        '....###....',
        '..#######..',
        '...#####...',
        '....###....',
        '#....#....#',
        '#.........#',
        '###########',
    ],
};

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, scale = 1.5): SVGSVGElement {
    const rows = ICONS[name];
    const wide = Math.max(...rows.map((row) => row.length));
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${wide} ${rows.length}`);
    svg.setAttribute('width', String(wide * scale));
    svg.setAttribute('height', String(rows.length * scale));
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute(
        'd',
        rows
            .flatMap((row, y) =>
                [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : '')),
            )
            .join(''),
    );
    svg.append(path);
    return svg;
}
