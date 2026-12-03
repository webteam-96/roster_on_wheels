"use client";

/**
 * District Admin Dashboard › Chat Moderation: messages members reported in the district's groups (flag chat).
 * Club chats are moderated by each club's admins. AG fork in DistrictChatModeration.tsx.
 */

import { useAuth } from "@/contexts/AuthContext";
import DistrictChatModeration from "./DistrictChatModeration";

export default function DistrictChatModerationPage() {
  const { selectedDistrictId } = useAuth();
  if (!selectedDistrictId) return <p className="m-0 p-6 text-body-regular text-text-secondary">Choose a district first.</p>;
  return <DistrictChatModeration key={selectedDistrictId} ownerId={selectedDistrictId} />;
}
