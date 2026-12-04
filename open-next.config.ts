import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Cloudflare Workers build of SemGen (docs/DECISIONS.md D24). No incremental cache yet:
// every page is dynamic (signed-in pages), so there is nothing worth storing.
export default defineCloudflareConfig();
