import * as z from "zod";

const validTimeZones = new Set(Intl.supportedValuesOf("timeZone"));

const ianaTimeZoneSchema = z.string().refine((tz) => validTimeZones.has(tz), {
  error: "Invalid IANA time zone",
});

const departmentName = z.string().trim().min(2).max(40);

const companyForm = z.object({
  companyName: z.string().trim().min(1).max(50),
  timeZone: ianaTimeZoneSchema,
  departmentNames: z
    .array(departmentName)
    .min(1)
    .max(20)
    .refine(
      (names) =>
        new Set(names.map((name) => name.toLowerCase())).size === names.length,
      { error: "Department names must be unique, ignoring capitals." },
    ),
});

const inviteForm = z.object({
  firstName: z.string().trim().min(1).max(50),
  lastName: z.string().trim().min(1).max(50),
  email: z.string().trim().pipe(z.email()),
  role: z.enum(["ADMIN", "EMPLOYEE"]),
  departmentIds: z.array(z.coerce.number().int().min(1)),
});

// The "New OT request" form. date and time are only checked for shape here;
// startsAtFromWallClock decides whether they are a real moment (Feb 30 is not).
// Whether the start is still in the future is checked by the action, which has the clock.
const otRequestForm = z.object({
  departmentId: z.coerce.number().int().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  // Whole hours, 1 to 8 (decided: 8 hours of overtime at most).
  hours: z.coerce.number().int().min(1).max(8),
  // A target, not a limit (rule 15). The ceiling only keeps a typo from
  // overflowing the Int column; no company will reach it.
  personnelNeeded: z.coerce.number().int().min(1).max(100_000),
  description: z.string().trim().min(1).max(1000),
});

// The answer form: which request, and the button the employee pressed. Only
// these two come from the form; the person and the company come from
// requireUser. Whether the request exists, is theirs to answer, and is still
// open is answerOtRequest's job.
const otResponseForm = z.object({
  requestId: z.coerce.number().int().min(1),
  answer: z.enum(["AVAILABLE", "DECLINE"]),
});

const crewSelectionForm = z.object({
  requestId: z.coerce.number().int().min(1),
  userId: z.coerce.number().int().min(1),
  hoursGranted: z.coerce.number().int().min(1).max(8),
});

// Shape only. userId is the person being removed from the crew.
const crewRemovalForm = z.object({
  requestId: z.coerce.number().int().min(1),
  userId: z.coerce.number().int().min(1),
});

export {
  companyForm,
  departmentName,
  inviteForm,
  otRequestForm,
  otResponseForm,
  crewSelectionForm,
  crewRemovalForm,
};
