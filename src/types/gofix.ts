export interface CategoryItem {
  id: number;
  parentId: number | null;
  name: string;
  slug: string;
  iconName: string;
  description: string;
  sortOrder: number;
  seoTitle?: string;
  seoDescription?: string;
}

export interface LocationItem {
  id: number;
  parentId: number | null;
  name: string;
  slug: string;
  level: 'province' | 'ward';
  latitude: number;
  longitude: number;
}

export interface WorkerImageItem {
  id?: number;
  imageUrl: string;
  caption: string;
}

export interface ReviewItem {
  id: number;
  rating: number;
  title: string;
  comment: string;
  workerReply: string;
  workerRepliedAt: string | null;
  createdAt: string;
  customerName: string;
  customerAvatar?: string | null;
}

export interface WorkerSummary {
  id: number;
  slug: string;
  displayName: string;
  businessName: string;
  accountType: string;
  bio: string;
  yearsExperience: number;
  contactPhone: string;
  contactEmail?: string;
  contactAddress: string;
  serviceLat: number;
  serviceLng: number;
  serviceRadiusKm: number;
  googleBusinessUrl: string;
  websiteUrl?: string;
  facebookUrl?: string;
  zaloPhone: string;
  avatarUrl: string;
  coverUrl: string;
  isVerified: boolean;
  isFeatured: boolean;
  completionPercent: number;
  avgRating: number;
  reviewCount: number;
  viewCount: number;
  callCount: number;
  distanceKm: number | null;
  categories: { id: number; name: string; slug: string; iconName: string }[];
  locations: { id: number; name: string; slug: string; level: string }[];
  images: WorkerImageItem[];
}

export interface WorkerDetail extends WorkerSummary {
  reviews: ReviewItem[];
}

export interface AuthUser {
  id: number;
  uid: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  avatarUrl: string | null;
  role: string;
  roleDisplayName?: string;
  isPhoneVerified: boolean;
  permissions?: string[];
}

export interface SubscriptionPlan {
  id: number;
  code: string;
  name: string;
  priceVnd: number;
  durationDays: number;
  description: string;
}

export interface BootstrapData {
  categories: CategoryItem[];
  locations: LocationItem[];
  plans: SubscriptionPlan[];
  settings: Record<string, string>;
  pages: { id: number; slug: string; title: string }[];
}
