/**
 * Longest text the API accepts, so the boxes stop at the same length instead of the save being refused.
 * Keep in step with the [MaxLength] rules in row/api/DTOs (CreateMemberDto and the name / title / phone fields).
 */
export const NAME_MAX = 200;
export const TITLE_MAX = 300;
export const PHONE_MAX = 20;

/** Member form fields (CreateMemberDto). */
export const MEMBER_FIELD_MAX: Record<string, number | undefined> = {
  memberName: NAME_MAX,
  emailId: 200,
  primaryMobileNumber: PHONE_MAX,
  secondaryMobileNumber: PHONE_MAX,
  rotaryId: 50,
  donorRecognition: 200,
  facebook: 300,
  instagram: 300,
  linkedIn: 300,
  twitter: 300,
  youtube: 300,
  website: 300,
};
