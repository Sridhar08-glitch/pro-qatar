/** Enquiry topics offered on the contact form (messages under site.form.topics). Plain module so server pages can read it. */
export const TOPICS = ["co", "pe", "pricing", "partner", "other"] as const;
export type Topic = (typeof TOPICS)[number];
