// VideoStream - Component to display local or remote video stream

import React, { useEffect, useRef } from 'react';

export interface VideoStreamProps {
  stream: MediaStream | null;
  muted?: boolean;
  autoPlay?: boolean;
  mirror?: boolean; // Mirror for local stream (selfie view)
  className?: string;
  label?: string; // Label to display above video
  showLabel?: boolean;
}

export const VideoStream: React.FC<VideoStreamProps> = ({
  stream,
  muted = false,
  autoPlay = true,
  mirror = false,
  className = '',
  label = '',
  showLabel = true,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const videoElement = videoRef.current;
    if (!videoElement) return;

    if (stream) {
      console.log('[VideoStream] Setting stream:', stream.id);
      videoElement.srcObject = stream;
    } else {
      console.log('[VideoStream] Clearing stream');
      videoElement.srcObject = null;
    }

    return () => {
      if (videoElement) {
        videoElement.srcObject = null;
      }
    };
  }, [stream]);

  return (
    <div className={`relative ${className}`}>
      {showLabel && label && (
        <div className="absolute top-2 left-2 bg-black/60 text-white px-3 py-1 rounded-lg text-sm font-medium z-10">
          {label}
        </div>
      )}

      <video
        ref={videoRef}
        autoPlay={autoPlay}
        muted={muted}
        playsInline
        className={`w-full h-full object-cover rounded-lg ${
          mirror ? 'scale-x-[-1]' : ''
        }`}
        style={{
          backgroundColor: '#000',
        }}
      />

      {!stream && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-800 rounded-lg">
          <div className="text-center text-gray-400">
            <svg
              className="w-16 h-16 mx-auto mb-2 opacity-50"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
              />
            </svg>
            <p className="text-sm">No video stream</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default VideoStream;

