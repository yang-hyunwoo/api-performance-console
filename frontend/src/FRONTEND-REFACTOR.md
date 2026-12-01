# Step 39 — frontend refactoring

- Shared live monitoring hook owns SSE subscription, history buffer and reset. Single runs filter out scenario frames; scenario runs match the active request ID. Existing 3,600-point cap retained.
- Shared threshold hook owns the existing defaults and setters; validation and request construction remain in each page.
- Shared monitoring components and types remove imports from one page into another. Existing CSS remains in place to preserve styling.
- Runner origin is centralized in lib/api/runner-url.ts; default URL unchanged.
- Backend unchanged. Existing saved data and API contracts unchanged.
- Full build and browser tests require the original project dependencies/configuration (not included in the source archive).
