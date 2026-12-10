<script lang="ts">
	import { Field, FieldDescription, FieldLabel } from "@ui-sdk/svelte/field";
	import { Input } from "@ui-sdk/svelte/input";
	import { Textarea } from "@ui-sdk/svelte/textarea";
	import { onMount } from "svelte";

	import type { DemoTab } from "./demo.js";

	interface Props {
		tab: DemoTab;
	}

	let { tab }: Props = $props();
	let seconds = $state(0);

	onMount(() => {
		if (tab.kind !== "terminal") {
			return;
		}
		const timer = setInterval(() => seconds++, 1000);
		return () => clearInterval(timer);
	});
</script>

<div class="demo-content" data-kind={tab.kind}>
	{#if tab.kind === "file"}
		<Field class="demo-field">
			<FieldLabel class="demo-label">{tab.title}</FieldLabel>
			<Textarea class="demo-editor" spellcheck="false" value={tab.text ?? ""} />
		</Field>
	{:else if tab.kind === "search"}
		<Field class="demo-field">
			<FieldLabel class="demo-label">Search files</FieldLabel>
			<Input class="demo-input" placeholder="Type to search" />
			<FieldDescription class="demo-hint"
				>The query survives moving this tab anywhere.</FieldDescription
			>
		</Field>
	{:else if tab.kind === "terminal"}
		<pre class="demo-terminal">$ vp dev
  ready in 312 ms
  session open for {seconds}s</pre>
	{:else if tab.kind === "preview"}
		<iframe
			class="demo-frame"
			title="Preview"
			srcdoc="<body style='font:14px system-ui;padding:16px'><button onclick='this.textContent=++n' id=b>0</button><script>let n=0<\/script> clicks survive a move</body>"
		></iframe>
	{:else}
		<p class="demo-text">{tab.text}</p>
	{/if}
</div>
