export interface UpcomingEventListItem {
  /** The club's event type, if any, and the repeat this event belongs to (series id = its first event). */
  eventTypeId?: number | null;
  eventTypeName?: string | null;
  seriesId?: number | null;
  id: number;
  clubId: number;
  title: string;
  description: string | null;
  imagePath: string | null;
  eventDate: string;
  publishDate: string;
  expiryDate: string;
  eventVenue: string | null;
  registrationLink: string | null;
  isSendEmail: boolean;
  isRepeatNotification: boolean;
  status: string;
  reminderCount: number;
  emailSentDate?: string | null;
  emailSentCount?: number;
  emailFailedCount?: number;
}

export interface UpcomingEventDetail {
  /** The club's event type, if any, and the repeat this event belongs to (series id = its first event). */
  eventTypeId?: number | null;
  eventTypeName?: string | null;
  seriesId?: number | null;
  id: number;
  clubId: number;
  title: string;
  description: string | null;
  imagePath: string | null;
  eventDate: string;
  publishDate: string;
  expiryDate: string;
  eventVenue: string | null;
  registrationLink: string | null;
  isSendEmail: boolean;
  isRepeatNotification: boolean;
  status: string;
  reminders: EventReminder[];
}

export interface EventReminder {
  id: number;
  reminderDateTime: string;
}

export interface CreateUpcomingEventRequest {
  eventTypeId?: number | null;
  /** "" or omitted: one event; otherwise repeatCount events, linked as one series. */
  repeat?: "" | "weekly" | "fortnightly" | "monthly";
  repeatCount?: number;
  title: string;
  description: string | null;
  imagePath: string | null;
  eventDate: string;
  publishDate: string;
  expiryDate: string;
  eventVenue: string | null;
  registrationLink: string | null;
  isSendEmail: boolean;
  isRepeatNotification: boolean;
  reminders: string[] | null;
}

export interface UpdateUpcomingEventRequest {
  /** Omitted: keep the type; 0: no type. */
  eventTypeId?: number | null;
  title: string;
  description: string | null;
  imagePath: string | null;
  eventDate: string;
  publishDate: string;
  expiryDate: string;
  eventVenue: string | null;
  registrationLink: string | null;
  isSendEmail: boolean;
  isRepeatNotification: boolean;
  reminders: string[] | null;
}
