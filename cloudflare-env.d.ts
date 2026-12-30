interface CloudflareEnv {
  AI?: {
    run: (model: string, input: Record<string, unknown>) => Promise<unknown>;
  };
  DEPLOY_ENV?: string;
}
