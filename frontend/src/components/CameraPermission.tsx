// CameraPermission - Component to request camera permission with error handling

import React from 'react';
import type { CameraPermissionState } from '../services/webrtc';

export interface CameraPermissionProps {
  permissionState: CameraPermissionState;
  error: Error | null;
  isLoading: boolean;
  onRequestPermission: () => void;
  className?: string;
}

export const CameraPermission: React.FC<CameraPermissionProps> = ({
  permissionState,
  error,
  isLoading,
  onRequestPermission,
  className = '',
}) => {
  // If permission granted, don't show anything
  if (permissionState === 'granted' && !error) {
    return null;
  }

  return (
    <div className={`flex flex-col items-center justify-center p-8 bg-gray-800 rounded-lg ${className}`}>
      {/* Camera Icon */}
      <div className="mb-4">
        {error || permissionState === 'denied' ? (
          <svg
            className="w-20 h-20 text-red-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
            />
          </svg>
        ) : (
          <svg
            className="w-20 h-20 text-blue-500"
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
        )}
      </div>

      {/* Title */}
      <h3 className="text-xl font-bold text-white mb-2">
        {error || permissionState === 'denied'
          ? 'Camera Access Denied'
          : 'Camera Permission Required'}
      </h3>

      {/* Message */}
      <p className="text-gray-300 text-center mb-6 max-w-md">
        {error ? (
          <span className="text-red-400">{error.message}</span>
        ) : permissionState === 'denied' ? (
          <>
            Camera permission was denied. Please enable camera access in your browser settings and try again.
            <br />
            <span className="text-sm text-gray-400 mt-2 block">
              Click the camera icon in your address bar or check browser settings.
            </span>
          </>
        ) : (
          'This game uses your camera for video acting mode. Click the button below to grant access.'
        )}
      </p>

      {/* Action Button */}
      {permissionState !== 'denied' && !error && (
        <button
          onClick={onRequestPermission}
          disabled={isLoading}
          className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors flex items-center gap-2"
        >
          {isLoading ? (
            <>
              <svg
                className="animate-spin h-5 w-5 text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                ></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              <span>Requesting Access...</span>
            </>
          ) : (
            <>
              <svg
                className="w-5 h-5"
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
              <span>Enable Camera</span>
            </>
          )}
        </button>
      )}

      {/* Help for denied permission */}
      {(permissionState === 'denied' || error) && (
        <div className="mt-4 p-4 bg-gray-700 rounded-lg max-w-md">
          <p className="text-sm text-gray-300 mb-2 font-semibold">How to enable camera:</p>
          <ul className="text-sm text-gray-400 space-y-1 list-disc list-inside">
            <li>Chrome: Click the camera icon in the address bar</li>
            <li>Firefox: Click the permissions icon (🔒) in the address bar</li>
            <li>Safari: Safari → Settings → Websites → Camera</li>
          </ul>
          <button
            onClick={onRequestPermission}
            className="mt-4 w-full px-4 py-2 bg-gray-600 hover:bg-gray-500 text-white rounded transition-colors"
          >
            Try Again
          </button>
        </div>
      )}
    </div>
  );
};

export default CameraPermission;

