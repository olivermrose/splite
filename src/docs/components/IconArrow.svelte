<script lang="ts">
	interface Props {
		class?: string;
		direction?: "left" | "right";
	}

	const { class: className, direction = "right" }: Props = $props();
</script>

<svg
	class={["flex-none", direction === "left" && "-scale-x-100", className]}
	width="14"
	height="10"
	viewBox="0 0 14 10"
	fill="none"
	aria-hidden="true"
>
	<path
		d="M0 5h12M8 1l4 4-4 4"
		stroke="currentColor"
		stroke-width="1.75"
		stroke-linecap="square"
	/>
</svg>
