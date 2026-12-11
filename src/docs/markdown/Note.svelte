<script lang="ts">
	import type { Snippet } from "svelte";

	interface Props {
		label: Snippet;
		children: Snippet;
	}

	const { label, children }: Props = $props();
</script>

<aside
	class="mt-6 border-t border-ink font-sans text-sm/normal lg:col-(--margin-column) lg:row-span-2 lg:mt-0 lg:max-w-none"
>
	<p class="mt-1 mb-1.5 flex items-center gap-2">
		<span class="size-2.5 flex-none bg-teal" aria-hidden="true"></span>
		{@render label()}
	</p>

	<div class="[&_p]:mt-2 [&_p]:first:mt-0">
		{@render children()}
	</div>
</aside>
