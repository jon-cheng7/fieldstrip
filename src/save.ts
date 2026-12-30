// The export panel: how big, what kind, and a file at the end

import { button, el } from './dom.ts';
import type { Size } from './frame.ts';
import { keyRow } from './keys.ts';
import { labelled, type Gamut } from './label.ts';

/** the long side of a copy for sharing, in pixels */
const SHARE = 2048;
const JPEG_QUALITY = 0.92;

type Kind = 'jpeg' | 'png';

export interface Save {
    nodes: Node[];
    /** catches up with the picture's size */
    sync(): void;
}

export function buildSave(
    /** the size is each page's */
    picture: () => Size & { pages: number; name: string },
    print: (
        long: number,
        onPart: (done: number) => void,
    ) => Promise<HTMLCanvasElement[]>,
    /** it's under way, so the panel can go */
    onStart: () => void,
    /** how it's getting on, for wherever shows once the panel has gone */
    onNews: (text: string) => void,
): Save {
    let long = Infinity;
    let kind: Kind = 'jpeg';
    let gamut: Gamut = 'wide';
    let busy = false;

    const sizes = keyRow<number>(
        'Size',
        [
            [Infinity, 'Full size'],
            [SHARE, 'For sharing'],
        ],
        (value) => {
            long = value;
            sync();
        },
    );
    const kinds = keyRow<Kind>(
        'Kind of file',
        [
            ['jpeg', 'JPEG'],
            ['png', 'PNG'],
        ],
        (value) => {
            kind = value;
            sync();
        },
    );
    const gamuts = keyRow<Gamut>(
        'Colour',
        [
            ['wide', 'Wide colour'],
            ['standard', 'Standard'],
        ],
        (value) => {
            gamut = value;
            sync();
        },
    );
    const says = el('p', 'fs-says');
    says.setAttribute('role', 'status');
    const go = button('Save', () => void save(), 'fs-btn fs-main');

    function sync(): void {
        sizes.press(long);
        kinds.press(kind);
        gamuts.press(gamut);
        if (busy) return;
        const { width, height, pages } = picture();
        const scale = Math.min(1, long / Math.max(width, height));
        says.textContent = `${pages > 1 ? `${pages} files, ` : ''}${Math.round(width * scale)} × ${Math.round(height * scale)} px`;
    }

    function tell(text: string): void {
        says.textContent = text;
        onNews(text);
    }

    async function save(): Promise<void> {
        if (busy) return;
        busy = true;
        go.disabled = true;
        const { name } = picture();
        const file = kind;
        const colours = gamut;
        onStart();
        try {
            const papers = await print(long, (done) => {
                tell(`Developing, ${Math.round(done * 100)}%`);
            });
            const blobs: Blob[] = [];
            for (const paper of papers) {
                const blob = await new Promise<Blob | null>((done) =>
                    paper.toBlob(done, `image/${file}`, JPEG_QUALITY),
                );
                // gives the memory back at once
                paper.width = paper.height = 0;
                if (!blob) throw new Error('no file');
                blobs.push(await labelled(blob, colours));
            }
            for (const [i, blob] of blobs.entries()) {
                // browsers can drop a second file sent at the same moment
                if (i) await new Promise((next) => setTimeout(next, 300));
                const link = el('a');
                link.href = URL.createObjectURL(blob);
                const page = blobs.length > 1 ? `-${i + 1}` : '';
                link.download = `${name.replace(/\.[^.]+$/, '')}-fieldstrip${page}.${file === 'jpeg' ? 'jpg' : 'png'}`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
            }
            const bytes = blobs.reduce((sum, blob) => sum + blob.size, 0);
            tell(`Saved, ${(bytes / 1e6).toFixed(1)} MB`);
        } catch {
            tell(
                long === Infinity
                    ? "That didn't save. It may be too big here, so try the sharing size."
                    : "That didn't save. Try again.",
            );
        }
        busy = false;
        go.disabled = false;
    }

    sync();
    return { nodes: [sizes.node, kinds.node, gamuts.node, says, go], sync };
}
