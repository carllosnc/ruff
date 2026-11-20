export interface Env {
  DB: D1Database;
  ROOM_DO: DurableObjectNamespace;
  ASSETS: Fetcher;
  JWT_SECRET: string;
  // Optional Phase 2 R2 binding
  BUCKET?: R2Bucket;
}

export interface AuthUser {
  userId: string;
  email: string;
}

export interface AppVariables {
  auth: AuthUser;
}

export type AppEnv = {
  Bindings: Env;
  Variables: AppVariables;
};
