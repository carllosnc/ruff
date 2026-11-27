import { useCallback, useEffect, useRef, useState } from "react";
import type {
  OnlineMember,
  PdfPresentationState,
  RtcChannel,
  RtcIceCandidate,
  RtcSignalPayload,
} from "../../shared/types";
import { getPdfJs, isPdfMagicBytes } from "../lib/pdfLoader";
import { ICE_SERVERS } from "../lib/webrtc";

export const MAX_PDF_PRESENTATION_BYTES = 50 * 1024 * 1024; // 50 MB
const CHUNK_SIZE = 16 * 1024;
const MAX_BUFFERED_AMOUNT = 256 * 1024;

interface UsePdfPresentationOptions {
  currentUserId: string;
  onlineMembers: OnlineMember[];
  pdfPresentation: PdfPresentationState | null;
  connected: boolean;
  startPdfPresentation: (
    id: string,
    fileName: string,
    fileSize: number,
    totalPages: number
  ) => void;
  setPdfPresentationPage: (page: number) => void;
  sendPdfPointer: (x: number, y: number, active: boolean) => void;
  stopPdfPresentation: () => void;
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

interface OutgoingPeer {
  pc: RTCPeerConnection;
  pendingCandidates: RtcIceCandidate[];
  remoteDescSet: boolean;
}

interface IncomingPeer {
  pc: RTCPeerConnection;
  pendingCandidates: RtcIceCandidate[];
  remoteDescSet: boolean;
  presentationId: string;
}

export function usePdfPresentation({
  currentUserId,
  onlineMembers,
  pdfPresentation,
  connected,
  startPdfPresentation,
  setPdfPresentationPage,
  sendPdfPointer,
  stopPdfPresentation,
  sendRtcSignal,
  subscribeRtcSignal,
  onError,
}: UsePdfPresentationOptions) {
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [preparing, setPreparing] = useState(false);

  const localBufferRef = useRef<{ id: string; buffer: ArrayBuffer } | null>(null);
  const outgoingPeersRef = useRef<Map<string, OutgoingPeer>>(new Map());
  const incomingPeerRef = useRef<IncomingPeer | null>(null);
  const pointerLastSentRef = useRef<number>(0);

  const pdfPresentationRef = useRef<PdfPresentationState | null>(pdfPresentation);
  pdfPresentationRef.current = pdfPresentation;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const sendRtcSignalRef = useRef(sendRtcSignal);
  sendRtcSignalRef.current = sendRtcSignal;

  const isPresenting = Boolean(
    pdfPresentation && pdfPresentation.presenterId === currentUserId
  );

  const closeOutgoingPeer = useCallback((userId: string) => {
    const peer = outgoingPeersRef.current.get(userId);
    if (!peer) return;
    peer.pc.onicecandidate = null;
    peer.pc.onconnectionstatechange = null;
    peer.pc.close();
    outgoingPeersRef.current.delete(userId);
  }, []);

  const closeIncomingPeer = useCallback(() => {
    const peer = incomingPeerRef.current;
    if (!peer) return;
    peer.pc.onicecandidate = null;
    peer.pc.ondatachannel = null;
    peer.pc.onconnectionstatechange = null;
    peer.pc.close();
    incomingPeerRef.current = null;
  }, []);

  const closeAllPeers = useCallback(() => {
    for (const userId of Array.from(outgoingPeersRef.current.keys())) {
      closeOutgoingPeer(userId);
    }
    closeIncomingPeer();
  }, [closeOutgoingPeer, closeIncomingPeer]);

  const sendBufferOverChannel = useCallback(
    async (dc: RTCDataChannel, buffer: ArrayBuffer) => {
      dc.binaryType = "arraybuffer";
      dc.bufferedAmountLowThreshold = 64 * 1024;
      let offset = 0;

      while (offset < buffer.byteLength) {
        if (dc.readyState !== "open") return;
        if (dc.bufferedAmount > MAX_BUFFERED_AMOUNT) {
          await new Promise<void>((resolve) => {
            const onLow = () => {
              dc.removeEventListener("bufferedamountlow", onLow);
              dc.removeEventListener("close", onClose);
              resolve();
            };
            const onClose = () => {
              dc.removeEventListener("bufferedamountlow", onLow);
              dc.removeEventListener("close", onClose);
              resolve();
            };
            dc.addEventListener("bufferedamountlow", onLow);
            dc.addEventListener("close", onClose);
          });
        }
        if (dc.readyState !== "open") return;
        const end = Math.min(offset + CHUNK_SIZE, buffer.byteLength);
        dc.send(buffer.slice(offset, end));
        offset = end;
      }

      if (dc.readyState === "open") {
        dc.send(JSON.stringify({ type: "DONE", totalBytes: buffer.byteLength }));
      }
    },
    []
  );

  const connectToViewer = useCallback(
    async (viewerId: string, presentationId: string, buffer: ArrayBuffer) => {
      if (viewerId === currentUserId) return;
      if (outgoingPeersRef.current.has(viewerId)) return;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const peer: OutgoingPeer = {
        pc,
        pendingCandidates: [],
        remoteDescSet: false,
      };
      outgoingPeersRef.current.set(viewerId, peer);

      const dc = pc.createDataChannel("pdf", { ordered: true });
      dc.onopen = () => {
        void sendBufferOverChannel(dc, buffer);
      };

      pc.onicecandidate = (event) => {
        if (!event.candidate) return;
        sendRtcSignalRef.current(
          viewerId,
          {
            kind: "ice",
            candidate: {
              candidate: event.candidate.candidate,
              sdpMid: event.candidate.sdpMid,
              sdpMLineIndex: event.candidate.sdpMLineIndex,
              usernameFragment: event.candidate.usernameFragment,
            },
            presentationId,
          },
          "pdf"
        );
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === "failed" ||
          pc.connectionState === "closed"
        ) {
          closeOutgoingPeer(viewerId);
        }
      };

      try {
        const offer = await pc.createOffer();
        if (outgoingPeersRef.current.get(viewerId) !== peer) return;
        await pc.setLocalDescription(offer);
        sendRtcSignalRef.current(
          viewerId,
          {
            kind: "offer",
            sdp: offer.sdp ?? "",
            presentationId,
          },
          "pdf"
        );
      } catch {
        closeOutgoingPeer(viewerId);
      }
    },
    [closeOutgoingPeer, currentUserId, sendBufferOverChannel]
  );

  // Handle incoming WebRTC signaling for PDF DataChannel
  useEffect(() => {
    const unsubscribe = subscribeRtcSignal((fromUserId, signal, channel) => {
      if (channel !== "pdf") return;

      const active = pdfPresentationRef.current;
      if (!active || signal.presentationId !== active.id) return;

      // Presenter receives answers & ICE from viewers
      if (active.presenterId === currentUserId) {
        const peer = outgoingPeersRef.current.get(fromUserId);
        if (!peer) return;

        if (signal.kind === "answer") {
          void (async () => {
            try {
              await peer.pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
              peer.remoteDescSet = true;
              for (const cand of peer.pendingCandidates) {
                await peer.pc.addIceCandidate(cand);
              }
              peer.pendingCandidates = [];
            } catch {
              closeOutgoingPeer(fromUserId);
            }
          })();
        } else if (signal.kind === "ice") {
          if (peer.remoteDescSet) {
            void peer.pc.addIceCandidate(signal.candidate).catch(() => {});
          } else {
            peer.pendingCandidates.push(signal.candidate);
          }
        }
        return;
      }

      // Viewer receives offer & ICE from presenter
      if (fromUserId !== active.presenterId) return;

      if (signal.kind === "offer") {
        closeIncomingPeer();
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        const incoming: IncomingPeer = {
          pc,
          pendingCandidates: [],
          remoteDescSet: false,
          presentationId: active.id,
        };
        incomingPeerRef.current = incoming;

        const chunks: ArrayBuffer[] = [];
        let receivedBytes = 0;
        const expectedBytes = Math.max(1, active.fileSize);

        pc.ondatachannel = (ev) => {
          const dc = ev.channel;
          dc.binaryType = "arraybuffer";
          dc.onmessage = (msgEv) => {
            if (incomingPeerRef.current !== incoming) return;
            if (typeof msgEv.data === "string") {
              try {
                const ctrl = JSON.parse(msgEv.data) as { type?: string };
                if (ctrl.type === "DONE") {
                  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
                  const merged = new Uint8Array(total);
                  let offset = 0;
                  for (const c of chunks) {
                    merged.set(new Uint8Array(c), offset);
                    offset += c.byteLength;
                  }
                  chunks.length = 0;
                  if (isPdfMagicBytes(merged.buffer)) {
                    setPdfBuffer(merged.buffer);
                    setDownloadProgress(1);
                  } else {
                    onErrorRef.current?.("Received invalid PDF file.");
                  }
                  closeIncomingPeer();
                }
              } catch {
                // Ignore malformed control message
              }
              return;
            }

            if (msgEv.data instanceof ArrayBuffer) {
              chunks.push(msgEv.data);
              receivedBytes += msgEv.data.byteLength;
              setDownloadProgress(Math.min(0.99, receivedBytes / expectedBytes));
            }
          };
        };

        pc.onicecandidate = (ev) => {
          if (!ev.candidate) return;
          sendRtcSignalRef.current(
            fromUserId,
            {
              kind: "ice",
              candidate: {
                candidate: ev.candidate.candidate,
                sdpMid: ev.candidate.sdpMid,
                sdpMLineIndex: ev.candidate.sdpMLineIndex,
                usernameFragment: ev.candidate.usernameFragment,
              },
              presentationId: active.id,
            },
            "pdf"
          );
        };

        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "failed" || pc.connectionState === "closed") {
            if (incomingPeerRef.current === incoming) {
              closeIncomingPeer();
            }
          }
        };

        void (async () => {
          try {
            await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
            incoming.remoteDescSet = true;
            for (const cand of incoming.pendingCandidates) {
              await pc.addIceCandidate(cand);
            }
            incoming.pendingCandidates = [];
            const answer = await pc.createAnswer();
            if (incomingPeerRef.current !== incoming) return;
            await pc.setLocalDescription(answer);
            sendRtcSignalRef.current(
              fromUserId,
              {
                kind: "answer",
                sdp: answer.sdp ?? "",
                presentationId: active.id,
              },
              "pdf"
            );
          } catch {
            closeIncomingPeer();
          }
        })();
      } else if (signal.kind === "ice") {
        const incoming = incomingPeerRef.current;
        if (!incoming || incoming.presentationId !== active.id) return;
        if (incoming.remoteDescSet) {
          void incoming.pc.addIceCandidate(signal.candidate).catch(() => {});
        } else {
          incoming.pendingCandidates.push(signal.candidate);
        }
      }
    });

    return unsubscribe;
  }, [closeIncomingPeer, closeOutgoingPeer, currentUserId, subscribeRtcSignal]);

  // Presenter: push PDF to all online members (including late joiners)
  useEffect(() => {
    const local = localBufferRef.current;
    if (
      !pdfPresentation ||
      pdfPresentation.presenterId !== currentUserId ||
      !local ||
      local.id !== pdfPresentation.id
    ) {
      return;
    }

    const onlineSet = new Set(onlineMembers.map((m) => m.userId));
    for (const viewerId of Array.from(outgoingPeersRef.current.keys())) {
      if (!onlineSet.has(viewerId)) {
        closeOutgoingPeer(viewerId);
      }
    }

    for (const member of onlineMembers) {
      if (member.userId !== currentUserId && !outgoingPeersRef.current.has(member.userId)) {
        void connectToViewer(member.userId, pdfPresentation.id, local.buffer);
      }
    }
  }, [closeOutgoingPeer, connectToViewer, currentUserId, onlineMembers, pdfPresentation]);

  // Cleanup when presentation ends or changes
  useEffect(() => {
    if (!pdfPresentation) {
      closeAllPeers();
      localBufferRef.current = null;
      setPdfBuffer(null);
      setDownloadProgress(0);
      return;
    }

    if (pdfPresentation.presenterId !== currentUserId) {
      if (localBufferRef.current) {
        localBufferRef.current = null;
      }
      if (
        incomingPeerRef.current &&
        incomingPeerRef.current.presentationId !== pdfPresentation.id
      ) {
        closeIncomingPeer();
        setPdfBuffer(null);
        setDownloadProgress(0);
      }
    }
  }, [closeAllPeers, closeIncomingPeer, currentUserId, pdfPresentation]);

  const startPresentation = useCallback(
    async (file: File) => {
      if (!connected) {
        onErrorRef.current?.("Not connected to room.");
        return;
      }
      const lower = file.name.toLowerCase();
      if (file.type !== "application/pdf" && !lower.endsWith(".pdf")) {
        onErrorRef.current?.("Please select a valid PDF file.");
        return;
      }
      if (file.size <= 0 || file.size > MAX_PDF_PRESENTATION_BYTES) {
        onErrorRef.current?.("PDF file must be between 1 byte and 50 MB.");
        return;
      }

      setPreparing(true);
      try {
        const buffer = await file.arrayBuffer();
        if (!isPdfMagicBytes(buffer)) {
          onErrorRef.current?.("Selected file is not a valid PDF.");
          return;
        }

        const pdfjs = await getPdfJs();
        const loadingTask = pdfjs.getDocument({ data: buffer.slice(0) });
        const doc = await loadingTask.promise;
        const totalPages = Math.max(1, doc.numPages);
        await loadingTask.destroy();

        const id = crypto.randomUUID();
        localBufferRef.current = { id, buffer };
        setPdfBuffer(buffer);
        setDownloadProgress(1);
        startPdfPresentation(id, file.name, file.size, totalPages);
      } catch {
        onErrorRef.current?.("Could not open PDF file.");
      } finally {
        setPreparing(false);
      }
    },
    [connected, startPdfPresentation]
  );

  const stopPresentation = useCallback(() => {
    closeAllPeers();
    localBufferRef.current = null;
    setPdfBuffer(null);
    setDownloadProgress(0);
    stopPdfPresentation();
  }, [closeAllPeers, stopPdfPresentation]);

  const updatePointer = useCallback(
    (x: number, y: number, active: boolean) => {
      if (!isPresenting) return;
      const now = Date.now();
      if (active && now - pointerLastSentRef.current < 33) return;
      pointerLastSentRef.current = now;
      sendPdfPointer(x, y, active);
    },
    [isPresenting, sendPdfPointer]
  );

  useEffect(() => {
    return () => {
      closeAllPeers();
    };
  }, [closeAllPeers]);

  return {
    pdfBuffer,
    downloadProgress,
    preparing,
    isPresenting,
    startPresentation,
    stopPresentation,
    changePage: setPdfPresentationPage,
    updatePointer,
  };
}
