import { useState, type FormEvent } from "react";
import { Sparkle } from "@phosphor-icons/react";
import { api } from "../lib/api";
import type { User } from "../../shared/types";

interface Props {
  user: User;
  onComplete: (user: User) => void;
}

export function OnboardingView({ user, onComplete }: Props) {
  const [username, setUsername] = useState(user.username ?? "");
  const [displayName, setDisplayName] = useState(user.display_name ?? "");
  const [bio, setBio] = useState(user.bio ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { user: updated } = await api.updateProfile({
        username,
        display_name: displayName,
        bio,
      });
      onComplete(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-sapphire-925 px-4">
      <div className="w-full max-w-md rounded-xl border border-sapphire-700/60 bg-sapphire-900 p-8 shadow-2xl">
        <div className="flex items-center gap-2.5 mb-2 text-cobalt-300">
          <Sparkle size={20} weight="duotone" />
          <span className="text-xs font-mono font-medium uppercase tracking-wider">Account Setup</span>
        </div>
        <h2 className="text-xl font-bold text-sapphire-50 mb-1">Set up your Ruff profile</h2>
        <p className="text-sm text-sapphire-300 mb-6">
          Choose a unique @username so friends can find and invite you.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-sapphire-200 mb-1.5">
              Username
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-2.5 text-sm text-sapphire-400">@</span>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="alex_dev"
                className="w-full rounded-lg border border-sapphire-700/70 bg-sapphire-950 pl-8 pr-3.5 py-2.5 text-sm text-sapphire-50 placeholder-sapphire-500 focus:border-cobalt-400 focus:outline-none"
              />
            </div>
            <p className="mt-1 text-[11px] text-sapphire-400">
              3–24 characters: lowercase letters, numbers, underscores.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-sapphire-200 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Alex"
              className="w-full rounded-lg border border-sapphire-700/70 bg-sapphire-950 px-3.5 py-2.5 text-sm text-sapphire-50 placeholder-sapphire-500 focus:border-cobalt-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-sapphire-200 mb-1.5">
              Status / Bio <span className="text-sapphire-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              maxLength={160}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Building on Cloudflare Workers..."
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
            {loading ? "Saving..." : "Enter Ruff"}
          </button>
        </form>
      </div>
    </div>
  );
}
