/**
 * Copies a document's stylesheets into another document, like a popup window's,
 * and copies stylesheets added to its head afterward. Links stay links, so
 * their URLs resolve the same way; `<style>` elements and adopted sheets are
 * copied as text, rules inserted with `insertRule` included. Returns a function
 * that stops copying.
 */
export function copyStyleSheets(source: Document, target: Document) {
	function append(node: Node) {
		target.head.append(node);
	}

	// Linked sheets still loading aren't in `document.styleSheets` yet, so the elements are read instead.
	for (const element of Array.from(source.querySelectorAll('link[rel~="stylesheet"], style'))) {
		const text =
			element.nodeName === "STYLE"
				? readRules((element as HTMLStyleElement).sheet)
				: undefined;

		append(
			text !== undefined
				? createStyle(
						target,
						text,
						element.getAttribute("media") ?? "",
						(element as HTMLStyleElement).nonce,
					)
				: target.importNode(element, true),
		);
	}

	function findNonce(selector: string) {
		return Array.from(source.querySelectorAll<HTMLElement>(selector))
			.map((element) => element.nonce)
			.find(Boolean);
	}

	const nonce = findNonce("style, link[rel~='stylesheet']") ?? findNonce("script");

	for (const sheet of source.adoptedStyleSheets ?? []) {
		const text = readRules(sheet);

		if (text !== undefined) {
			append(createStyle(target, text, sheet.media?.mediaText ?? "", nonce));
		}
	}

	const MutationObserver = source.defaultView?.MutationObserver;
	if (!MutationObserver) return () => {};

	// Sheets added later may not have loaded their rules yet, so they're
	// copied as elements.
	const observer = new MutationObserver((records) => {
		for (const record of records) {
			for (const node of record.addedNodes) {
				if (!(node instanceof source.defaultView!.HTMLElement)) {
					continue;
				}

				const isSheet =
					node.nodeName === "STYLE" ||
					(node.nodeName === "LINK" &&
						/(^|\s)stylesheet(\s|$)/i.test(node.getAttribute("rel") ?? ""));

				if (isSheet) {
					append(target.importNode(node, true));
				}
			}
		}
	});

	observer.observe(source.head, { childList: true });

	return () => observer.disconnect();
}

// A stylesheet from another origin can't be read.
function readRules(sheet: CSSStyleSheet | null): string | undefined {
	if (!sheet) return undefined;

	try {
		return Array.from(sheet.cssRules, (rule) => rule.cssText).join("\n");
	} catch {
		return undefined;
	}
}

function createStyle(target: Document, text: string, media: string, nonce?: string) {
	const style = target.createElement("style");

	if (nonce) style.nonce = nonce;
	if (media) style.media = media;

	style.textContent = text;

	return style;
}
