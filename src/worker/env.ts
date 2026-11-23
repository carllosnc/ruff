export interface Env {
  ROOM_DO: DurableObjectNamespace;
  ASSETS: Fetcher;
  JWT_SECRET: string;
  // Optional Phase 2 R2 binding
  BUCKET?: R2Bucket;
}

export type AppEnv = {
  Bindings: Env;
};
