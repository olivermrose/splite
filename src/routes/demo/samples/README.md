# splite demo

Dockable, tabbed workspace layouts for Svelte 5, built on [ui-sdk](https://ui-sdk.dev).

Everything on this page is one `Workspace`:

| Panel    | Built with                                      |
| -------- | ----------------------------------------------- |
| Explorer | the ui-sdk `Tree`                               |
| Editor   | a ui-sdk `Textarea` over twinkleplop highlights |
| Preview  | markdown-exit with the twinkleplop plugin       |
| Terminal | a small mock shell                              |

Drag a tab by its title to move it. Drop it on the edge of a group to split, or outside the workspace to float it.

## Try it

- Edit this file and watch the preview follow.
- Read [the layout guide](docs/layouts.md) or the [keyboard reference](docs/keyboard.md). Links to files in this tree open in the editor.
- See what the highlighter can do in [the markdown tour](docs/markdown.md).
- Type `help` in the terminal, then try `touch notes/today.md`.

> Files live in memory. Reloading the page starts over.
