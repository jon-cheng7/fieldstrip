// The last photos you worked on, each with its history, kept in the browser. The newest comes back by itself after a refresh

import { apart, type Print } from './alike.ts';
import { WHOLE, type Frame } from './frame.ts';
import { UNDATED } from './stamp.ts';
import type { Step } from './history.ts';
import { mended, START } from './look.ts';
import { pictures, picturesIn, type Grey } from './masks.ts';

export interface Work {
    /** what it's known by, from idOf() */
    id: string;
    /** every file in the photo's pool, in order */
    files: File[];
    steps: readonly Step[];
    /** the step stood on */
    at: number;
}

/** a photo in the Recent list */
export interface Recent {
    id: string;
    name: string;
    /** a small picture of it, as it was left */
    picture: string;
    /** for spotting others like it; a trichrome has none */
    print: Print | null;
}

interface KeptEdits {
    steps: Step[];
    at: number;
    /** what the alpha masks are made of, by name */
    pictures?: Map<string, Grey>;
}

/** how many photos are kept, and then fewer and fewer if the browser hasn't the room */
const ROOMS = [20, 10, 5, 1];

const STORE = 'work';
const LIST = 'recent';
/** the files and the edits are kept apart, so a big photo is only written once */
const filesOf = (id: string): string => `files ${id}`;
const editsOf = (id: string): string => `edits ${id}`;
let ready: Promise<IDBDatabase> | null = null;

/** knows a photo by what's in it, so its name and folder can change */
export async function idOf(files: File[]): Promise<string> {
    const each = await Promise.all(
        files.map(async (file) => {
            // browsers only do these sums on a secure page
            if (!globalThis.crypto?.subtle)
                return `${file.name} ${file.size} ${file.lastModified}`;
            const sum = await crypto.subtle.digest(
                'SHA-256',
                await file.arrayBuffer(),
            );
            return Array.from(new Uint8Array(sum), (byte) =>
                byte.toString(16).padStart(2, '0'),
            ).join('');
        }),
    );
    return each.sort().join('+');
}

const opened = (): Promise<IDBDatabase> =>
    (ready ??= new Promise((resolve, reject) => {
        const asked = indexedDB.open('fieldstrip', 1);
        asked.onupgradeneeded = () => asked.result.createObjectStore(STORE);
        asked.onsuccess = () => resolve(asked.result);
        asked.onerror = () => reject(asked.error);
    }));

async function read<T>(key: string): Promise<T | undefined> {
    const db = await opened();
    return new Promise((resolve, reject) => {
        const asked: IDBRequest<T | undefined> = db
            .transaction(STORE)
            .objectStore(STORE)
            .get(key);
        asked.onsuccess = () => resolve(asked.result);
        asked.onerror = () => reject(asked.error);
    });
}

/** changes the list and whatever goes with it, all or nothing */
async function relist(
    turn: (list: Recent[], store: IDBObjectStore) => Recent[],
): Promise<void> {
    const db = await opened();
    await new Promise<void>((resolve, reject) => {
        const deal = db.transaction(STORE, 'readwrite');
        deal.oncomplete = () => resolve();
        deal.onabort = () => reject(deal.error);
        const store = deal.objectStore(STORE);
        const asked: IDBRequest<Recent[] | undefined> = store.get(LIST);
        asked.onsuccess = () => {
            const was = asked.result ?? [];
            const now = turn(was, store);
            for (const { id } of was) {
                if (now.some((kept) => kept.id === id)) continue;
                store.delete(filesOf(id));
                store.delete(editsOf(id));
            }
            store.put(now, LIST);
        };
    });
}

/** newest first */
export const recents = async (): Promise<Recent[]> =>
    (await read<Recent[]>(LIST)) ?? [];

/** puts it at the top of the list; throws when the browser has no room for it, or won't keep anything */
export async function keepWork(
    { id, files, steps, at }: Work,
    about: Omit<Recent, 'id'>,
): Promise<void> {
    const edits: KeptEdits = {
        steps: [...steps],
        at,
        pictures: picturesIn(steps.map(({ edit }) => edit.look)),
    };
    for (const [i, room] of ROOMS.entries())
        try {
            await relist((list, store) => {
                const asked: IDBRequest<File[] | undefined> = store.get(
                    filesOf(id),
                );
                asked.onsuccess = () => {
                    // a trichrome's slots can add more
                    if (asked.result?.length !== files.length)
                        store.put(files, filesOf(id));
                };
                store.put(edits, editsOf(id));
                // from when only one was kept
                store.delete('photo');
                store.delete('edits');
                return [
                    { id, ...about },
                    ...list.filter((other) => other.id !== id),
                ].slice(0, room);
            });
            return;
        } catch (error) {
            const full =
                error instanceof DOMException &&
                error.name === 'QuotaExceededError';
            if (!full || i === ROOMS.length - 1) throw error;
        }
}

export const forgetWork = (id: string): Promise<void> =>
    relist((list) => list.filter((other) => other.id !== id));

const whole = (
    id: string,
    files: File[] | undefined,
    edits: KeptEdits | undefined,
): Work | null => {
    if (!files?.length || !edits?.steps[edits.at]) return null;
    for (const [name, picture] of edits.pictures ?? [])
        pictures.set(name, picture);
    return {
        id,
        files,
        steps: edits.steps.map((s) => ({
            ...s,
            edit: {
                look: mended(s.edit.look),
                frame: {
                    ...WHOLE,
                    ...s.edit.frame,
                    stamp: { ...UNDATED, ...s.edit.frame.stamp },
                },
            },
        })),
        at: edits.at,
    };
};

/** null when it isn't kept */
export async function workOf(id: string): Promise<Work | null> {
    const [files, edits] = await Promise.all([
        read<File[]>(filesOf(id)),
        read<KeptEdits>(editsOf(id)),
    ]);
    return whole(id, files, edits);
}

/** null when there is nothing to bring back */
export async function lastWork(): Promise<Work | null> {
    const [last] = await recents();
    if (last) return workOf(last.id);
    // from when only one was kept
    const [photo, edits] = await Promise.all([
        read<{ file: File | null; more?: File[] }>('photo'),
        read<KeptEdits>('edits'),
    ]);
    if (!photo?.file) return null;
    const files = [photo.file, ...(photo.more ?? [])];
    return whole(await idOf(files), files, edits);
}

const undated = (frame: Frame): Frame => ({
    ...frame,
    stamp: { ...frame.stamp, day: null },
});

/** a new photo's history, with the edits of the recent one most like it an undo away; null when none is */
export async function lent(id: string, print: Print): Promise<Work | null> {
    const near = (await recents())
        .map((recent) => ({
            recent,
            off: recent.print && apart(recent.print, print),
        }))
        .filter(({ off }) => off !== null)
        .sort((a, b) => a.off! - b.off!);
    const fresh = { look: { ...START }, frame: WHOLE };
    for (const { recent } of near) {
        const work = await workOf(recent.id);
        const edit = work?.steps[work.at]!.edit;
        // one with no edits has none to lend
        if (!edit || JSON.stringify(edit) === JSON.stringify(fresh)) continue;
        return {
            id,
            files: [],
            steps: [
                {
                    // a date picked for that one isn't this one's
                    edit: { look: edit.look, frame: undated(edit.frame) },
                    name: 'Edits from',
                    value: recent.name,
                },
                { edit: fresh, name: 'Opened', value: '' },
            ],
            at: 1,
        };
    }
    return null;
}

/** the same work with its photo fresh again, and every edit it had an undo away */
export function afresh(work: Work): Work {
    const edit = {
        look: { ...START },
        frame: { ...WHOLE, mix: work.steps[0]!.edit.frame.mix },
    };
    const now = work.steps[work.at]!.edit;
    if (JSON.stringify(now) === JSON.stringify(edit)) return work;
    return {
        ...work,
        steps: [
            ...work.steps.slice(0, work.at + 1),
            { edit, name: 'Opened', value: 'again' },
        ],
        at: work.at + 1,
    };
}
