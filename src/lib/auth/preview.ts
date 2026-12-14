/**
 * Live-preview OAuth configuration (server-only).
 *
 * Client IDs are public identifiers; the corresponding secret must be supplied
 * through the server-only GROK_AUTH_CLIENT_SECRET environment variable. No
 * shared OAuth secret is shipped in source or build output. Without credentials,
 * federated auth remains unconfigured (and the shipped app has auth disabled).
 */
export const PREVIEW_CLIENT_ID = "grok_preview";

/** The shared auth broker issuer (OIDC discovery lives under it). */
export const GROK_ISSUER_DEFAULT = "https://auth.grok.me";

/**
 * Host patterns whose callbacks the preview client accepts. Better Auth derives
 * the live preview's real origin from the request host and validates it against
 * this list (wildcard-matched), so the OAuth redirect URI is validated by the
 * broker for the current preview host.
 */
export const PREVIEW_ALLOWED_HOSTS = ["*.grok-sandbox.com"] as const;
