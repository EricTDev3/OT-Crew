"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import createRequest from "../actions";
import type { DepartmentFormState } from "@/app/departments/actions";

const inputClass =
  "block w-full min-w-0 rounded-lg border border-gray-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-500";
const labelClass = "block text-sm font-semibold text-slate-900";

type Props = {
  departments: { id: number; name: string }[];
};

// "2026-10-17" -> "Sat, Oct 17". Built from the parts, not new Date("2026-10-17"),
// because that string is read as UTC and can show the day before.
function formatDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

// "07:00" -> "7:00 AM".
function formatTime(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  if (hour === undefined || minute === undefined || Number.isNaN(hour)) {
    return "";
  }
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${String(minute).padStart(2, "0")} ${suffix}`;
}

export default function NewRequestForm({ departments }: Props) {
  // The fields are controlled (React holds their values) so the preview card
  // can show what employees will see while the admin types.
  const [departmentId, setDepartmentId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [personnelNeeded, setPersonnelNeeded] = useState("");
  const [hours, setHours] = useState("");
  const [description, setDescription] = useState("");
  const [posted, setPosted] = useState(false);

  // The action returns null on success, and null is also the starting state,
  // so this wrapper is what tells "posted" apart. A rejected request keeps the
  // typed values, so the admin can fix one field and send again.
  async function submit(
    previous: DepartmentFormState,
    formData: FormData,
  ): Promise<DepartmentFormState> {
    setPosted(false);
    const result = await createRequest(previous, formData);
    if (result === null) {
      setPosted(true);
      setDepartmentId("");
      setDate("");
      setTime("");
      setPersonnelNeeded("");
      setHours("");
      setDescription("");
    }
    return result;
  }

  const [state, formAction, pending] = useActionState(submit, null);

  const departmentName = departments.find(
    (department) => String(department.id) === departmentId,
  )?.name;
  const dateText = formatDate(date);
  const timeText = formatTime(time);

  return (
    <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <form
        action={formAction}
        className="flex min-w-0 flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-6"
      >
        <div>
          <label htmlFor="departmentId" className={labelClass}>
            Department
          </label>
          <select
            id="departmentId"
            name="departmentId"
            required
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
            className={`${inputClass} mt-2`}
          >
            <option value="">Choose a department</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
          {departments.length === 0 && (
            <p className="mt-2 text-sm text-slate-600">
              Add a department first, then post a request to it.
            </p>
          )}
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="date" className={labelClass}>
              Date
            </label>
            <input
              id="date"
              name="date"
              type="date"
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
              className={`${inputClass} mt-2`}
            />
          </div>
          <div>
            <label htmlFor="time" className={labelClass}>
              Start time
            </label>
            <input
              id="time"
              name="time"
              type="time"
              required
              value={time}
              onChange={(event) => setTime(event.target.value)}
              className={`${inputClass} mt-2`}
            />
          </div>
          <div>
            <label htmlFor="personnelNeeded" className={labelClass}>
              Personnel needed
            </label>
            <input
              id="personnelNeeded"
              name="personnelNeeded"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={100000}
              step={1}
              value={personnelNeeded}
              onChange={(event) => setPersonnelNeeded(event.target.value)}
              className={`${inputClass} mt-2`}
            />
          </div>
          <div>
            <label htmlFor="hours" className={labelClass}>
              Hours required
            </label>
            <input
              id="hours"
              name="hours"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={8}
              step={1}
              value={hours}
              onChange={(event) => setHours(event.target.value)}
              className={`${inputClass} mt-2`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="description" className={labelClass}>
            Description of the assignment
          </label>
          <textarea
            id="description"
            name="description"
            required
            rows={4}
            maxLength={1000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${inputClass} mt-2`}
          />
        </div>

        <p className="text-sm text-slate-600">
          This request closes automatically when the OT starts.
        </p>

        <p aria-live="polite" className="text-sm text-red-700">
          {state?.message}
        </p>
        <p aria-live="polite" className="text-sm font-semibold text-teal-800">
          {posted ? "Request posted." : ""}
        </p>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-teal-700 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? "Posting..." : "Post request"}
          </button>
          <Link
            href="/ot-requests"
            className="rounded-lg border border-slate-900 bg-white px-5 py-3 font-semibold text-slate-900"
          >
            Cancel
          </Link>
        </div>
      </form>

      {/* The preview is decoration: it repeats what the form holds, so a
          screen reader skips it. */}
      <div aria-hidden="true" className="min-w-0">
        <p className="mb-2 text-sm font-semibold text-slate-600">
          {departmentName
            ? `What ${departmentName} employees will see`
            : "What employees will see"}
        </p>
        <div className="rounded-2xl border border-gray-200 bg-white p-6">
          <span className="inline-block rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-900">
            {departmentName ?? "Department"}
          </span>
          <p className="mt-2 text-lg font-bold text-slate-900">
            {dateText || "Date"}
          </p>
          <p className="mt-0.5 text-sm text-slate-600">
            Starts {timeText || "time"} · {hours || "0"} hours ·{" "}
            {personnelNeeded || "0"} personnel needed
          </p>
          <p className="mt-3 break-words text-base leading-relaxed text-slate-900">
            {description || "Description"}
          </p>
          <div className="mt-4 flex gap-2">
            <span className="flex-1 rounded-lg bg-teal-700 px-4 py-3 text-center font-semibold text-white">
              I&apos;m available
            </span>
            <span className="flex-1 rounded-lg border border-slate-900 bg-white px-4 py-3 text-center font-semibold text-slate-900">
              Decline
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
