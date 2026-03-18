export interface Commercial {
  id: string;
  title: string;
  brand: string;
  videoUrl: string;
  platform: "youtube";
  thumbnailUrl: string;
  tags: string[];
  status: "pending" | "approved";
  totalViews: number;
  totalCompleted: number;
  totalSkips: number;
  totalComments: number;
  createdAt: Date;
}

export interface HoldSegment {
  start: number;
  end: number;
  paused?: boolean;
}

export interface ViewRecord {
  id: string;
  commercialId: string;
  userId: string;
  holdSegments: HoldSegment[];
  totalHoldTime: number;
  videoDuration: number;
  engagementRatio: number; // totalHoldTime / videoDuration
  skipped: boolean;
  skippedAt?: number; // seconds into video
  completed: boolean;
  emotion?: string;
  purchaseIntent?: string;
  oneWord?: string;
  createdAt: Date;
}

export interface Comment {
  id: string;
  commercialId: string;
  userId: string;
  userName: string;
  userPhoto: string;
  text: string;
  createdAt: Date;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  tokens: number;
  totalVotes: number;
  consensusScore: number; // 0-1 how well user agrees with majority, drives earn rate
  joinedAt: Date;
}
