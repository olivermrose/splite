<script lang="ts">
	import { Input } from "@ui-sdk/svelte/input";
	import { tick } from "svelte";

	import type { Output, Shell } from "./shell.js";

	import { highlightCommand } from "./highlight.js";
	import { run } from "./shell.js";

	type Line = (Output | { kind: "in"; html: string }) & { id: number };

	interface Props {
		shell: Omit<Shell, "clear">;
	}

	let { shell }: Props = $props();

	let history: string[] = [];
	let next = 0;
	let recall = 0;

	let command = $state("");
	let log = $state<HTMLElement>();
	let lines = $state<Line[]>([
		{
			id: next++,
			kind: "out",
			text: "Type help to see the commands.",
		},
	]);

	async function submit(event: SubmitEvent) {
		event.preventDefault();

		const input = command;
		command = "";

		if (input.trim()) {
			history.push(input);
		}

		recall = history.length;
		lines.push({ id: next++, kind: "in", html: highlightCommand(input) });

		for (const output of run(input, { ...shell, clear: () => (lines = []) })) {
			lines.push({ ...output, id: next++ });
		}

		await tick();
		log?.scrollTo({ top: log.scrollHeight });
	}

	function browse(event: KeyboardEvent) {
		const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];

		if (!step || history.length === 0) {
			return;
		}

		event.preventDefault();

		recall = Math.min(Math.max(recall + step, 0), history.length);
		command = history[recall] ?? "";
	}
</script>

<div class="terminal">
	<div class="terminal-log" role="log" aria-label="Terminal output" bind:this={log}>
		{#each lines as line (line.id)}
			<div class="terminal-line" data-kind={line.kind}>
				{#if line.kind === "in"}
					<span class="terminal-prompt" aria-hidden="true">$</span>
					<span class="twinkleplop">{@html line.html}</span>
				{:else if line.kind === "code"}
					{@html line.html}
				{:else}
					{line.text}
				{/if}
			</div>
		{/each}
	</div>

	<form class="terminal-form" onsubmit={submit}>
		<span class="terminal-prompt" aria-hidden="true">$</span>

		<Input
			class="terminal-input"
			aria-label="Command"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			bind:value={command}
			onkeydown={browse}
		/>
	</form>
</div>
