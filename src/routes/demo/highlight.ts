import { language as bash, tokenize as bashTokens } from "@twinkleplop/bash";
import { language as css, tokenize as cssTokens } from "@twinkleplop/css";
import { language as javascript, tokenize as javascriptTokens } from "@twinkleplop/javascript";
import { language as json, tokenize as jsonTokens } from "@twinkleplop/json";
import { language as markdown } from "@twinkleplop/markdown";
import twinkleplop from "@twinkleplop/markdown-it";
import { language as svelte, tokenize as svelteTokens } from "@twinkleplop/svelte";
import { language as typescript, tokenize as typescriptTokens } from "@twinkleplop/typescript";
import { createMarkdownExit } from "markdown-exit";

type Highlight = (code: string) => string;

const fenceTokens = {
	ts: typescriptTokens(),
	js: javascriptTokens(),
	svelte: svelteTokens(),
	sh: bashTokens(),
	json: jsonTokens(),
	css: cssTokens(),
};

const md = markdown({
	languages: {
		...fenceTokens,
		typescript: fenceTokens.ts,
		javascript: fenceTokens.js,
		bash: fenceTokens.sh,
		shell: fenceTokens.sh,
	},
});

const shell = bash();

const byExtension: Record<string, Highlight> = {
	md,
	markdown: md,
	ts: typescript(),
	js: javascript(),
	svelte: svelte(),
	sh: shell,
	json: json(),
	css: css(),
};

const renderer = createMarkdownExit({ linkify: true, typographer: true }).use(twinkleplop, {
	languages: {
		ts: byExtension.ts,
		typescript: "ts",
		js: byExtension.js,
		javascript: "js",
		svelte: byExtension.svelte,
		sh: byExtension.sh,
		bash: "sh",
		shell: "sh",
		json: byExtension.json,
		css: byExtension.css,
		md: byExtension.md,
		markdown: "md",
	},
	on_unknown_language: "plain",
	inline: "tailing-curly-colon",
});

// The theme only colors tokens inside `.twinkleplop`, which inline code doesn't carry.
const inlineCode = renderer.renderer.rules.code_inline;

function mark(html: string) {
	return html.replace('class="twinkleplop-inline', 'class="twinkleplop twinkleplop-inline');
}

if (inlineCode) {
	renderer.renderer.rules.code_inline = (...args) => {
		const html = inlineCode(...args);
		return typeof html === "string" ? mark(html) : html.then(mark);
	};
}

function escape(text: string) {
	return text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
}

function extension(path: string) {
	const name = path.split("/").at(-1) ?? "";
	return name.includes(".") ? (name.split(".").at(-1)?.toLowerCase() ?? "") : "";
}

export function isMarkdown(path: string) {
	return byExtension[extension(path)] === md;
}

export function highlightSource(path: string, text: string) {
	const highlight = byExtension[extension(path)];

	return highlight
		? highlight(text)
		: `<pre class="twinkleplop"><code>${escape(text)}</code></pre>`;
}

export function highlightCommand(command: string) {
	return shell(command, { structure: "inline" });
}

export type Rendered = { ok: true; html: string } | { ok: false; error: string };

export function renderPreview(path: string, text: string): Rendered {
	try {
		return {
			ok: true,
			html: isMarkdown(path) ? renderer.render(text, { path }) : highlightSource(path, text),
		};
	} catch (error) {
		return { ok: false, error: error instanceof Error ? error.message : String(error) };
	}
}
