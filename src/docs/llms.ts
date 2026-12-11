import type { Collection, Section } from "#docs/sections.ts";

import { collections } from "#docs/sections.ts";

const sources = import.meta.glob<string>("/**/{docs,api}/**/+page.svx", {
	eager: true,
	query: "?raw",
	import: "default",
});

export interface Page extends Section {
	readonly description: string;
	readonly path: string;
	readonly markdown: string;
}

const COLLECTION_TITLES: Readonly<Record<Collection, string>> = {
	docs: "Documentation",
	api: "Reference",
};

function sourceOf(section: Section): string {
	const entry = Object.entries(sources).find(([path]) => {
		const parts = path.split("/");
		return parts.at(-3) === section.collection && parts.at(-2) === section.slug;
	});

	if (!entry) {
		throw new Error(`Missing source for /${section.collection}/${section.slug}`);
	}

	return entry[1].replaceAll("\r\n", "\n");
}

function splitFrontmatter(source: string): { description: string; body: string } {
	const match = /^---\n([\s\S]*?)\n---\n/.exec(source);

	if (!match) {
		return { description: "", body: source };
	}

	const description = /^description:\s*(.*)$/m.exec(match[1])?.[1]?.trim() ?? "";

	return { description, body: source.slice(match[0].length) };
}

// The pages are mdsvex, so prose can hold Svelte imports, components, and `:::note`
// directives that mean nothing to a plain Markdown reader. Code fences are left alone
// because their Svelte is example code.
function toMarkdown(body: string): string {
	const out: string[] = [];
	let fenced = false;
	let note: string | undefined;

	for (const line of body.split("\n")) {
		if (/^\s*```/.test(line)) {
			fenced = !fenced;
		}

		if (fenced || /^\s*```/.test(line)) {
			out.push(line);
			continue;
		}

		if (/^import\s.+\sfrom\s/.test(line) || /^<[A-Z][\w.]*(\s[^>]*)?\/>\s*$/.test(line)) {
			continue;
		}

		const open = /^:::(\w+)(?:\[(.*)\])?\s*$/.exec(line);

		if (open) {
			const kind = open[1].charAt(0).toUpperCase() + open[1].slice(1);
			note = open[2] ? `${kind}: ${open[2]}` : kind;
			out.push(`> **${note}**`, ">");
			continue;
		}

		if (note !== undefined && /^:::\s*$/.test(line)) {
			note = undefined;
			continue;
		}

		out.push(note === undefined ? line : `> ${line}`.trimEnd());
	}

	return out
		.join("\n")
		.replaceAll(/\n{3,}/g, "\n\n")
		.trim();
}

function load(section: Section): Page {
	const { description, body } = splitFrontmatter(sourceOf(section));

	return {
		...section,
		description,
		path: `/${section.collection}/${section.slug}.md`,
		markdown: toMarkdown(body),
	};
}

export const pages: Readonly<Record<Collection, readonly Page[]>> = {
	docs: collections.docs.map(load),
	api: collections.api.map(load),
};

export function findPage(collection: string, slug: string): Page | undefined {
	if (collection !== "docs" && collection !== "api") {
		return undefined;
	}

	return pages[collection].find((page) => page.slug === slug);
}

export function pageMarkdown(page: Page): string {
	const lead = page.description ? `\n\n${page.description}` : "";

	return `# ${page.title}${lead}\n\n${page.markdown}\n`;
}

const HEADER = `# splite

> splite is a headless Svelte 5 component library for dockable, tabbed workspace layouts, like the panes of a code editor or design tool. It renders a layout of splits, groups, and tabs that users can resize, drag and drop, collapse, maximize, float above the layout, and pop out into separate browser windows, with keyboard shortcuts and screen reader announcements. It is built on ui-sdk.

Things to know before you write code with splite:

- splite needs Svelte 5. Use runes and snippets, not slots or \`export let\`.
- The library is headless. It renders plain elements with \`data-*\` attributes and inline layout styles only. It has no colors, borders, or icons, so style it with your own CSS or the \`classes\` prop, and pass your icons with snippets.
- The layout is a plain, serializable object (\`tabs\` and a \`root\` tree of splits and stacks). Make it with \`createLayout\`, \`split\`, and \`stack\`. The operations are pure: each one returns a new layout and does not change the layout that you give it.
- Keep tab data small and serializable, such as an id or a path, because it is saved with the layout.
- In the docs, a "group" is a \`StackNode\` in the layout types.
- splite is in early development, and its API can change.`;

function linkLine(page: Page): string {
	return `- [${page.title}](${page.path}): ${page.description}`;
}

function docBlock(page: Page): string {
	return `<doc title="${page.title}" path="${page.path}">\n${pageMarkdown(page)}</doc>\n`;
}

function renderCollection(collection: Collection, render: (page: Page) => string): string {
	const body = pages[collection].map(render).join("\n");

	return `## ${COLLECTION_TITLES[collection]}\n\n${body}`;
}

export function llmsTxt(): string {
	return [
		HEADER,
		renderCollection("docs", linkLine),
		renderCollection("api", linkLine),
		"## Optional\n\n- [llms-full.txt](/llms-full.txt): The full text of every page above in one file.\n- [Source code](https://github.com/olivermrose/splite): The GitHub repository.",
	]
		.join("\n\n")
		.concat("\n");
}

export function llmsFullTxt(): string {
	return [HEADER, renderCollection("docs", docBlock), renderCollection("api", docBlock)].join(
		"\n\n",
	);
}
