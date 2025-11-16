export interface WSPeerTargetedMessage {
  type: 'webrtc_offer' | 'webrtc_answer' | 'ice_candidate';
  from?: string;
  to?: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

