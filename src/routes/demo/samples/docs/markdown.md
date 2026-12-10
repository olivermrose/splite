# Markdown tour

The preview renders with markdown-exit, and twinkleplop highlights every fence. The editor uses twinkleplop's markdown grammar, so fences are highlighted while you type too.

## Inline code

Put a language at the end of inline code, inside `{:` and `}`, to highlight it: `const total = add(1, 2){:ts}` or `ls docs{:sh}`.

## Fence options

Highlight lines with `{…}` and words with `/…/`. Add a title and a caption:

```ts {2} /total/ title="math.ts" caption="Lines and words can both be marked."
export function add(a: number, b: number) {
	const total = a + b;
	return total;
}
```

## More languages

```json
{ "name": "splite", "private": true, "tags": ["svelte", "layout"] }
```

```css
[data-dock-tab][aria-selected="true"] {
  box-shadow: inset 0 2px var(--dock-accent);
}
```

```sh
vp install && vp dev
```

A language that isn't registered falls back to plain text:

```rust
fn main() {
    println!("plain");
}
```

Back to the [README](../README.md).
