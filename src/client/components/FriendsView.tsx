import { useState, type FormEvent } from "react";
import { ChatCircleDots, Check, PaperPlaneTilt, UserPlus, X } from "@phosphor-icons/react";
import type { FriendsResponse, Room } from "../../shared/types";
import { Avatar } from "./ui/Avatar";

interface Props {
  friends: FriendsResponse;
  rooms: Room[];
  onSendRequest: (identifier: string) => Promise<void>;
  onRespond: (friendId: string, action: "accept" | "decline") => Promise<void>;
  onInviteToRoom: (roomId: string, friendId: string) => Promise<void>;
  onStartDm: (friendId: string) => Promise<void>;
}

export function FriendsView({
  friends,
  rooms,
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
    <div className="flex-1 flex flex-col h-full overflow-y-auto p-6 max-w-3xl">
      <h1 className="text-xl font-bold text-white mb-1">Friends</h1>
      <p className="text-sm text-slate-400 mb-6">
        Add friends by @username or email, manage requests, and invite them to rooms.
      </p>

      {/* Add Friend */}
      <form
        onSubmit={handleRequest}
        className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 mb-6"
      >
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
          Add Friend
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="@username or friend@example.com"
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting || !identifier.trim()}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-sm font-semibold text-white disabled:opacity-50 flex items-center gap-2 cursor-pointer"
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
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
            Incoming Requests ({friends.incoming.length})
          </h2>
          <div className="space-y-2">
            {friends.incoming.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium text-white">
                    {f.display_name ?? f.username}
                  </p>
                  <p className="text-xs text-slate-400">@{f.username}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onRespond(f.id, "accept")}
                    className="p-2 rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 cursor-pointer"
                    title="Accept"
                  >
                    <Check size={18} weight="bold" />
                  </button>
                  <button
                    onClick={() => onRespond(f.id, "decline")}
                    className="p-2 rounded-lg bg-rose-600/20 text-rose-400 hover:bg-rose-600/30 cursor-pointer"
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
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
          All Friends ({friends.accepted.length})
        </h2>
        {friends.accepted.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-sm text-slate-500">
            No friends yet. Send a friend request above to get started!
          </div>
        ) : (
          <div className="space-y-2">
            {friends.accepted.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-4 py-3"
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
                    <p className="text-sm font-medium text-white truncate">
                      {f.display_name ?? f.username}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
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
                    className="px-3 py-1.5 rounded-lg bg-indigo-600/20 border border-indigo-500/30 hover:bg-indigo-600/30 text-xs font-medium text-indigo-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <ChatCircleDots size={17} />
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
                        className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <PaperPlaneTilt size={16} />
                        Invite to Room
                      </button>
                      {inviteMenuFriendId === f.id && (
                        <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-700 bg-slate-900 shadow-xl py-1 z-20">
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
                              className="w-full text-left px-3 py-1.5 text-xs text-slate-200 hover:bg-slate-800 truncate cursor-pointer"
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
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
            Sent Requests ({friends.outgoing.length})
          </h2>
          <div className="space-y-2">
            {friends.outgoing.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-xl border border-slate-800/70 bg-slate-900/40 px-4 py-2.5"
              >
                <div>
                  <p className="text-sm text-slate-200">
                    {f.display_name ?? f.username}
                  </p>
                  <p className="text-xs text-slate-500">@{f.username}</p>
                </div>
                <span className="text-xs text-slate-500">Pending</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
