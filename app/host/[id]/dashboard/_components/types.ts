export type ActivityStatus = "OPEN" | "MATCHED" | "REVEALED";

export interface Participant {
    id: string;
    nickname: string;
    socialAccount: string | null;
    sentAt: string | null;
    receivedAt: string | null;
    createdAt: string;
}

export interface Progress {
    total: number;
    sentCount: number;
    receivedCount: number;
}

export interface Activity {
    id: string;
    name: string;
    description: string | null;
    status: ActivityStatus;
    deadline: string;
    scrubbedAt: string | null;
    createdAt: string;
    participants: Participant[];
    progress: Progress;
}

export interface MatchRow {
    participantId: string;
    participantNickname: string;
    targetId: string;
    targetNickname: string;
}

export type PendingAction =
    | { type: "match" }
    | { type: "publish" }
    | { type: "scrub" }
    | { type: "kick"; participant: Participant };
