"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CameraState = "starting" | "live" | "denied" | "unsupported";

const cameraSupported = () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<CameraState>(() => (cameraSupported() ? "starting" : "unsupported"));

  useEffect(() => {
    if (!cameraSupported()) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    const video = videoRef.current;
    const stop = () => {
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (video) video.srcObject = null;
    };
    const start = () => navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(async (next) => {
        if (cancelled || stream || document.visibilityState === "hidden") {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = next;
        if (!video) return;
        video.srcObject = next;
        await video.play().catch(() => undefined);
        if (!cancelled) setState("live");
      })
      .catch(() => {
        if (!cancelled) setState("denied");
      });
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stop();
        setState("starting");
      } else if (!stream) void start();
    };
    void start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, []);

  const capture = useCallback((maxSide = 2000): HTMLCanvasElement | null => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas;
  }, []);

  return { videoRef, state, capture };
}
