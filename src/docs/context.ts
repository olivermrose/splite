import type { PluginData } from "mdsvex";

export interface DocMetadata {
	readonly order: number;
	readonly title: string;
	readonly description?: string;
	readonly plugin_data: PluginData;
}
