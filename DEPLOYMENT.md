# ApkStart International website

Static GitHub Pages site, intentionally separated from application source. Publish the gh-pages branch, /(root). Project site URL: https://alexanderajohn.github.io/apkstart-international-windows/

Release content pinned to v1.0.0-rc.1. Update download URLs, package sizes, preview warnings and validation status across all six localized pages when a newer release is published. The assets are real screenshots/GIF from the source repository. No tracking scripts or remote runtime dependencies. No claim of live deployment or Google indexing until verified.

Verify all six pages, direct links, HTTPS and sitemap after enabling Pages. Submit https://alexanderajohn.github.io/apkstart-international-windows/sitemap.xml to a verified Google Search Console URL-prefix property. For a project site, robots.txt at the project subpath is not the host-level robots.txt; no robots file is included.

## IndexNow

The public verification file is scoped to the project subdirectory using `keyLocation`. The `Notify IndexNow` workflow runs on gh-pages content pushes, checks the public key and each changed HTML page against the exact committed bytes, and submits only changed/added/deleted HTML URLs (first setup includes the six recently launched pages). It skips unrelated changes and records HTTP 200/202 separately from actual search indexing. No write token, secret, paid API, or user telemetry is used. If a deployment has not reached the public site or the service rejects the request, the job fails without claiming acceptance; inspect the Actions log and retry only after resolving the cause. Do not repeatedly submit unchanged URLs. Google Search Console is separate.
