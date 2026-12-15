// Member import: spreadsheet rows to the text the API checks (api/Services/MemberImportService.cs).

export interface MemberImportRow {
  row: number; // the line in the file, header included
  name: string;
  email: string;
  mobile: string;
  country: string;
  rotaryId: string;
  joinedDate: string;
  birthDate: string;
  gender: string;
  classification: string;
  honorary: string;
}

type Field = Exclude<keyof MemberImportRow, "row">;

export const COLUMNS = ["Name", "Email", "Mobile", "Country", "Rotary ID", "Joining date", "Birth date", "Gender", "Classification", "Honorary"];

// Header names people use for each field, compared in lower case with everything but letters removed.
const HEADERS: Record<Field, string[]> = {
  name: ["name", "fullname", "membername"],
  email: ["email", "emailaddress", "emailid", "mail"],
  mobile: ["mobile", "phone", "mobilenumber", "phonenumber", "mobileno", "cell", "telephone"],
  country: ["country", "countryname", "countrycode"],
  rotaryId: ["rotaryid", "rotarymemberid", "riid", "rimemberid", "membershipid"],
  joinedDate: ["joiningdate", "joineddate", "datejoined", "joindate", "joined", "admissiondate", "membersince"],
  birthDate: ["birthdate", "dateofbirth", "dob", "birthday"],
  gender: ["gender", "sex"],
  classification: ["classification", "profession", "occupation"],
  honorary: ["honorary", "honorarymember"],
};

const pad = (n: number) => String(n).padStart(2, "0");

/** A cell as text. A real spreadsheet date becomes year-month-day; text stays as typed, so 05/06/2020 is not guessed. */
export function cellText(v: unknown): string {
  if (v instanceof Date) {
    // The reader can be a few seconds off midnight, so round to the nearest day.
    const d = new Date(v.getTime() + 12 * 3600 * 1000);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  return String(v ?? "").trim();
}

/** Rows as arrays, the first one the header. "First name" and "Last name" are joined when there is no name column.
 *  Empty rows are dropped, and every row keeps its line number in the file. */
export function mapMemberRows(sheet: unknown[][]): MemberImportRow[] {
  const head = (sheet[0] ?? []).map((h) => String(h ?? "").toLowerCase().replace(/[^a-z]/g, ""));
  return sheet.slice(1).flatMap((cells, i) => {
    const pick = (names: string[]) => names.map((n) => head.indexOf(n)).filter((at) => at >= 0).map((at) => cellText(cells[at])).find(Boolean) ?? "";
    const fields = Object.fromEntries(Object.entries(HEADERS).map(([k, names]) => [k, pick(names)])) as Record<Field, string>;
    fields.name ||= [pick(["firstname", "givenname"]), pick(["lastname", "surname", "familyname"])].filter(Boolean).join(" ");
    return Object.values(fields).some(Boolean) ? [{ row: i + 2, ...fields }] : [];
  });
}
