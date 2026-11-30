/** Public, owner-confirmed contact data. Add an employee here to reuse the route. */
export type EmployeeCard = {
  slug: string; firstName: string; lastName: string; title: string;
  company: string; phone: string; email: string; website?: string;
};

export const cardOrigin = "https://plumbersoncallcorp.com";
export const employeeCards: Record<string, EmployeeCard> = {
  antonio: {
    slug: "antonio", firstName: "Antonio", lastName: "Abdallah",
    title: "President / Owner", company: "Plumbers on Call CORP",
    phone: "+17812995011", email: "contact@plumbersoncallcorp.com",
  },
};

export function getCard(slug: string): EmployeeCard | undefined {
  return Object.hasOwn(employeeCards, slug) ? employeeCards[slug] : undefined;
}
export const fullName = (card: EmployeeCard) => `${card.firstName} ${card.lastName}`;
export const cardUrl = (card: EmployeeCard) => `${cardOrigin}/card/${card.slug}`;

const escapeText = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");

/** vCard 3.0, UTF-8, CRLF, with RFC 2425 75-octet content-line folding. */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let folded = "", column = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (column + bytes > 75) { folded += "\r\n "; column = 1; }
    folded += character; column += bytes;
  }
  return folded;
}
export function makeVCard(card: EmployeeCard, photoJpegBase64?: string): string {
  const lines = [
    "BEGIN:VCARD", "VERSION:3.0",
    `N:${escapeText(card.lastName)};${escapeText(card.firstName)};;;`,
    `FN:${escapeText(fullName(card))}`, `ORG:${escapeText(card.company)}`,
    `TITLE:${escapeText(card.title)}`, `TEL;TYPE=WORK,VOICE,CELL:${card.phone}`,
    `EMAIL;TYPE=INTERNET,WORK:${escapeText(card.email)}`,
  ];
  if (card.website) lines.push(`URL:${card.website}`);
  if (photoJpegBase64) lines.push(`PHOTO;ENCODING=b;TYPE=JPEG:${photoJpegBase64}`);
  lines.push(`UID:${cardUrl(card)}`, "END:VCARD");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
