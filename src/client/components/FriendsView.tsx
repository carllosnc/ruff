import { useState, type FormEvent } from "react";
import { ChatCircleDots, Check, PaperPlaneTilt, UserPlus, X } from "@phosphor-icons/react";
import type { FriendsResponse, Room } from "../../shared/types";
import { Avatar } from "./ui/Avatar";

interface Props {
  friends: FriendsResponse;
  rooms: Room[];
  sidebarCollapsed?: boolean;
  onSendRequest: (identifier: string) => Promise<void>;
  onRespond: (friendId: string, action: "accept" | "decline") => Promise<void>;
  onInviteToRoom: (roomId: string, friendId: string) => Promise<void>;
  onStartDm: (friendId: string) => Promise<void>;
}

export function FriendsView({
  friends,
  rooms,
  sidebarCollapsed = false,
  onSendRequest,
  onRespond,
  onInviteToRoom,
  onStartDm,
}: Props) {
  const [identifier, setIdentifier] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [openingDmId, setOpeningDmId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [inviteMenuFriendId, setInviteMenuFriendId] = useState<string | null>(null);
  const invitableRooms = rooms.filter((r) => r.type !== "dm");

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await onSendRequest(identifier.trim());
      setIdentifier("");
      setFeedback({ type: "ok", text: "Friend request sent!" });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not send request",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 h-full overflow-y-auto">
      <div
        className={`w-full max-w-3xl mx-auto px-4 pb-6 sm:p-6 flex flex-col ${
          sidebarCollapsed ? "pt-14 sm:pt-6" : "pt-6"
        }`}
      >
      <h1 className="text-xl font-bold tracking-[-0.02em] text-sapphire-50 mb-1">Friends</h1>
      <p className="text-sm text-sapphire-300 mb-6">
        Add friends by @username or email, manage requests, and invite them to rooms.
      </p>

      {/* Add Friend */}
      <form
        onSubmit={handleRequest}
        className="rounded-xl border border-sapphire-700/50 bg-sapphire-900/70 p-4 mb-6"
      >
        <label className="block text-xs font-mono font-medium uppercase tracking-wider text-sapphire-300 mb-2">
          Add Friend
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="@username or friend@example.com"
            className="flex-1 min-w-0 rounded-lg border border-sapphire-700/70 bg-sapphire-950 px-3.5 py-2 text-sm text-sapphire-100 placeholder-sapphire-500 focus:border-cobalt-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting || !identifier.trim()}
            className="px-4 py-2 rounded-lg bg-cobalt-500 hover:bg-cobalt-400 text-sm font-semibold text-white disabled:opacity-40 flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors"
          >
            <UserPlus size={18} />
            Send Request
          </button>
        </div>
        {feedback && (
          <p
            className={`mt-2 text-xs ${
              feedback.type === "ok" ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {feedback.text}
          </p>
        )}
      </form>

      {/* Incoming Requests */}
      {friends.incoming.length > 0 && (
        <section className="mb-6">
          <h2 className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-300 mb-2.5">
            Incoming Requests ({friends.incoming.length})
          </h2>
          <div className="space-y-2">
            {friends.incoming.map((f) => (
              <div
                key={f.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-sapphire-900 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-sapphire-100">
                    {f.display_name ?? f.username}
                  </p>
                  <p className="text-xs font-mono text-sapphire-300">@{f.username}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onRespond(f.id, "accept")}
                    className="p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 cursor-pointer transition-colors"
                    title="Accept"
                  >
                    <Check size={18} weight="bold" />
                  </button>
                  <button
                    onClick={() => onRespond(f.id, "decline")}
                    className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-400 hover:bg-rose-500/25 cursor-pointer transition-colors"
                    title="Decline"
                  >
                    <X size={18} weight="bold" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Accepted Friends */}
      <section className="mb-6">
        <h2 className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-300 mb-2.5">
          All Friends ({friends.accepted.length})
        </h2>
        {friends.accepted.length === 0 ? (
          <div className="rounded-xl border border-dashed border-sapphire-700/70 p-6 text-center text-sm text-sapphire-400">
            No friends yet. Send a friend request above to get started!
          </div>
        ) : (
          <div className="space-y-2">
            {friends.accepted.map((f) => (
              <div
                key={f.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-sapphire-900 px-4 py-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={f.display_name ?? f.username ?? "?"}
                    src={f.avatar_url}
                    size="lg"
                    variant="neutral"
                    rounded="full"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-sapphire-100 truncate">
                      {f.display_name ?? f.username}
                    </p>
                    <p className="text-xs text-sapphire-300 truncate">
                      @{f.username}
                      {f.bio ? ` — ${f.bio}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={openingDmId === f.id}
                    onClick={async () => {
                      setOpeningDmId(f.id);
                      try {
                        await onStartDm(f.id);
                      } catch (err) {
                        setFeedback({
                          type: "err",
                          text:
                            err instanceof Error
                              ? err.message
                              : "Could not open direct message",
                        });
                      } finally {
                        setOpeningDmId(null);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-cobalt-500 hover:bg-cobalt-400 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    <ChatCircleDots size={16} weight="fill" />
                    {openingDmId === f.id ? "Opening…" : "Message"}
                  </button>

                  {invitableRooms.length > 0 && (
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setInviteMenuFriendId(
                            inviteMenuFriendId === f.id ? null : f.id
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-sapphire-800 hover:bg-sapphire-750 text-xs font-medium text-sapphire-100 flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <PaperPlaneTilt size={16} />
                        Invite to Room
                      </button>
                      {inviteMenuFriendId === f.id && (
                        <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-sapphire-700/80 bg-sapphire-850 shadow-xl py-1 z-20">
                          {invitableRooms.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={async () => {
                                await onInviteToRoom(r.id, f.id);
                                setInviteMenuFriendId(null);
                                setFeedback({
                                  type: "ok",
                                  text: `Invited @${f.username} to #${r.name}`,
                                });
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs text-sapphire-100 hover:bg-sapphire-800 truncate cursor-pointer"
                            >
                              # {r.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Outgoing Requests */}
      {friends.outgoing.length > 0 && (
        <section>
          <h2 className="text-xs font-mono font-medium uppercase tracking-wider text-sapphire-300 mb-2.5">
            Sent Requests ({friends.outgoing.length})
          </h2>
          <div className="space-y-2">
            {friends.outgoing.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-xl bg-sapphire-900/70 px-4 py-2.5"
              >
                <div>
                  <p className="text-sm text-sapphire-100">
                    {f.display_name ?? f.username}
                  </p>
                  <p className="text-xs font-mono text-sapphire-400">@{f.username}</p>
                </div>
                <span className="text-xs font-mono text-sapphire-400">Pending</span>
              </div>
            ))}
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
