import { useCallback, useEffect, useRef, useState } from "react";
import type {
  OnlineMember,
  RtcChannel,
  RtcIceCandidate,
  RtcSignalPayload,
  ScreenShareState,
} from "../../shared/types";
import { ICE_SERVERS } from "../lib/webrtc";

interface UseScreenShareOptions {
  currentUserId: string;
  onlineMembers: OnlineMember[];
  screenShare: ScreenShareState | null;
  connected: boolean;
  startScreenShare: () => void;
  stopScreenShare: () => void;
  sendRtcSignal: (
    targetUserId: string,
    signal: RtcSignalPayload,
    channel?: RtcChannel
  ) => void;
  subscribeRtcSignal: (
    listener: (fromUserId: string, signal: RtcSignalPayload, channel: RtcChannel) => void
  ) => () => void;
  onError?: (message: string) => void;
}

export function useScreenShare({
  currentUserId,
  onlineMembers,
  screenShare,
  connected,
  startScreenShare,
  stopScreenShare,
  sendRtcSignal,
  subscribeRtcSignal,
  onError,
}: UseScreenShareOptions) {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [canShareScreen] = useState(
    () =>
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getDisplayMedia)
  );

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RtcIceCandidate[]>>(new Map());
  const screenShareRef = useRef<ScreenShareState | null>(screenShare);
  screenShareRef.current = screenShare;
  const onlineMembersRef = useRef<OnlineMember[]>(onlineMembers);
  onlineMembersRef.current = onlineMembers;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const isPresenting = Boolean(
    localStream && screenShare?.presenterId === currentUserId
  );

  const closePeer = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      try {
        pc.close();
      } catch {
        // Ignore already-closed peer
      }
      peersRef.current.delete(peerId);
    }
    pendingIceRef.current.delete(peerId);
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeer(peerId);
    }
  }, [closePeer]);

  const cleanupLocalMedia = useCallback(() => {
    const stream = localStreamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.onended = null;
        try {
          track.stop();
        } catch {
          // Ignore stop errors
        }
      }
      localStreamRef.current = null;
    }
    setLocalStream(null);
    closeAllPeers();
  }, [closeAllPeers]);

  const stopSharing = useCallback(() => {
    const wasPresenting =
      Boolean(localStreamRef.current) ||
      screenShareRef.current?.presenterId === currentUserId;
    cleanupLocalMedia();
    if (wasPresenting) {
      stopScreenShare();
    }
  }, [cleanupLocalMedia, currentUserId, stopScreenShare]);

  const createPeerConnection = useCallback(
    (peerId: string, isPresenterSide: boolean): RTCPeerConnection => {
      closePeer(peerId);
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      pc.onicecandidate = (ev) => {
        if (!ev.candidate) return;
        sendRtcSignal(
          peerId,
          {
            kind: "ice",
            candidate: {
              candidate: ev.candidate.candidate,
              sdpMid: ev.candidate.sdpMid,
              sdpMLineIndex: ev.candidate.sdpMLineIndex,
              usernameFragment: ev.candidate.usernameFragment,
            },
          },
          "screen"
        );
      };

      if (!isPresenterSide) {
        pc.ontrack = (ev) => {
          const stream = ev.streams[0] ?? new MediaStream([ev.track]);
          setRemoteStream(stream);
        };
      }

      peersRef.current.set(peerId, pc);
      return pc;
    },
    [closePeer, sendRtcSignal]
  );

  const connectToViewer = useCallback(
    async (viewerId: string, stream: MediaStream) => {
      if (!viewerId || viewerId === currentUserId) return;
      const pc = createPeerConnection(viewerId, true);
      for (const track of stream.getTracks()) {
        pc.addTrack(track, stream);
      }
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (offer.sdp) {
          sendRtcSignal(viewerId, { kind: "offer", sdp: offer.sdp }, "screen");
        }
      } catch {
        closePeer(viewerId);
      }
    },
    [closePeer, createPeerConnection, currentUserId, sendRtcSignal]
  );

  const flushPendingIce = useCallback(
    async (peerId: string, pc: RTCPeerConnection) => {
      const queued = pendingIceRef.current.get(peerId);
      if (!queued || queued.length === 0) return;
      pendingIceRef.current.delete(peerId);
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(candidate);
        } catch {
          // Ignore stale ICE candidates
        }
      }
    },
    []
  );

  const startSharing = useCallback(async () => {
    if (!connected) {
      onErrorRef.current?.("Connect to the room before sharing your screen.");
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      onErrorRef.current?.("Screen sharing is not supported in this browser.");
      return;
    }
    if (
      screenShareRef.current &&
      screenShareRef.current.presenterId !== currentUserId
    ) {
      onErrorRef.current?.(
        `${screenShareRef.current.presenterName} is already sharing their screen.`
      );
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 } },
        audio: true,
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      if (name !== "AbortError" && name !== "NotAllowedError") {
        onErrorRef.current?.("Could not capture screen.");
      }
      return;
    }

    cleanupLocalMedia();
    localStreamRef.current = stream;
    setLocalStream(stream);
    setRemoteStream(null);

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        stopSharing();
      };
    }

    startScreenShare();

    for (const member of onlineMembersRef.current) {
      if (member.userId !== currentUserId) {
        void connectToViewer(member.userId, stream);
      }
    }
  }, [
    cleanupLocalMedia,
    connected,
    connectToViewer,
    currentUserId,
    startScreenShare,
    stopSharing,
  ]);

  // Handle incoming WebRTC signaling messages
  useEffect(() => {
    return subscribeRtcSignal(async (fromUserId, signal, channel) => {
      if (channel !== "screen") return;
      if (signal.kind === "offer") {
        const currentShare = screenShareRef.current;
        if (!currentShare || currentShare.presenterId !== fromUserId) {
          return;
        }
        const pc = createPeerConnection(fromUserId, false);
        try {
          await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
          await flushPendingIce(fromUserId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (answer.sdp) {
            sendRtcSignal(fromUserId, { kind: "answer", sdp: answer.sdp }, "screen");
          }
        } catch {
          closePeer(fromUserId);
        }
        return;
      }

      if (signal.kind === "answer") {
        const pc = peersRef.current.get(fromUserId);
        if (!pc) return;
        try {
          await pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
          await flushPendingIce(fromUserId, pc);
        } catch {
          closePeer(fromUserId);
        }
        return;
      }

      if (signal.kind === "ice") {
        const pc = peersRef.current.get(fromUserId);
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(signal.candidate);
          } catch {
            // Ignore stale ICE candidates
          }
        } else {
          const list = pendingIceRef.current.get(fromUserId) ?? [];
          list.push(signal.candidate);
          pendingIceRef.current.set(fromUserId, list);
        }
      }
    });
  }, [
    closePeer,
    createPeerConnection,
    flushPendingIce,
    sendRtcSignal,
    subscribeRtcSignal,
  ]);

  // Presenter: connect to newly joined members & prune departed viewers
  useEffect(() => {
    const stream = localStreamRef.current;
    if (!stream || screenShare?.presenterId !== currentUserId) return;

    const onlineIds = new Set(onlineMembers.map((m) => m.userId));
    for (const peerId of Array.from(peersRef.current.keys())) {
      if (!onlineIds.has(peerId)) {
        closePeer(peerId);
      }
    }
    for (const member of onlineMembers) {
      if (
        member.userId !== currentUserId &&
        !peersRef.current.has(member.userId)
      ) {
        void connectToViewer(member.userId, stream);
      }
    }
  }, [closePeer, connectToViewer, currentUserId, onlineMembers, screenShare]);

  // Clean up when active screen share stops or switches presenter
  useEffect(() => {
    if (!screenShare) {
      if (localStreamRef.current) {
        cleanupLocalMedia();
      } else {
        closeAllPeers();
      }
      setRemoteStream(null);
      return;
    }

    if (screenShare.presenterId !== currentUserId && localStreamRef.current) {
      cleanupLocalMedia();
    }
  }, [cleanupLocalMedia, closeAllPeers, currentUserId, screenShare]);

  // Unmount cleanup
  useEffect(() => {
    return () => {
      cleanupLocalMedia();
      setRemoteStream(null);
    };
  }, [cleanupLocalMedia]);

  return {
    canShareScreen,
    isPresenting,
    activeStream: isPresenting ? localStream : remoteStream,
    startSharing,
    stopSharing,
    forceStopSharing: stopScreenShare,
  };
}
