import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CallParticipant,
  RtcChannel,
  RtcIceCandidate,
  RtcSignalPayload,
} from "../../shared/types";
import { ICE_SERVERS } from "../lib/webrtc";

interface UseMediaCallOptions {
  currentUserId: string;
  callParticipants: CallParticipant[];
  connected: boolean;
  preferredAudioDeviceId?: string | null;
  preferredVideoDeviceId?: string | null;
  joinCall: (muted?: boolean, cameraOn?: boolean) => void;
  leaveCall: () => void;
  updateCallState: (patch: { muted?: boolean; cameraOn?: boolean; speaking?: boolean }) => void;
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

const SPEAKING_THRESHOLD = 0.02;
const SPEAKING_HOLD_MS = 260;

export function useMediaCall({
  currentUserId,
  callParticipants,
  connected,
  preferredAudioDeviceId,
  preferredVideoDeviceId,
  joinCall,
  leaveCall,
  updateCallState,
  sendRtcSignal,
  subscribeRtcSignal,
  onError,
}: UseMediaCallOptions) {
  const [inCall, setInCall] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [speakingMap, setSpeakingMap] = useState<Record<string, boolean>>({});

  const inCallRef = useRef(false);
  const isMutedRef = useRef(false);
  const isCameraOnRef = useRef(false);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamsRef = useRef<Record<string, MediaStream>>({});
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RtcIceCandidate[]>>(new Map());
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const syncLocalStreamState = useCallback(() => {
    const cur = localStreamRef.current;
    setLocalStream(cur ? new MediaStream(cur.getTracks()) : null);
  }, []);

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
    if (remoteStreamsRef.current[peerId]) {
      const next = { ...remoteStreamsRef.current };
      delete next[peerId];
      remoteStreamsRef.current = next;
      setRemoteStreams(next);
    }
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeer(peerId);
    }
    remoteStreamsRef.current = {};
    setRemoteStreams({});
  }, [closePeer]);

  const stopLocalTracks = useCallback(() => {
    const stream = localStreamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.onended = null;
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      }
      localStreamRef.current = null;
    }
    setLocalStream(null);
  }, []);

  const createPeerConnection = useCallback(
    (peerId: string): RTCPeerConnection => {
      closePeer(peerId);
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream);
        }
      }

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
          "call"
        );
      };

      pc.ontrack = (ev) => {
        const incoming = ev.streams[0];
        const nextStream = incoming
          ? new MediaStream(incoming.getTracks())
          : (() => {
              const existing = remoteStreamsRef.current[peerId];
              const s = existing ? new MediaStream(existing.getTracks()) : new MediaStream();
              if (!s.getTracks().some((t) => t.id === ev.track.id)) {
                s.addTrack(ev.track);
              }
              return s;
            })();
        remoteStreamsRef.current = {
          ...remoteStreamsRef.current,
          [peerId]: nextStream,
        };
        setRemoteStreams(remoteStreamsRef.current);
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === "failed" ||
          pc.connectionState === "closed"
        ) {
          closePeer(peerId);
        }
      };

      peersRef.current.set(peerId, pc);
      return pc;
    },
    [closePeer, sendRtcSignal]
  );

  const sendOfferToPeer = useCallback(
    async (peerId: string, pc: RTCPeerConnection) => {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (offer.sdp) {
          sendRtcSignal(peerId, { kind: "offer", sdp: offer.sdp }, "call");
        }
      } catch {
        closePeer(peerId);
      }
    },
    [closePeer, sendRtcSignal]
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

  const acquireAudioTrack = useCallback(async (): Promise<MediaStreamTrack | null> => {
    if (!navigator.mediaDevices?.getUserMedia) return null;
    try {
      const constraints: MediaStreamConstraints = preferredAudioDeviceId
        ? { audio: { deviceId: { exact: preferredAudioDeviceId } } }
        : { audio: true };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      return stream.getAudioTracks()[0] ?? null;
    } catch {
      if (preferredAudioDeviceId) {
        try {
          const fallback = await navigator.mediaDevices.getUserMedia({ audio: true });
          return fallback.getAudioTracks()[0] ?? null;
        } catch {
          return null;
        }
      }
      return null;
    }
  }, [preferredAudioDeviceId]);

  const acquireVideoTrack = useCallback(async (): Promise<MediaStreamTrack | null> => {
    if (!navigator.mediaDevices?.getUserMedia) return null;
    try {
      const constraints: MediaStreamConstraints = preferredVideoDeviceId
        ? {
            video: {
              deviceId: { exact: preferredVideoDeviceId },
              width: { ideal: 640 },
              height: { ideal: 640 },
              frameRate: { ideal: 24, max: 30 },
            },
          }
        : {
            video: {
              width: { ideal: 640 },
              height: { ideal: 640 },
              frameRate: { ideal: 24, max: 30 },
            },
          };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      return stream.getVideoTracks()[0] ?? null;
    } catch {
      if (preferredVideoDeviceId) {
        try {
          const fallback = await navigator.mediaDevices.getUserMedia({ video: true });
          return fallback.getVideoTracks()[0] ?? null;
        } catch {
          return null;
        }
      }
      return null;
    }
  }, [preferredVideoDeviceId]);

  const startCall = useCallback(async () => {
    if (!connected) {
      onErrorRef.current?.("Connect to the room before joining the call.");
      return;
    }
    if (inCallRef.current) return;

    const audioTrack = await acquireAudioTrack();
    const initialMuted = !audioTrack;
    if (!audioTrack) {
      onErrorRef.current?.("Microphone unavailable — joined call muted.");
    }

    const stream = new MediaStream();
    if (audioTrack) {
      stream.addTrack(audioTrack);
    }
    localStreamRef.current = stream;
    syncLocalStreamState();

    inCallRef.current = true;
    isMutedRef.current = initialMuted;
    isCameraOnRef.current = false;
    setInCall(true);
    setIsMuted(initialMuted);
    setIsCameraOn(false);

    joinCall(initialMuted, false);
  }, [acquireAudioTrack, connected, joinCall, syncLocalStreamState]);

  const endCall = useCallback(() => {
    const wasInCall = inCallRef.current;
    inCallRef.current = false;
    isMutedRef.current = false;
    isCameraOnRef.current = false;
    setInCall(false);
    setIsMuted(false);
    setIsCameraOn(false);
    setSpeakingMap({});
    stopLocalTracks();
    closeAllPeers();
    if (wasInCall) {
      leaveCall();
    }
  }, [closeAllPeers, leaveCall, stopLocalTracks]);

  const toggleMute = useCallback(async () => {
    if (!inCallRef.current) return;
    const nextMuted = !isMutedRef.current;
    const stream = localStreamRef.current;
    const existingAudio = stream?.getAudioTracks()[0] ?? null;

    if (!nextMuted && !existingAudio) {
      const newTrack = await acquireAudioTrack();
      if (!newTrack) {
        onErrorRef.current?.("Could not access microphone.");
        return;
      }
      const targetStream = localStreamRef.current ?? new MediaStream();
      targetStream.addTrack(newTrack);
      localStreamRef.current = targetStream;
      syncLocalStreamState();

      for (const [peerId, pc] of peersRef.current.entries()) {
        const audioSender = pc.getSenders().find((s) => s.track?.kind === "audio");
        if (audioSender) {
          await audioSender.replaceTrack(newTrack);
        } else {
          pc.addTrack(newTrack, targetStream);
          await sendOfferToPeer(peerId, pc);
        }
      }
    } else if (existingAudio) {
      existingAudio.enabled = !nextMuted;
    }

    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);
    updateCallState({ muted: nextMuted, ...(nextMuted ? { speaking: false } : {}) });
  }, [acquireAudioTrack, sendOfferToPeer, syncLocalStreamState, updateCallState]);

  const toggleCamera = useCallback(async () => {
    if (!inCallRef.current) return;
    const nextCameraOn = !isCameraOnRef.current;
    const stream = localStreamRef.current ?? new MediaStream();
    localStreamRef.current = stream;

    if (nextCameraOn) {
      const videoTrack = await acquireVideoTrack();
      if (!videoTrack) {
        onErrorRef.current?.("Could not access camera.");
        return;
      }

      for (const oldTrack of stream.getVideoTracks()) {
        stream.removeTrack(oldTrack);
        try {
          oldTrack.stop();
        } catch {
          // ignore
        }
      }
      stream.addTrack(videoTrack);
      videoTrack.onended = () => {
        if (isCameraOnRef.current) {
          isCameraOnRef.current = false;
          setIsCameraOn(false);
          updateCallState({ cameraOn: false });
        }
      };
      syncLocalStreamState();

      for (const [peerId, pc] of peersRef.current.entries()) {
        const videoSender = pc
          .getSenders()
          .find((s) => s.track?.kind === "video" || s.track === null);
        if (videoSender && videoSender.track?.kind === "video") {
          await videoSender.replaceTrack(videoTrack);
        } else {
          pc.addTrack(videoTrack, stream);
          await sendOfferToPeer(peerId, pc);
        }
      }
    } else {
      for (const oldTrack of stream.getVideoTracks()) {
        oldTrack.onended = null;
        stream.removeTrack(oldTrack);
        try {
          oldTrack.stop();
        } catch {
          // ignore
        }
      }
      syncLocalStreamState();

      for (const pc of peersRef.current.values()) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (videoSender) {
          await videoSender.replaceTrack(null);
        }
      }
    }

    isCameraOnRef.current = nextCameraOn;
    setIsCameraOn(nextCameraOn);
    updateCallState({ cameraOn: nextCameraOn });
  }, [acquireVideoTrack, sendOfferToPeer, syncLocalStreamState, updateCallState]);

  // Handle incoming call RTC signals
  useEffect(() => {
    return subscribeRtcSignal(async (fromUserId, signal, channel) => {
      if (channel !== "call" || !inCallRef.current) return;

      if (signal.kind === "offer") {
        const pc = peersRef.current.get(fromUserId) ?? createPeerConnection(fromUserId);
        try {
          await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
          await flushPendingIce(fromUserId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (answer.sdp) {
            sendRtcSignal(fromUserId, { kind: "answer", sdp: answer.sdp }, "call");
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
            // Ignore stale ICE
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

  // Sync P2P connections with callParticipants
  useEffect(() => {
    if (!inCall) return;

    const participantIds = new Set(callParticipants.map((p) => p.userId));
    for (const peerId of Array.from(peersRef.current.keys())) {
      if (!participantIds.has(peerId)) {
        closePeer(peerId);
      }
    }

    for (const participant of callParticipants) {
      const peerId = participant.userId;
      if (peerId === currentUserId || peersRef.current.has(peerId)) continue;
      // Deterministic initiator avoids SDP glare
      if (currentUserId < peerId) {
        const pc = createPeerConnection(peerId);
        void sendOfferToPeer(peerId, pc);
      }
    }
  }, [
    callParticipants,
    closePeer,
    createPeerConnection,
    currentUserId,
    inCall,
    sendOfferToPeer,
  ]);

  const vadCtxRef = useRef<AudioContext | null>(null);
  const vadAnalysersRef = useRef<
    Map<
      string,
      {
        stream: MediaStream;
        trackId: string;
        analyser: AnalyserNode;
        source: MediaStreamAudioSourceNode;
        data: Uint8Array<ArrayBuffer>;
      }
    >
  >(new Map());

  // Voice activity detection (speaking ring indicator) — keep one AudioContext per call
  useEffect(() => {
    if (!inCall || typeof window === "undefined") {
      setSpeakingMap({});
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext;
    try {
      ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
    } catch {
      return;
    }
    vadCtxRef.current = ctx;

    let lastBroadcastSpeaking = false;
    let lastLocalVoiceAt = 0;

    const interval = window.setInterval(() => {
      const now = Date.now();
      const next: Record<string, boolean> = {};
      for (const [uid, entry] of vadAnalysersRef.current.entries()) {
        if (uid === currentUserId && isMutedRef.current) {
          next[uid] = false;
          continue;
        }
        entry.analyser.getByteTimeDomainData(entry.data);
        let sumSq = 0;
        for (let i = 0; i < entry.data.length; i++) {
          const norm = (entry.data[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / entry.data.length);
        const active = rms > SPEAKING_THRESHOLD;
        if (uid === currentUserId) {
          if (active) {
            lastLocalVoiceAt = now;
          }
          next[uid] = active || now - lastLocalVoiceAt < SPEAKING_HOLD_MS;
        } else {
          next[uid] = active;
        }
      }

      const localSpeakingNow = Boolean(next[currentUserId]) && !isMutedRef.current;
      if (localSpeakingNow !== lastBroadcastSpeaking) {
        lastBroadcastSpeaking = localSpeakingNow;
        updateCallState({ speaking: localSpeakingNow });
      }

      setSpeakingMap((prev) => {
        const prevKeys = Object.keys(prev);
        const nextKeys = Object.keys(next);
        if (
          prevKeys.length === nextKeys.length &&
          nextKeys.every((k) => Boolean(prev[k]) === Boolean(next[k]))
        ) {
          return prev;
        }
        return next;
      });
    }, 100);

    return () => {
      window.clearInterval(interval);
      if (lastBroadcastSpeaking && inCallRef.current) {
        updateCallState({ speaking: false });
      }
      for (const entry of vadAnalysersRef.current.values()) {
        try {
          entry.source.disconnect();
        } catch {
          // ignore
        }
      }
      vadAnalysersRef.current.clear();
      vadCtxRef.current = null;
      ctx.close().catch(() => {});
    };
  }, [currentUserId, inCall, updateCallState]);

  // Incrementally sync VAD analyser nodes without recreating AudioContext
  useEffect(() => {
    const ctx = vadCtxRef.current;
    if (!inCall || !ctx || ctx.state === "closed") return;

    const desired = new Map<string, MediaStream>();
    if (!isMuted && localStream && localStream.getAudioTracks().length > 0) {
      desired.set(currentUserId, localStream);
    }
    for (const [peerId, stream] of Object.entries(remoteStreams)) {
      if (stream.getAudioTracks().length > 0) {
        desired.set(peerId, stream);
      }
    }

    for (const [uid, entry] of Array.from(vadAnalysersRef.current.entries())) {
      const targetStream = desired.get(uid);
      const targetTrackId = targetStream?.getAudioTracks()[0]?.id ?? "";
      if (!targetStream || targetStream !== entry.stream || targetTrackId !== entry.trackId) {
        try {
          entry.source.disconnect();
        } catch {
          // ignore
        }
        vadAnalysersRef.current.delete(uid);
      }
    }

    for (const [uid, stream] of desired.entries()) {
      if (vadAnalysersRef.current.has(uid)) continue;
      const trackId = stream.getAudioTracks()[0]?.id ?? "";
      if (!trackId) continue;
      try {
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        vadAnalysersRef.current.set(uid, {
          stream,
          trackId,
          analyser,
          source,
          data: new Uint8Array(analyser.fftSize),
        });
      } catch {
        // Ignore streams that cannot be analysed
      }
    }
  }, [currentUserId, inCall, isMuted, localStream, remoteStreams]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopLocalTracks();
      closeAllPeers();
    };
  }, [closeAllPeers, stopLocalTracks]);

  return {
    inCall,
    isMuted,
    isCameraOn,
    localStream,
    remoteStreams,
    speakingMap,
    startCall,
    endCall,
    toggleMute,
    toggleCamera,
  };
}
