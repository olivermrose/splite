const STYLES = 'style, link[rel="stylesheet"]';

// Kept in step, not copied once, so styles added later (a lazy route, a hot update) reach popouts.
export function mirrorStyles(from: Document, to: Document) {
	const clones = new Map<Node, HTMLElement>();

	function copy(node: Node) {
		if (
			!(node instanceof from.defaultView!.HTMLElement) ||
			!node.matches(STYLES) ||
			clones.has(node)
		) {
			return;
		}

		const clone = to.importNode(node, true);

		if (node instanceof from.defaultView!.HTMLLinkElement) {
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- clone of a link
			(clone as HTMLLinkElement).href = node.href;
		}

		to.head.append(clone);
		clones.set(node, clone);
	}

	function sync() {
		for (const attribute of from.documentElement.attributes) {
			to.documentElement.setAttribute(attribute.name, attribute.value);
		}
	}

	sync();

	from.head.querySelectorAll(STYLES).forEach(copy);

	for (const sheet of from.adoptedStyleSheets ?? []) {
		const view = to.defaultView;

		if (!view) {
			break;
		}

		const copySheet = new view.CSSStyleSheet();
		copySheet.replaceSync([...sheet.cssRules].map((rule) => rule.cssText).join("\n"));

		to.adoptedStyleSheets = [...to.adoptedStyleSheets, copySheet];
	}

	const observer = new MutationObserver((records) => {
		for (const record of records) {
			if (record.type === "attributes" && record.target === from.documentElement) {
				sync();
				continue;
			}

			record.addedNodes.forEach(copy);
			record.removedNodes.forEach((node) => {
				clones.get(node)?.remove();
				clones.delete(node);
			});

			const style =
				record.target instanceof from.defaultView!.Node
					? record.target.parentElement
					: null;

			if (record.type === "characterData" && style && clones.has(style)) {
				clones.get(style)!.textContent = style.textContent;
			}
		}
	});

	observer.observe(from.head, {
		childList: true,
		subtree: true,
		characterData: true,
	});

	observer.observe(from.documentElement, { attributes: true });

	return () => observer.disconnect();
}

export function windowFeatures(
	rect: { x: number; y: number; width: number; height: number } | undefined,
) {
	if (!rect) {
		return "popup,width=480,height=360";
	}

	const rnd = Math.round;

	return `popup,width=${rnd(rect.width)},height=${rnd(rect.height)},left=${rnd(rect.x)},top=${rnd(rect.y)}`;
}
