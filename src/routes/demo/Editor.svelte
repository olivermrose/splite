<script lang="ts">
	import { Textarea } from "@ui-sdk/svelte/textarea";

	import type { Files } from "./files.svelte.js";

	import { highlightSource } from "./highlight.js";

	interface Props {
		files: Files;
		path: string;
		onfocus: () => void;
	}

	let { files, path, onfocus }: Props = $props();

	// An empty last line has no height in the overlay but does in the textarea, so give it a space.
	const html = $derived(highlightSource(path, `${files.read(path)} `));
</script>

<div class="editor" onfocusin={onfocus}>
	<div class="editor-surface">
		<div class="editor-highlight" aria-hidden="true">{@html html}</div>
		<Textarea
			class="editor-input"
			aria-label={`Edit ${path}`}
			spellcheck="false"
			autocapitalize="off"
			autocomplete="off"
			bind:value={() => files.read(path), (text) => files.write(path, text)}
		/>
	</div>
</div>
