"use client";

/**
 * Club Admin Dashboard › Chat Moderation: messages members reported in the club's chats (flag chat).
 */

import { useAuth } from "@/contexts/AuthContext";
import ClubChatModeration from "./ClubChatModeration";

export default function ClubChatModerationPage() {
  const { selectedClubId } = useAuth();
  if (!selectedClubId) return <p className="m-0 text-body-regular text-text-secondary">Choose a club first.</p>;
  return <ClubChatModeration ownerId={selectedClubId} />;
}
