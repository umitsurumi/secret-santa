import { NextRequest, NextResponse } from "next/server";
import { getParticipantKeyFromRequest } from "@/lib/api-auth";
import { prisma } from "@/lib/db";
import { decryptParticipantData } from "@/lib/encryption";

export async function GET(request: NextRequest) {
    try {
        const participantKey = getParticipantKeyFromRequest(request);

        if (!participantKey) {
            return NextResponse.json(
                { error: "缺少 Participant Key，请通过 X-Participant-Key Header 传递" },
                { status: 401 }
            );
        }

        const participant = await prisma.participant.findUnique({
            where: { id: participantKey },
            include: {
                activity: true,
                target: true,
                sender: true,
            },
        });

        if (!participant) {
            return NextResponse.json(
                { error: "Participant Key 无效" },
                { status: 404 }
            );
        }

        const { activity, target, sender } = participant;
        const isScrubbed = activity.scrubbedAt !== null;

        // 已擦除时物理字段均为 null，直接返回 null，绝不再尝试解密
        const decryptedOwnData = isScrubbed
            ? { realName: null, phone: null, address: null }
            : decryptParticipantData({
                  realName: participant.realName,
                  phone: participant.phone,
                  address: participant.address,
              });

        const responseData: {
            activity: {
                id: string;
                name: string;
                description: string | null;
                status: typeof activity.status;
                deadline: Date;
                scrubbedAt: Date | null;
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
                sentAt: Date | null;
                receivedAt: Date | null;
            };
            target?: {
                nickname: string;
                socialAccount: string | null;
                noteToSanta: string;
                realName: string | null;
                phone: string | null;
                address: string | null;
            };
            incomingGift?: { sentAt: Date | null };
            sender?: {
                nickname: string;
                socialAccount: string | null;
                noteToTarget: string | null;
            };
        } = {
            activity: {
                id: activity.id,
                name: activity.name,
                description: activity.description,
                status: activity.status,
                deadline: activity.deadline,
                scrubbedAt: activity.scrubbedAt,
            },
            participant: {
                id: participant.id,
                nickname: participant.nickname,
                socialAccount: isScrubbed ? null : participant.socialAccount,
                realName: decryptedOwnData.realName,
                phone: decryptedOwnData.phone,
                address: decryptedOwnData.address,
                noteToSanta: participant.noteToSanta,
                noteToTarget: participant.noteToTarget,
                sentAt: participant.sentAt,
                receivedAt: participant.receivedAt,
            },
        };

        if (
            activity.status === "MATCHED" ||
            activity.status === "REVEALED"
        ) {
            if (target) {
                const decryptedTargetData = isScrubbed
                    ? { realName: null, phone: null, address: null }
                    : decryptParticipantData({
                          realName: target.realName,
                          phone: target.phone,
                          address: target.address,
                      });

                responseData.target = {
                    nickname: target.nickname,
                    socialAccount: isScrubbed ? null : target.socialAccount,
                    noteToSanta: target.noteToSanta,
                    ...decryptedTargetData,
                };
            }

            // 严格防剧透：只暴露礼物是否已寄出，不返回任何 sender 身份信息
            responseData.incomingGift = {
                sentAt: sender?.sentAt ?? null,
            };
        }

        if (activity.status === "REVEALED" && sender) {
            responseData.sender = {
                nickname: sender.nickname,
                socialAccount: isScrubbed ? null : sender.socialAccount,
                noteToTarget: sender.noteToTarget,
            };
        }

        return NextResponse.json({
            success: true,
            data: responseData,
        });
    } catch (error) {
        console.error("获取揭晓信息失败:", error);
        return NextResponse.json(
            { error: "获取揭晓信息失败，请稍后重试" },
            { status: 500 }
        );
    }
}
