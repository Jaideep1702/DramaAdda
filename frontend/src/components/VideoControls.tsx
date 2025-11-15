// VideoControls - Component for controlling video/drawing mode toggle

import React from 'react';
import type { ConnectionState } from '../hooks/useWebRTC';

export interface VideoControlsProps {
  isVideoMode: boolean;
  onToggleMode: (isVideo: boolean) => void;
  isConnected: boolean;
  connectionState: ConnectionState;
  canUseVideo: boolean; // Whether camera is available
  className?: string;
}

export const VideoControls: React.FC<VideoControlsProps> = ({
  isVideoMode,
  onToggleMode,
  isConnected,
  connectionState,
  canUseVideo,
  className = '',
}) => {
  const getConnectionStatusInfo = () => {
    switch (connectionState) {
      case 'connected':
        return { text: 'Connected', color: 'text-green-400', icon: '✓' };
      case 'connecting':
        return { text: 'Connecting...', color: 'text-yellow-400', icon: '⏳' };
      case 'failed':
        return { text: 'Failed', color: 'text-red-400', icon: '✗' };
      case 'disconnected':
      default:
        return { text: 'Disconnected', color: 'text-gray-400', icon: '○' };
    }
  };

  const statusInfo = getConnectionStatusInfo();

  return (
    <div className={`flex items-center gap-4 p-4 bg-gray-800 rounded-lg ${className}`}>
      {/* Mode Toggle */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-400 font-medium">Mode:</span>
        <div className="flex bg-gray-700 rounded-lg p-1">
          {/* Video Mode Button */}
          <button
            onClick={() => onToggleMode(true)}
            disabled={!canUseVideo}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
              isVideoMode
                ? 'bg-blue-600 text-white shadow-lg'
                : canUseVideo
                ? 'text-gray-300 hover:text-white hover:bg-gray-600'
                : 'text-gray-500 cursor-not-allowed'
            }`}
            title={canUseVideo ? 'Switch to video mode' : 'Camera not available'}
          >
            <svg
              className="w-4 h-4"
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
            Video
          </button>

          {/* Drawing Mode Button */}
          <button
            onClick={() => onToggleMode(false)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${
              !isVideoMode
                ? 'bg-purple-600 text-white shadow-lg'
                : 'text-gray-300 hover:text-white hover:bg-gray-600'
            }`}
            title="Switch to drawing mode"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
              />
            </svg>
            Drawing
          </button>
        </div>
      </div>

      {/* Connection Status (shown in video mode) */}
      {isVideoMode && (
        <>
          <div className="h-8 w-px bg-gray-600"></div>
          <div className="flex items-center gap-2">
            <div className={`flex items-center gap-2 ${statusInfo.color}`}>
              <span className="text-lg">{statusInfo.icon}</span>
              <span className="text-sm font-medium">{statusInfo.text}</span>
            </div>

            {/* Connection Quality Indicator */}
            {isConnected && (
              <div className="flex items-center gap-1 ml-2">
                <div className="w-1 h-3 bg-green-500 rounded-sm"></div>
                <div className="w-1 h-4 bg-green-500 rounded-sm"></div>
                <div className="w-1 h-5 bg-green-500 rounded-sm"></div>
                <div className="w-1 h-6 bg-green-500 rounded-sm"></div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Help Text */}
      {!canUseVideo && (
        <div className="ml-auto text-xs text-gray-500 italic">
          Camera unavailable - using drawing mode
        </div>
      )}
    </div>
  );
};

export default VideoControls;

