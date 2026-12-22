export type Role = 'farmer' | 'buyer' | 'representative';
export type Person = { _id: string; name: string; role?: Role; email?: string; contactNumber?: string };

export type Ad = {
  _id: string;
  cropName: string;
  quantity: number;
  availableQuantity: number;
  pricePerKg: number;
  harvestTime: string;
  farmLocation: { village: string; district: string; state: string };
  description: string;
  images: string[];
  isVerified: boolean;
  isActive: boolean;
  rejectionReason: string | null;
  verifiedBy: Person | null;
  farmerId: Person | null;
  createdAt: string;
  market?: { average: number; lowest: number; highest: number; listings: number } | null;
};

export type OfferStatus = 'pending' | 'countered' | 'accepted' | 'rejected' | 'withdrawn';
export type Offer = {
  _id: string;
  adId: Pick<Ad, '_id' | 'cropName' | 'pricePerKg' | 'availableQuantity' | 'farmLocation' | 'farmerId'> | null;
  buyerId: Person | null;
  offerPrice: number;
  quantity: number;
  status: OfferStatus;
  history: { by: 'buyer' | 'farmer'; price: number; quantity: number; at: string }[];
  createdAt: string;
};

export type OrderStatus = 'confirmed' | 'dispatched' | 'delivered' | 'cancelled';
export type Order = {
  _id: string;
  adId: string;
  cropName: string;
  quantity: number;
  pricePerKg: number;
  total: number;
  status: OrderStatus;
  paymentStatus: 'unpaid' | 'paid';
  buyerId: Person | null;
  farmerId: Person | null;
  createdAt: string;
};

export type Notification = { _id: string; type: 'offer' | 'order' | 'listing' | 'message' | 'job'; text: string; link: string; read: boolean; createdAt: string };

export type Series = { label: string; values: number[] };
export type Stats = {
  totals: { value: number; kg: number; orders: number; waiting: number; verified: number; rejected: number; verifiedByMe: number };
  byMonth: { month: string; value: number; count: number }[];
  series: Series[];
  byCrop?: { label: string; value: number; kg: number }[];
  byState?: { label: string; value: number }[];
  offers?: Partial<Record<OfferStatus, number>>;
};

export type Message = { _id: string; senderId: Person | null; text: string; timestamp: string };
export type Chat = { _id: string; participants: Person[]; adId: { _id: string; cropName: string } | null; lastMessage: Pick<Message, 'text'> | null; updatedAt: string };
export type ChatPage = Chat & { messages: Message[]; hasMore: boolean };

export type Job = { _id: string; title: string; companyName: string; description: string; salary: string; createdBy: Person | null; createdAt: string };
export type Application = { _id: string; status: 'applied' | 'reviewed' | 'accepted' | 'rejected'; applicantId: Person | null; createdAt: string };
