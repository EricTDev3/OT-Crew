"use client";

import { useActionState } from "react";
import { sendInvite } from "./actions";

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-500";
const labelClass = "block text-sm font-semibold text-slate-900";

type Props = {
  departments: { id: number; name: string }[];
};

export default function InviteForm({ departments }: Props) {
  // state is the last value the action returned: { message } on a problem,
  // or null at the start and after a success. pending is true while it runs.
  const [state, formAction, pending] = useActionState(sendInvite, null);

  return (
    <form
      action={formAction}
      className="rounded-2xl border border-gray-200 bg-white p-6"
    >
      <h2 className="text-lg font-bold text-slate-900">Invite someone</h2>

      <label htmlFor="firstName" className={`${labelClass} mt-4`}>
        First name
      </label>
      <input
        id="firstName"
        name="firstName"
        type="text"
        required
        maxLength={50}
        className={`${inputClass} mt-2`}
      />

      <label htmlFor="lastName" className={`${labelClass} mt-4`}>
        Last name
      </label>
      <input
        id="lastName"
        name="lastName"
        type="text"
        required
        maxLength={50}
        className={`${inputClass} mt-2`}
      />

      <label htmlFor="email" className={`${labelClass} mt-4`}>
        Work email
      </label>
      <input
        id="email"
        name="email"
        type="email"
        required
        className={`${inputClass} mt-2`}
      />

      <label htmlFor="role" className={`${labelClass} mt-4`}>
        Role
      </label>
      <select
        id="role"
        name="role"
        defaultValue="EMPLOYEE"
        className={`${inputClass} mt-2`}
      >
        <option value="EMPLOYEE">Employee</option>
        <option value="ADMIN">Admin</option>
      </select>

      {/* A group of checkboxes shares one name. The action reads them all
          with formData.getAll("departmentIds"). */}
      <fieldset className="mt-4">
        <legend className={labelClass}>Departments</legend>
        {departments.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">
            Add a department first, then invite people to it.
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {departments.map((department) => (
              <label
                key={department.id}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 text-slate-900"
              >
                <input
                  type="checkbox"
                  name="departmentIds"
                  value={department.id}
                  className="size-5 accent-teal-700"
                />
                {department.name}
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <p aria-live="polite" className="mt-3 text-sm text-red-700">
        {state?.message}
      </p>

      <button
        type="submit"
        disabled={pending}
        className="mt-4 rounded-lg bg-teal-700 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Sending..." : "Send invite"}
      </button>
    </form>
  );
}
