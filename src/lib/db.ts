const NAME = 'wordwave';
const STORES = ['kv', 'progress', 'results', 'log'] as const;
type Store = (typeof STORES)[number];

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
	opening ??= new Promise((resolve, reject) => {
		const request = indexedDB.open(NAME, 1);
		request.onupgradeneeded = () => {
			const db = request.result;
			db.createObjectStore('kv');
			db.createObjectStore('progress', { keyPath: 'w' });
			db.createObjectStore('results', { keyPath: 'id' });
			db.createObjectStore('log', { autoIncrement: true });
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
	return opening;
}

function done<T>(request: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

async function store(name: Store, mode: IDBTransactionMode) {
	return (await open()).transaction(name, mode).objectStore(name);
}

export async function getAll<T>(name: Store): Promise<T[]> {
	return done((await store(name, 'readonly')).getAll());
}

export async function put(name: Store, value: unknown, key?: IDBValidKey): Promise<void> {
	await done((await store(name, 'readwrite')).put(value, key));
}

export async function putMany(name: Store, values: unknown[]): Promise<void> {
	if (!values.length) return;
	const target = await store(name, 'readwrite');
	await Promise.all(values.map((v) => done(target.put(v))));
}

export async function get<T>(name: Store, key: IDBValidKey): Promise<T | undefined> {
	return done((await store(name, 'readonly')).get(key));
}

export async function del(name: Store, key: IDBValidKey): Promise<void> {
	await done((await store(name, 'readwrite')).delete(key));
}

export async function wipe(): Promise<void> {
	const db = await open();
	const tx = db.transaction([...STORES], 'readwrite');
	await Promise.all(STORES.map((name) => done(tx.objectStore(name).clear())));
}
