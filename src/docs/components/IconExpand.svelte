<script lang="ts">
	interface Props {
		open: boolean;
	}

	const { open }: Props = $props();
</script>

<span
	class={[
		"relative size-3.5 shrink-0",
		"before:absolute before:inset-x-0 before:top-1/2 before:h-0.5 before:-translate-y-1/2 before:bg-current",
		"after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:bg-current",
		"after:transition-transform after:duration-200 after:ease-out motion-reduce:after:transition-none",
		open && "after:scale-y-0",
	]}
	aria-hidden="true"
></span>
