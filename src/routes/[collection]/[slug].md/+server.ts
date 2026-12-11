import { error } from "@sveltejs/kit";

import { findPage, pageMarkdown, pages } from "#docs/llms.ts";

import type { EntryGenerator, RequestHandler } from "./$types";

export const prerender = true;

export const entries: EntryGenerator = () =>
	[...pages.docs, ...pages.api].map(({ collection, slug }) => ({ collection, slug }));

export const GET: RequestHandler = ({ params }) => {
	const page = findPage(params.collection, params.slug);

	if (!page) {
		error(404);
	}

	return new Response(pageMarkdown(page), {
		headers: { "content-type": "text/markdown; charset=utf-8" },
	});
};
