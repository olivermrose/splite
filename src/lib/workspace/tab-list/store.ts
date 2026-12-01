export interface TabListStore<V> {
	get: (tabsetId: string) => V | undefined;
	// The returned release clears the value on a microtask, unless the tabset is retained again first
	retain: (tabsetId: string) => () => void;
	set: (tabsetId: string, value: V | undefined) => void;
	subscribe: (tabsetId: string, listener: (value: V | undefined) => void) => () => void;
}

interface CaughtError {
	error: unknown;
}

/**
 * Values measured from each tabset's tab list (e.g. free space), with
 * per-tabset subscriptions notified synchronously. Ids come from the model, so
 * they're Map keys (an id like "constructor" isn't an object property).
 */
export function createTabListStore<V>(): TabListStore<V> {
	const values = new Map<string, V>();
	const listeners = new Map<string, Set<(value: V | undefined) => void>>();
	const retainCounts = new Map<string, number>();

	function set(tabsetId: string, value: V | undefined) {
		if (values.get(tabsetId) === value) {
			return;
		}

		if (value === undefined) {
			values.delete(tabsetId);
		} else {
			values.set(tabsetId, value);
		}

		const tabsetListeners = listeners.get(tabsetId);
		if (!tabsetListeners) return;

		let caught: CaughtError | undefined;

		for (const listener of Array.from(tabsetListeners)) {
			try {
				listener(value);
			} catch (error) {
				caught ??= { error };
			}
		}

		if (caught) {
			throw caught.error;
		}
	}

	return {
		get: (tabsetId) => values.get(tabsetId),
		retain: (tabsetId) => {
			retainCounts.set(tabsetId, (retainCounts.get(tabsetId) ?? 0) + 1);

			return () => {
				retainCounts.set(tabsetId, retainCounts.get(tabsetId)! - 1);

				queueMicrotask(() => {
					if (!retainCounts.get(tabsetId)) {
						retainCounts.delete(tabsetId);
						set(tabsetId, undefined);
					}
				});
			};
		},
		set,
		subscribe: (tabsetId, listener) => {
			let tabsetListeners = listeners.get(tabsetId);

			if (!tabsetListeners) {
				tabsetListeners = new Set();
				listeners.set(tabsetId, tabsetListeners);
			}

			tabsetListeners.add(listener);

			return () => {
				tabsetListeners.delete(listener);

				if (tabsetListeners.size === 0 && listeners.get(tabsetId) === tabsetListeners) {
					listeners.delete(tabsetId);
				}
			};
		},
	};
}
