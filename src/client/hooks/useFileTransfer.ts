import { useCallback, useEffect, useRef, useState } from "react";
import type { P2PFileMeta, RtcChannel, RtcSignalPayload } from "../../shared/types";
import {
  FILE_CHUNK_SIZE,
  FILE_OFFER_TIMEOUT_MS,
  MAX_BLOB_FALLBACK_BYTES,
  type RoomFileItem,
} from "../lib/fileTransfer";
import { ICE_SERVERS } from "../lib/webrtc";

export type TransferStatus =
  | "idle"
  | "connecting"
  | "transferring"
  | "completed"
  | "error"
  | "unavailable"
  | "cancelled";

export interface FileTransferState {
  fileId: string;
  fileName: string;
  status: TransferStatus;
  progress: number;
  bytesReceived: number;
  totalBytes: number;
  speedBps: number;
  error?: string;
  streamingToDisk?: boolean;
}

export interface DownloadQueueState {
  active: boolean;
  completedCount: number;
  totalCount: number;
  currentFileId: string | null;
  currentFileName: string | null;
  overallProgress: number;
  speedBps: number;
  justCompleted: boolean;
}

interface UseFileTransferOptions {
  roomId: string;
  currentUserId: string;
  sendRtcSignal: (targetUserId: string, signal: RtcSignalPayload, channel?: RtcChannel) => void;
  subscribeRtcSignal: (
    listener: (fromUserId: string, signal: RtcSignalPayload, channel: RtcChannel) => void
  ) => () => void;
}

interface OutgoingPeerSession {
  pc: RTCPeerConnection;
  cancelled: boolean;
}

interface IncomingPeerSession {
  pc: RTCPeerConnection;
  dc: RTCDataChannel | null;
  fileId: string;
  transferId: string;
  cancel: () => void;
}

interface SavePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
  }) => Promise<FileSystemFileHandle>;
  showDirectoryPicker?: (options?: {
    mode?: "read" | "readwrite";
  }) => Promise<FileSystemDirectoryHandle>;
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}

export function useFileTransfer({
  roomId,
  currentUserId,
  sendRtcSignal,
  subscribeRtcSignal,
}: UseFileTransferOptions) {
  const [transfers, setTransfers] = useState<Record<string, FileTransferState>>({});
  const [unavailableFileIds, setUnavailableFileIds] = useState<Set<string>>(new Set());
  const [queueState, setQueueState] = useState<DownloadQueueState>({
    active: false,
    completedCount: 0,
    totalCount: 0,
    currentFileId: null,
    currentFileName: null,
    overallProgress: 0,
    speedBps: 0,
    justCompleted: false,
  });

  const localFilesRef = useRef<Map<string, File>>(new Map());
  const outgoingSessionsRef = useRef<Map<string, OutgoingPeerSession>>(new Map());
  const incomingSessionsRef = useRef<Map<string, IncomingPeerSession>>(new Map());
  const queueCancelledRef = useRef(false);
  const queueCompleteTimerRef = useRef<number | undefined>(undefined);

  const cleanupAllSessions = useCallback(() => {
    queueCancelledRef.current = true;
    for (const session of outgoingSessionsRef.current.values()) {
      session.cancelled = true;
      session.pc.close();
    }
    outgoingSessionsRef.current.clear();

    for (const session of incomingSessionsRef.current.values()) {
      session.cancel();
    }
    incomingSessionsRef.current.clear();
  }, []);

  useEffect(() => {
    localFilesRef.current.clear();
    setTransfers({});
    setUnavailableFileIds(new Set());
    setQueueState({
      active: false,
      completedCount: 0,
      totalCount: 0,
      currentFileId: null,
      currentFileName: null,
      overallProgress: 0,
      speedBps: 0,
      justCompleted: false,
    });
    return () => {
      cleanupAllSessions();
      if (queueCompleteTimerRef.current !== undefined) {
        window.clearTimeout(queueCompleteTimerRef.current);
      }
    };
  }, [roomId, cleanupAllSessions]);

  const registerFiles = useCallback((files: File[]): P2PFileMeta[] => {
    return files.map((file) => {
      const id = crypto.randomUUID();
      localFilesRef.current.set(id, file);
      return {
        id,
        name: file.name,
        size: file.size,
        mimeType: file.type || "application/octet-stream",
      };
    });
  }, []);

  const hasLocalFile = useCallback((fileId: string) => {
    return localFilesRef.current.has(fileId);
  }, []);

  const removeFilesByIds = useCallback((fileIds: string[]) => {
    for (const fileId of fileIds) {
      localFilesRef.current.delete(fileId);
      const incoming = incomingSessionsRef.current.get(fileId);
      if (incoming) {
        incoming.cancel();
        incomingSessionsRef.current.delete(fileId);
      }
      for (const [key, session] of outgoingSessionsRef.current.entries()) {
        if (key.endsWith(`:${fileId}`)) {
          session.cancelled = true;
          session.pc.close();
          outgoingSessionsRef.current.delete(key);
        }
      }
    }
  }, []);

  // Handle incoming WebRTC signaling for both sender and receiver roles
  useEffect(() => {
    const unsubscribe = subscribeRtcSignal(async (fromUserId, signal, channel) => {
      if (channel !== "file") return;
      const transferId = signal.transferId;
      const fileId = signal.fileId;
      if (!transferId || !fileId) return;

      if (signal.kind === "offer") {
        // Multi-tab safety: only the tab holding this fileId responds to the offer
        const localFile = localFilesRef.current.get(fileId);
        if (!localFile) return;

        const sessionKey = `${transferId}:${fileId}`;
        const existing = outgoingSessionsRef.current.get(sessionKey);
        if (existing) {
          existing.cancelled = true;
          existing.pc.close();
        }

        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        const session: OutgoingPeerSession = { pc, cancelled: false };
        outgoingSessionsRef.current.set(sessionKey, session);

        pc.onicecandidate = (ev) => {
          if (ev.candidate && !session.cancelled) {
            sendRtcSignal(
              fromUserId,
              {
                kind: "ice",
                candidate: {
                  candidate: ev.candidate.candidate,
                  sdpMid: ev.candidate.sdpMid,
                  sdpMLineIndex: ev.candidate.sdpMLineIndex,
                  usernameFragment: ev.candidate.usernameFragment,
                },
                fileId,
                transferId,
              },
              "file"
            );
          }
        };

        const cleanupOutgoing = () => {
          session.cancelled = true;
          pc.onicecandidate = null;
          pc.onconnectionstatechange = null;
          pc.ondatachannel = null;
          outgoingSessionsRef.current.delete(sessionKey);
          try {
            pc.close();
          } catch {
            // ignore
          }
        };

        pc.onconnectionstatechange = () => {
          if (
            pc.connectionState === "failed" ||
            pc.connectionState === "closed" ||
            pc.connectionState === "disconnected"
          ) {
            cleanupOutgoing();
          }
        };

        pc.ondatachannel = (ev) => {
          const dc = ev.channel;
          dc.binaryType = "arraybuffer";
          dc.bufferedAmountLowThreshold = 256 * 1024;
          dc.onclose = () => {
            cleanupOutgoing();
          };

          dc.onopen = async () => {
            try {
              dc.send(
                JSON.stringify({
                  type: "META",
                  fileId,
                  name: localFile.name,
                  size: localFile.size,
                })
              );

              let offset = 0;
              while (offset < localFile.size) {
                if (session.cancelled || dc.readyState !== "open") return;
                if (dc.bufferedAmount > 1024 * 1024) {
                  await new Promise<void>((resolve) => {
                    const onLow = () => {
                      dc.removeEventListener("bufferedamountlow", onLow);
                      resolve();
                    };
                    dc.addEventListener("bufferedamountlow", onLow);
                    window.setTimeout(resolve, 150);
                  });
                }
                if (session.cancelled || dc.readyState !== "open") return;
                const slice = localFile.slice(offset, offset + FILE_CHUNK_SIZE);
                const buffer = await slice.arrayBuffer();
                dc.send(buffer);
                offset += buffer.byteLength;
              }

              if (!session.cancelled && dc.readyState === "open") {
                dc.send(JSON.stringify({ type: "DONE", fileId }));
                // Allow the receiver to process DONE and close, then force-close to free RTCPeerConnection.
                window.setTimeout(cleanupOutgoing, 2000);
              }
            } catch {
              if (dc.readyState === "open") {
                dc.send(JSON.stringify({ type: "ERROR", message: "Sender read error" }));
              }
              window.setTimeout(cleanupOutgoing, 500);
            }
          };
        };

        try {
          await pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (answer.sdp) {
            sendRtcSignal(
              fromUserId,
              { kind: "answer", sdp: answer.sdp, fileId, transferId },
              "file"
            );
          }
        } catch {
          session.cancelled = true;
          pc.close();
          outgoingSessionsRef.current.delete(sessionKey);
        }
        return;
      }

      if (signal.kind === "answer") {
        const incoming = incomingSessionsRef.current.get(fileId);
        if (!incoming || incoming.transferId !== transferId) return;
        try {
          await incoming.pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
        } catch {
          // Ignore stale SDP answer
        }
        return;
      }

      if (signal.kind === "ice") {
        const incoming = incomingSessionsRef.current.get(fileId);
        if (incoming && incoming.transferId === transferId) {
          try {
            await incoming.pc.addIceCandidate(signal.candidate);
          } catch {
            // Ignore late ICE candidate
          }
          return;
        }
        const outgoing = outgoingSessionsRef.current.get(`${transferId}:${fileId}`);
        if (outgoing) {
          try {
            await outgoing.pc.addIceCandidate(signal.candidate);
          } catch {
            // Ignore late ICE candidate
          }
        }
      }
    });

    return unsubscribe;
  }, [subscribeRtcSignal, sendRtcSignal]);

  const updateTransfer = useCallback(
    (fileId: string, patch: Partial<FileTransferState> & { fileName: string; totalBytes: number }) => {
      setTransfers((prev) => {
        const base: FileTransferState = prev[fileId] ?? {
          fileId,
          fileName: patch.fileName,
          status: "idle",
          progress: 0,
          bytesReceived: 0,
          totalBytes: patch.totalBytes,
          speedBps: 0,
        };
        return {
          ...prev,
          [fileId]: {
            ...base,
            ...patch,
          },
        };
      });
    },
    []
  );

  const downloadFileInternal = useCallback(
    async (
      item: RoomFileItem,
      allowSavePicker: boolean,
      targetDirHandle?: FileSystemDirectoryHandle | null,
      usedNames?: Set<string>
    ): Promise<boolean> => {
      const { file, senderId } = item;

      // Local fast-path: if the current user still has this file in memory, save directly
      if (senderId === currentUserId) {
        const local = localFilesRef.current.get(file.id);
        if (!local) {
          setUnavailableFileIds((prev) => new Set(prev).add(file.id));
          updateTransfer(file.id, {
            fileName: file.name,
            totalBytes: file.size,
            status: "unavailable",
            progress: 0,
            error: "File is no longer in memory",
          });
          return false;
        }
        triggerBlobDownload(local, file.name);
        updateTransfer(file.id, {
          fileName: file.name,
          totalBytes: file.size,
          bytesReceived: file.size,
          progress: 100,
          speedBps: 0,
          status: "completed",
        });
        return true;
      }

      // Cancel any existing attempt for the same fileId
      const existing = incomingSessionsRef.current.get(file.id);
      if (existing) {
        existing.cancel();
        incomingSessionsRef.current.delete(file.id);
      }

      let writableStream: FileSystemWritableFileStream | null = null;
      const pickerWin = window as SavePickerWindow;

      if (targetDirHandle) {
        try {
          const baseName = file.name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "_") || "download";
          let candidateName = baseName;
          if (usedNames) {
            let suffix = 1;
            const dotIdx = baseName.lastIndexOf(".");
            const stem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName;
            const ext = dotIdx > 0 ? baseName.slice(dotIdx) : "";
            while (usedNames.has(candidateName)) {
              candidateName = `${stem} (${suffix++})${ext}`;
            }
            usedNames.add(candidateName);
          }
          const handle = await targetDirHandle.getFileHandle(candidateName, { create: true });
          writableStream = await handle.createWritable();
        } catch {
          writableStream = null;
        }
      } else {
        const canUsePicker = allowSavePicker && typeof pickerWin.showSaveFilePicker === "function";
        if (canUsePicker) {
          try {
            const handle = await pickerWin.showSaveFilePicker!({ suggestedName: file.name });
            writableStream = await handle.createWritable();
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              return false;
            }
            writableStream = null;
          }
        }
      }

      if (!writableStream && file.size > MAX_BLOB_FALLBACK_BYTES) {
        updateTransfer(file.id, {
          fileName: file.name,
          totalBytes: file.size,
          status: "error",
          progress: 0,
          error: "File exceeds 500 MB in-memory limit for this browser",
        });
        return false;
      }

      const transferId = crypto.randomUUID();
      updateTransfer(file.id, {
        fileName: file.name,
        totalBytes: file.size,
        bytesReceived: 0,
        progress: 0,
        speedBps: 0,
        status: "connecting",
        error: undefined,
        streamingToDisk: Boolean(writableStream),
      });

      return await new Promise<boolean>((resolve) => {
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        const dc = pc.createDataChannel(`file:${file.id}`, { ordered: true });
        dc.binaryType = "arraybuffer";

        const chunks: Uint8Array<ArrayBuffer>[] = [];
        let bytesReceived = 0;
        let settled = false;
        let writeChain = Promise.resolve();
        let lastSpeedTime = performance.now();
        let lastSpeedBytes = 0;
        let lastUiUpdateTime = 0;
        let currentSpeed = 0;
        let offerTimeout: number | undefined;

        const cleanup = () => {
          if (offerTimeout !== undefined) window.clearTimeout(offerTimeout);
          incomingSessionsRef.current.delete(file.id);
          chunks.length = 0;
          pc.onicecandidate = null;
          pc.oniceconnectionstatechange = null;
          dc.onopen = null;
          dc.onerror = null;
          dc.onmessage = null;
          try {
            dc.close();
          } catch {
            // ignore
          }
          try {
            pc.close();
          } catch {
            // ignore
          }
        };

        const finish = async (ok: boolean, status: TransferStatus, errorMsg?: string) => {
          if (settled) return;
          settled = true;
          cleanup();

          if (!ok && writableStream) {
            try {
              await writableStream.abort();
            } catch {
              // ignore
            }
          }

          if (status === "unavailable") {
            setUnavailableFileIds((prev) => new Set(prev).add(file.id));
          }

          updateTransfer(file.id, {
            fileName: file.name,
            totalBytes: file.size,
            bytesReceived: ok ? file.size : bytesReceived,
            progress: ok ? 100 : file.size > 0 ? Math.round((bytesReceived / file.size) * 100) : 0,
            speedBps: 0,
            status,
            error: errorMsg,
            streamingToDisk: Boolean(writableStream),
          });
          resolve(ok);
        };

        const cancel = () => {
          void finish(false, "cancelled");
        };

        incomingSessionsRef.current.set(file.id, {
          pc,
          dc,
          fileId: file.id,
          transferId,
          cancel,
        });

        offerTimeout = window.setTimeout(() => {
          if (!settled && dc.readyState !== "open") {
            void finish(false, "unavailable", "Sender did not respond (file unavailable)");
          }
        }, FILE_OFFER_TIMEOUT_MS);

        pc.onicecandidate = (ev) => {
          if (ev.candidate && !settled) {
            sendRtcSignal(
              senderId,
              {
                kind: "ice",
                candidate: {
                  candidate: ev.candidate.candidate,
                  sdpMid: ev.candidate.sdpMid,
                  sdpMLineIndex: ev.candidate.sdpMLineIndex,
                  usernameFragment: ev.candidate.usernameFragment,
                },
                fileId: file.id,
                transferId,
              },
              "file"
            );
          }
        };

        pc.oniceconnectionstatechange = () => {
          if (pc.iceConnectionState === "failed" && !settled) {
            void finish(false, "error", "P2P connection failed (NAT/firewall)");
          }
        };

        dc.onopen = () => {
          if (offerTimeout !== undefined) {
            window.clearTimeout(offerTimeout);
            offerTimeout = undefined;
          }
          updateTransfer(file.id, {
            fileName: file.name,
            totalBytes: file.size,
            status: "transferring",
            streamingToDisk: Boolean(writableStream),
          });
        };

        dc.onerror = () => {
          void finish(false, "error", "Data channel error");
        };

        dc.onmessage = (ev) => {
          if (settled) return;

          if (typeof ev.data === "string") {
            try {
              const ctrl = JSON.parse(ev.data) as { type: string; message?: string };
              if (ctrl.type === "DONE") {
                writeChain = writeChain.then(async () => {
                  if (settled) return;
                  if (writableStream) {
                    await writableStream.close();
                  } else {
                    const blob = new Blob(chunks, {
                      type: file.mimeType || "application/octet-stream",
                    });
                    triggerBlobDownload(blob, file.name);
                  }
                  await finish(true, "completed");
                });
              } else if (ctrl.type === "ERROR") {
                void finish(false, "error", ctrl.message || "Transfer failed");
              }
            } catch {
              // ignore malformed control frame
            }
            return;
          }

          if (ev.data instanceof ArrayBuffer) {
            const buf = new Uint8Array(ev.data);
            bytesReceived += buf.byteLength;

            if (writableStream) {
              const ws = writableStream;
              writeChain = writeChain.then(() => ws.write(buf));
            } else {
              chunks.push(buf);
            }

            const now = performance.now();
            const elapsed = (now - lastSpeedTime) / 1000;
            if (elapsed >= 0.25) {
              currentSpeed = (bytesReceived - lastSpeedBytes) / elapsed;
              lastSpeedTime = now;
              lastSpeedBytes = bytesReceived;
            }

            if (now - lastUiUpdateTime >= 120 || bytesReceived >= file.size) {
              lastUiUpdateTime = now;
              const progress =
                file.size > 0
                  ? Math.min(99, Math.round((bytesReceived / file.size) * 100))
                  : 100;

              updateTransfer(file.id, {
                fileName: file.name,
                totalBytes: file.size,
                bytesReceived,
                progress,
                speedBps: currentSpeed,
                status: "transferring",
                streamingToDisk: Boolean(writableStream),
              });
            }
          }
        };

        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            if (!settled && offer.sdp) {
              sendRtcSignal(
                senderId,
                { kind: "offer", sdp: offer.sdp, fileId: file.id, transferId },
                "file"
              );
            }
          })
          .catch(() => {
            void finish(false, "error", "Failed to start P2P connection");
          });
      });
    },
    [currentUserId, sendRtcSignal, updateTransfer]
  );

  const downloadFile = useCallback(
    async (item: RoomFileItem) => {
      return await downloadFileInternal(item, true);
    },
    [downloadFileInternal]
  );

  const downloadAll = useCallback(
    async (items: RoomFileItem[]) => {
      if (items.length === 0) return;
      queueCancelledRef.current = false;
      if (queueCompleteTimerRef.current !== undefined) {
        window.clearTimeout(queueCompleteTimerRef.current);
      }

      // Stream all remote files directly to a chosen directory when supported, avoiding 500 MB RAM buffers.
      let targetDirHandle: FileSystemDirectoryHandle | null = null;
      const hasRemoteItems = items.some((it) => it.senderId !== currentUserId);
      const pickerWin = window as SavePickerWindow;
      if (hasRemoteItems && typeof pickerWin.showDirectoryPicker === "function") {
        try {
          targetDirHandle = await pickerWin.showDirectoryPicker({ mode: "readwrite" });
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          targetDirHandle = null;
        }
      }
      const usedNames = new Set<string>();

      setQueueState({
        active: true,
        completedCount: 0,
        totalCount: items.length,
        currentFileId: items[0].file.id,
        currentFileName: items[0].file.name,
        overallProgress: 0,
        speedBps: 0,
        justCompleted: false,
      });

      let completed = 0;
      for (let i = 0; i < items.length; i++) {
        if (queueCancelledRef.current) break;
        const item = items[i];
        setQueueState((prev) => ({
          ...prev,
          active: true,
          completedCount: completed,
          totalCount: items.length,
          currentFileId: item.file.id,
          currentFileName: item.file.name,
          overallProgress: Math.round((completed / items.length) * 100),
        }));

        const ok = await downloadFileInternal(item, false, targetDirHandle, usedNames);
        if (ok) completed += 1;
      }

      const wasCancelled = queueCancelledRef.current;
      setQueueState({
        active: false,
        completedCount: completed,
        totalCount: items.length,
        currentFileId: null,
        currentFileName: null,
        overallProgress: wasCancelled ? 0 : 100,
        speedBps: 0,
        justCompleted: !wasCancelled && completed > 0,
      });

      if (!wasCancelled && completed > 0) {
        queueCompleteTimerRef.current = window.setTimeout(() => {
          setQueueState((prev) => ({ ...prev, justCompleted: false }));
          queueCompleteTimerRef.current = undefined;
        }, 2800);
      }
    },
    [downloadFileInternal]
  );

  const cancelTransfer = useCallback((fileId: string) => {
    const session = incomingSessionsRef.current.get(fileId);
    if (session) {
      session.cancel();
    }
  }, []);

  const cancelAll = useCallback(() => {
    queueCancelledRef.current = true;
    for (const session of incomingSessionsRef.current.values()) {
      session.cancel();
    }
    setQueueState({
      active: false,
      completedCount: 0,
      totalCount: 0,
      currentFileId: null,
      currentFileName: null,
      overallProgress: 0,
      speedBps: 0,
      justCompleted: false,
    });
  }, []);

  return {
    transfers,
    unavailableFileIds,
    queueState,
    registerFiles,
    hasLocalFile,
    removeFilesByIds,
    downloadFile,
    downloadAll,
    cancelTransfer,
    cancelAll,
  };
}
