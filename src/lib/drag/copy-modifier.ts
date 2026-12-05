interface UserAgentData {
	platform?: string;
}

interface UserAgentDataNavigator extends Navigator {
	userAgentData?: UserAgentData;
}

/**
 * The key that makes drags copy while held, like file managers: Option
 * (`"Alt"`) on Apple platforms, Ctrl (`"Control"`) elsewhere.
 */
export function getCopyModifierKey(ownerWindow: Window | null | undefined): "Alt" | "Control" {
	const navigator = ownerWindow?.navigator as UserAgentDataNavigator | undefined;
	const platform = navigator?.userAgentData?.platform ?? navigator?.platform ?? "";

	return /mac|iphone|ipad|ipod/i.test(platform) ? "Alt" : "Control";
}

/**
 * Whether the copy modifier key was held during an event.
 *
 * @see {@link getCopyModifierKey}
 */
export function isCopyModifierPressed(
	event: Pick<MouseEvent, "altKey" | "ctrlKey">,
	ownerWindow: Window | null | undefined,
) {
	return getCopyModifierKey(ownerWindow) === "Alt" ? event.altKey : event.ctrlKey;
}
