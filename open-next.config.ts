import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Keep static studio pages in the existing assets cache. Event pages and the
// sitemap are dynamic and read the private Supabase-backed catalogue at runtime.
export default defineCloudflareConfig({ incrementalCache: staticAssetsCache });
