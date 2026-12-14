/**
 * Host defaults for the Grok auth broker integration.
 *
 * OAuth client identifiers and secrets are supplied only through the server
 * environment (`GROK_AUTH_CLIENT_ID` / `GROK_AUTH_CLIENT_SECRET`). There is no
 * shared preview credential in source control.
 */
export const GROK_ISSUER_DEFAULT = "https://auth.grok.me";

/**
 * Host patterns accepted by the Grok sandbox callback flow. These are not
 * credentials and do not enable authentication without an explicitly
 * configured provider.
 */
export const PREVIEW_ALLOWED_HOSTS = ["*.grok-sandbox.com"] as const;
