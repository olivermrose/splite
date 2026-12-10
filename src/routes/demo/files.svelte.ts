import { SvelteMap } from "svelte/reactivity";

const samples = import.meta.glob<string>("./samples/**/*", {
	query: "?raw",
	import: "default",
	eager: true,
});

export function normalizePath(path: string) {
	return path
		.trim()
		.replace(/\\/g, "/")
		.replace(/^(\.\/|\/)+/, "")
		.replace(/\/{2,}/g, "/");
}

export class Files {
	#files = new SvelteMap<string, string>();

	public constructor(initial: Record<string, string> = sampleFiles()) {
		for (const [path, text] of Object.entries(initial)) {
			this.write(path, text);
		}
	}

	public get paths() {
		return [...this.#files.keys()].toSorted();
	}

	public has(path: string) {
		return this.#files.has(normalizePath(path));
	}

	public read(path: string) {
		return this.#files.get(normalizePath(path)) ?? "";
	}

	public write(path: string, text: string) {
		this.#files.set(normalizePath(path), text.replace(/\r\n?/g, "\n"));
	}

	public remove(path: string) {
		return this.#files.delete(normalizePath(path));
	}

	public isFolder(path: string) {
		const prefix = `${normalizePath(path)}/`;
		return this.paths.some((file) => file.startsWith(prefix));
	}
}

export function sampleFiles() {
	return Object.fromEntries(
		Object.entries(samples).map(([path, text]) => [path.replace("./samples/", ""), text]),
	);
}
