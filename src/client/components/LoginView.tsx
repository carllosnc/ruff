import { useState, type FormEvent } from "react";
import { ChatsCircle } from "@phosphor-icons/react";
import { api } from "../lib/api";
import type { User } from "../../shared/types";

interface Props {
  onSuccess: (user: User) => void;
}

export function LoginView({ onSuccess }: Props) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { user } = await api.login(email);
      onSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-sapphire-925 px-4">
      <div className="w-full max-w-md rounded-xl border border-sapphire-700/60 bg-sapphire-900 p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-xl bg-cobalt-500/20 border border-cobalt-400/35 flex items-center justify-center text-cobalt-300">
            <ChatsCircle size={26} weight="duotone" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-sapphire-50">Ruff</h1>
            <p className="text-xs text-sapphire-300">Lightweight real-time messaging</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-sapphire-200 mb-1.5">
              Email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-sapphire-700/70 bg-sapphire-950 px-3.5 py-2.5 text-sm text-sapphire-50 placeholder-sapphire-500 focus:border-cobalt-400 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-cobalt-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cobalt-400 disabled:opacity-40 transition cursor-pointer"
          >
            {loading ? "Signing in..." : "Continue with Email"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-sapphire-400">
          Dev mode login — creates or resumes your account with a signed HTTP-only session cookie.
        </p>
      </div>
    </div>
  );
}
