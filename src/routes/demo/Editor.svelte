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
	const source = $derived(highlightSource(path, `${files.read(path)} `));
</script>

<div class="editor" onfocusin={onfocus}>
	<div class="editor-surface">
		<div class="editor-highlight" aria-hidden="true">{@html source}</div>

		<Textarea
			class="editor-input"
			spellcheck="false"
			autocapitalize="off"
			autocomplete="off"
			aria-label={`Edit ${path}`}
			bind:value={() => files.read(path), (text) => files.write(path, text)}
		/>
	</div>
</div>
