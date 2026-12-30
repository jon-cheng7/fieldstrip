// The export panel: how big, what kind, and a file at the end

import { button, el } from './dom.ts';
import type { Size } from './frame.ts';
import { keyRow } from './keys.ts';
import { labelled, type Gamut } from './label.ts';
import { longestOf } from './room.ts';
import { isApple } from './touch.ts';

/** the long side of a copy for sharing, in pixels */
const SHARE = 2048;
const JPEG_QUALITY = 0.92;

type Kind = 'jpeg' | 'png';

export interface Save {
    nodes: Node[];
    /** catches up with the picture's size */
    sync(): void;
}

function download(files: File[]): void {
    files.forEach((file, i) =>
        // browsers can drop a second file sent at the same moment
        setTimeout(() => {
            const link = el('a');
            link.href = URL.createObjectURL(file);
            link.download = file.name;
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
        }, i * 300),
    );
}

/** an iPhone only puts a photo in Photos from its share sheet, and a download goes elsewhere */
const goesByShare = (files: File[]): boolean =>
    isApple() && !!navigator.canShare?.({ files });

/** false when the sheet was put away without using it */
async function share(files: File[]): Promise<boolean> {
    try {
        await navigator.share({ files });
    } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError')
            return false;
        download(files);
    }
    return true;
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
    /** it's ready, but the phone wants another tap before it will share it */
    onReady: (files: number, share: () => Promise<boolean>) => void,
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
        const most = Math.min(long, longestOf({ width, height }));
        const scale = Math.min(1, most / Math.max(width, height));
        const isCut = most < long;
        says.textContent = `${pages > 1 ? `${pages} files, ` : ''}${Math.round(width * scale)} × ${Math.round(height * scale)} px${isCut ? ', the most that fits here' : ''}`;
    }

    function tell(text: string): void {
        says.textContent = text;
        onNews(text);
    }

    async function save(): Promise<void> {
        if (busy) return;
        busy = true;
        go.disabled = true;
        const { name, width, height } = picture();
        const most = Math.min(long, longestOf({ width, height }));
        const file = kind;
        const colours = gamut;
        onStart();
        try {
            const papers = await print(most, (done) => {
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
            const files = blobs.map((blob, i) => {
                const page = blobs.length > 1 ? `-${i + 1}` : '';
                return new File(
                    [blob],
                    `${name.replace(/\.[^.]+$/, '')}-fieldstrip${page}.${file === 'jpeg' ? 'jpg' : 'png'}`,
                    { type: `image/${file}` },
                );
            });
            const bytes = blobs.reduce((sum, blob) => sum + blob.size, 0);
            const size = `${(bytes / 1e6).toFixed(1)} MB`;
            if (goesByShare(files)) {
                tell('');
                says.textContent = `Ready, ${size}`;
                onReady(files.length, () => share(files));
            } else {
                download(files);
                tell(`Saved, ${size}`);
            }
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
