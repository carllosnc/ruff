export interface Env {
  ROOM_DO: DurableObjectNamespace;
  ASSETS: Fetcher;
  JWT_SECRET: string;
}

export type AppEnv = {
  Bindings: Env;
};
