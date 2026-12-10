import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Every event/collection is prerendered; serve that immutable build snapshot
// through the existing ASSETS binding, including RSC navigation requests.
export default defineCloudflareConfig({ incrementalCache: staticAssetsCache });
