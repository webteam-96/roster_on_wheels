import { useEffect, useState } from "react";
import { getMassEmailSenderInfo } from "@/services/api";

/** The From address mass emails go out with, from the server; "" until known or when none is set. */
export function useMassEmailSender(): string {
  const [email, setEmail] = useState("");
  useEffect(() => {
    getMassEmailSenderInfo().then((r) => setEmail(r?.senderEmail ?? "")).catch(() => {});
  }, []);
  return email;
}
