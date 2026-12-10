<script lang="ts">
	import type { Files } from "./files.svelte.js";

	import { normalizePath } from "./files.svelte.js";
	import { renderPreview } from "./highlight.js";

	interface Props {
		files: Files;
		path: string | null;
		onopen: (path: string) => void;
	}

	let { files, path, onopen }: Props = $props();

	const rendered = $derived(path ? renderPreview(path, files.read(path)) : null);

	function follow(event: MouseEvent) {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- targets are elements
		const link = (event.target as Element).closest("a");
		const href = link?.getAttribute("href");

		if (!path || !href || /^[a-z][a-z\d+.-]*:|^#/i.test(href)) {
			return;
		}

		const target = normalizePath(new URL(href, `file:///${path}`).pathname);

		if (files.has(target)) {
			event.preventDefault();
			onopen(target);
		}
	}
</script>

<section class="preview" aria-label={path ? `Preview of ${path}` : "Preview"}>
	{#if !path || !rendered}
		<p class="preview-empty">Open a file to preview it.</p>
	{:else if rendered.ok}
		<!-- Enter on a link fires a click that bubbles here, so keyboard users are covered. -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="preview-body" onclick={follow}>
			{@html rendered.html}
		</div>
	{:else}
		<p class="preview-error" role="alert">{rendered.error}</p>
	{/if}
</section>
