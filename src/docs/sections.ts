import type { TocHeading } from "@mdsvex/plugin-toc";

import type { DocMetadata } from "#docs/context.ts";

type DocFrontmatter = Omit<DocMetadata, "plugin_data">;

interface DocData {
	readonly metadata: DocFrontmatter;
	readonly plugin_data?: DocMetadata["plugin_data"];
}

export type Collection = "docs" | "api";

export interface Section {
	readonly collection: Collection;
	readonly slug: string;
	readonly number: string;
	readonly title: string;
	readonly headings: readonly TocHeading[];
}

const modules = import.meta.glob<DocData>("/**/{docs,api}/**/+page.svx", {
	eager: true,
	query: "?data",
});

function collect(collection: Collection): readonly Section[] {
	return Object.entries(modules)
		.filter(([path]) => path.split("/").at(-3) === collection)
		.toSorted(([, a], [, b]) => a.metadata.order - b.metadata.order)
		.map(([path, { metadata, plugin_data }], index) => ({
			collection,
			slug: path.split("/").at(-2) ?? "",
			number: String(index + 1).padStart(2, "0"),
			title: metadata.title,
			headings: plugin_data?.toc?.headings ?? [],
		}));
}

export const collections: Readonly<Record<Collection, readonly Section[]>> = {
	docs: collect("docs"),
	api: collect("api"),
};

export const sections = collections.docs;

export function collectionOf(pathname: string): Collection {
	return pathname.split("/")[1] === "api" ? "api" : "docs";
}

export function findSection(pathname: string): Section | undefined {
	const slug = pathname.split("/")[2];

	return collections[collectionOf(pathname)].find((section) => section.slug === slug);
}
