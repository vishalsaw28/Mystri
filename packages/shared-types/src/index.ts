export type UserRole = "worker" | "consumer" | "admin";

export interface User {
  id: string;
  phone: string;
  role: UserRole | null;
  name: string | null;
  profileCompleted: boolean;
  isActive: boolean;
  createdAt: string;
}

export type AvailabilityStatus = "available" | "tomorrow" | "unavailable";
export type VerificationStatus = "unverified" | "submitted" | "verified";
export type ContactMethod = "phone" | "whatsapp" | "chat";
export type ContactStatus =
  "initiated" | "in_progress" | "completed" | "disputed" | "reported" | "cancelled";

export interface WorkerProfile {
  id: string;
  name: string;
  skillCategory: string;
  skillTags: string[];
  yearsExperience: number;
  city: string;
  locality?: string;
  dailyRateInr?: number;
  hourlyRateInr?: number;
  availabilityStatus: AvailabilityStatus;
  ratingAvg: number;
  totalReviews: number;
  verificationStatus: VerificationStatus;
  isDemo: boolean;
  profilePhotoUrl?: string;
  workPhotoUrls: string[];
  bio?: string;
}

export interface SearchWorkersQuery {
  skill?: string | undefined;
  city?: string | undefined;
  locality?: string | undefined;
  minRating?: number | undefined;
  availableOnly?: boolean | undefined;
  latitude?: number | undefined;
  longitude?: number | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export interface WorkerSearchResult extends WorkerProfile {
  distanceMeters?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface Job {
  id: string;
  workerId: string;
  workerName: string;
  consumerName: string;
  description: string | null;
  contactedAt: string;
  status: ContactStatus;
  hasPhoto: boolean;
  reviewed: boolean;
}

export type NotificationKind =
  | "contact_received"
  | "job_started"
  | "job_completed"
  | "job_photo_shared"
  | "job_cancelled"
  | "review_received"
  | "listing_approved"
  | "listing_declined"
  | "listing_suspended"
  | "listing_reinstated"
  | "report_received"
  | "report_resolved"
  | "report_dismissed";

export interface InboxItem {
  id: string;
  kind: NotificationKind;
  contactId: string | null;
  createdAt: string;
  read: boolean;
}

export interface InboxPage {
  items: InboxItem[];
  nextBefore: string | null;
}

export interface Review {
  id: string;
  name: string;
  text: string | null;
  rating: number;
  createdAt: string;
}

export interface Complaint {
  id: string;
  reason: string;
  description: string | null;
  workerId: string;
  workerName: string;
  suspended: boolean;
  reviewFlagCount: number | null;
  reporter: string;
  createdAt: string;
}

export interface AdminData {
  stats: {
    workers: number;
    consumers: number;
    pending: number;
    reports: number;
    contacts: number;
    flagged: number;
  };
  workers: (WorkerProfile & { suspended: boolean; reviewFlagCount: number | null })[];
  reports: Complaint[];
}
