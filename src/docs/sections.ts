import type { TocHeading } from "@mdsvex/plugin-toc";

import type { DocMetadata } from "#docs/context.ts";

type DocFrontmatter = Omit<DocMetadata, "plugin_data">;

interface DocData {
	readonly metadata: DocFrontmatter;
	readonly plugin_data?: DocMetadata["plugin_data"];
}

export interface Section {
	readonly slug: string;
	readonly number: string;
	readonly title: string;
	readonly headings: readonly TocHeading[];
}

const modules = import.meta.glob<DocData>("/**/docs/**/+page.svx", {
	eager: true,
	query: "?data",
});

export const sections: readonly Section[] = Object.entries(modules)
	.toSorted(([, a], [, b]) => a.metadata.order - b.metadata.order)
	.map(([path, { metadata, plugin_data }], index) => {
		return {
			slug: path.split("/").at(-2) ?? "",
			number: String(index + 1).padStart(2, "0"),
			title: metadata.title,
			headings: plugin_data?.toc?.headings ?? [],
		};
	});

export function findSection(pathname: string): Section | undefined {
	const slug = pathname.split("/")[2];

	return sections.find((section) => section.slug === slug);
}
