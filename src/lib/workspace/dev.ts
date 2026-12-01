export const DEV: boolean = import.meta.env?.DEV ?? true;

const warned = new Set<string>();

/**
 * Logs a warning about likely misuse, once per distinct message, in development
 * only.
 */
export function warnOnce(message: string) {
	if (!DEV || warned.has(message)) {
		return;
	}

	warned.add(message);
	console.warn(message);
}

export function resetWarnOnceForTest() {
	warned.clear();
}
