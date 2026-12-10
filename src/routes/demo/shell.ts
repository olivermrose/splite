import type { Files } from "./files.svelte.js";

import { normalizePath } from "./files.svelte.js";
import { highlightSource } from "./highlight.js";

export type Output = { kind: "out" | "err"; text: string } | { kind: "code"; html: string };

export interface Shell {
	files: Files;
	open: (path: string) => void;
	close: (path: string) => void;
	clear: () => void;
}

const HELP = [
	"help             list these commands",
	"ls [folder]      list files",
	"cat <file>       print a file",
	"open <file>      open a file in the editor",
	"touch <file>     create an empty file",
	"rm <file>        delete a file",
	"echo <text>      print text",
	"clear            clear the terminal",
].join("\n");

function list(files: Files, folder: string) {
	const prefix = folder ? `${folder}/` : "";
	const names = new Set<string>();

	for (const path of files.paths) {
		if (!path.startsWith(prefix)) {
			continue;
		}

		const [name, ...rest] = path.slice(prefix.length).split("/");
		names.add(rest.length > 0 ? `${name}/` : name);
	}

	return [...names].toSorted((a, b) => Number(b.endsWith("/")) - Number(a.endsWith("/")));
}

function needFile(files: Files, command: string, arg: string | undefined): Output | string {
	if (!arg) {
		return { kind: "err", text: `${command}: missing file name` };
	}

	const path = normalizePath(arg);

	if (files.isFolder(path)) {
		return { kind: "err", text: `${command}: ${path}: is a folder` };
	}

	if (!files.has(path)) {
		return { kind: "err", text: `${command}: ${path}: no such file` };
	}

	return path;
}

export function run(input: string, shell: Shell): Output[] {
	const [command = "", ...args] = input.trim().split(/\s+/);
	const { files } = shell;

	switch (command) {
		case "": {
			return [];
		}

		case "help": {
			return [{ kind: "out", text: HELP }];
		}

		case "clear": {
			shell.clear();
			return [];
		}

		case "echo": {
			return [{ kind: "out", text: args.join(" ") }];
		}

		case "ls": {
			const folder = normalizePath(args[0] ?? "").replace(/\/$/, "");

			if (folder && !files.isFolder(folder)) {
				return [{ kind: "err", text: `ls: ${folder}: no such folder` }];
			}

			return [{ kind: "out", text: list(files, folder).join("  ") }];
		}

		case "cat": {
			const path = needFile(files, command, args[0]);
			return typeof path === "string"
				? [{ kind: "code", html: highlightSource(path, files.read(path)) }]
				: [path];
		}

		case "open": {
			const path = needFile(files, command, args[0]);

			if (typeof path !== "string") {
				return [path];
			}

			shell.open(path);
			return [];
		}

		case "touch": {
			if (!args[0]) {
				return [{ kind: "err", text: "touch: missing file name" }];
			}
			const path = normalizePath(args[0]);

			if (!path || path.endsWith("/") || files.isFolder(path)) {
				return [{ kind: "err", text: `touch: ${args[0]}: is a folder` }];
			}

			if (!files.has(path)) {
				files.write(path, "");
			}
			return [];
		}

		case "rm": {
			const path = needFile(files, command, args[0]);

			if (typeof path !== "string") {
				return [path];
			}

			files.remove(path);
			shell.close(path);
			return [];
		}

		default: {
			return [
				{
					kind: "err",
					text: `${command}: command not found. Type help for a list.`,
				},
			];
		}
	}
}
