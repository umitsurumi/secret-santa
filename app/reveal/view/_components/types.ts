export type ActivityStatus = "OPEN" | "MATCHED" | "REVEALED";

export interface RevealData {
    activity: {
        id: string;
        name: string;
        description: string | null;
        status: ActivityStatus;
        deadline: string;
        scrubbedAt: string | null;
    };
    participant: {
        id: string;
        nickname: string;
        socialAccount: string | null;
        realName: string | null;
        phone: string | null;
        address: string | null;
        noteToSanta: string;
        noteToTarget: string | null;
        sentAt: string | null;
        receivedAt: string | null;
    };
    target?: {
        nickname: string;
        socialAccount: string | null;
        noteToSanta: string;
        realName: string | null;
        phone: string | null;
        address: string | null;
    };
    incomingGift?: { sentAt: string | null };
    sender?: {
        nickname: string;
        socialAccount: string | null;
        noteToTarget: string | null;
    };
}

export interface ProfileFormState {
    nickname: string;
    socialAccount: string;
    realName: string;
    phone: string;
    address: string;
    noteToSanta: string;
    noteToTarget: string;
}

export type CheckinType = "sent" | "received";
