import type { Ad } from '../types';

export function adStatus(ad: Ad) {
  if (!ad.isActive) return 'closed';
  if (ad.isVerified) return ad.availableQuantity > 0 ? 'verified' : 'sold out';
  return ad.rejectionReason ? 'rejected' : 'waiting';
}
