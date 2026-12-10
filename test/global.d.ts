// oxlint-disable-next-line import/no-unassigned-import -- loads type augmentations
import "vite-plus/test/browser-playwright";

declare module "vite-plus/test/browser" {
	interface BrowserCommands {
		mouseMove: (x: number, y: number, steps?: number) => Promise<void>;
		mouseDown: () => Promise<void>;
		mouseUp: () => Promise<void>;
		keyDown: (key: string) => Promise<void>;
		keyUp: (key: string) => Promise<void>;
	}
}
