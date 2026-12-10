# Layouts

A layout is plain data. `stack` makes a group of tabs, `split` divides an area between its children, and `createLayout` gives every node an ID and checks the result.

This is close to the layout of this page:

```ts title="layout.ts" {12-13} /stack/
import { createLayout, split, stack } from "splite";

export const layout = createLayout({
	tabs: [
		{ id: "explorer", title: "Explorer" },
		{ id: "readme", title: "README.md" },
		{ id: "preview", title: "Preview" },
		{ id: "terminal", title: "Terminal" },
	],
	root: split("horizontal", [
		stack(["explorer"]),
		split("vertical", [
			split("horizontal", [stack(["readme"]), stack(["preview"])]),
			stack(["terminal"]),
		], [70, 30]),
	], [22, 78]),
});
```

Sizes are percentages of the parent split. A tab can also set `minSize`, `maxSize` and `snapPoints` in `px`, `rem` or `%`.

## Rendering it

Bind the layout and render each tab's content from a snippet:

```svelte
<script lang="ts">
  import { Workspace } from "splite";
  import { layout as initial } from "./layout";

  let layout = $state.raw(initial);
</script>

<Workspace aria-label="Editor workspace" bind:layout>
  {#snippet content(tab)}
    <p>{tab.title}</p>
  {/snippet}
</Workspace>
```

Every change makes a new layout object, so `onLayoutCommit` is a good place to save it.

Back to the [README](../README.md).
