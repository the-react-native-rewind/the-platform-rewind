interface CloudflareEnv {
  AI?: {
    run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  };
  DEPLOY_ENV?: string;
  SUBSCRIBE_RATE_LIMIT?: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
  MOTHERSHIP_RATE_LIMIT?: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
  LEGACY_UNSUBSCRIBE_TOKENS?: { get: (key: string) => Promise<string | null> };
}
