import type { Dictionary } from "@/i18n/dictionaries";
import type { FormField } from "../../AccountsForm";

/** The employee form's fields, for adding and for changing one. */
export function employeeFields(dict: Dictionary["admin"]): FormField[] {
  const text = dict.salaries.employees;
  return [
    { kind: "text", name: "name", label: text.name },
    { kind: "text", name: "jobTitle", label: text.jobTitle, hint: text.jobTitleHint },
    { kind: "text", name: "joinedOn", label: text.joinedOn, type: "date" },
    { kind: "text", name: "monthlySalary", label: text.monthlySalary, hint: text.monthlySalaryHint, numeric: true },
    {
      kind: "ticks",
      name: "deductions",
      label: text.deductionsHeading,
      hint: text.deductionsHint,
      options: [
        { value: "pf", label: text.pf },
        { value: "esi", label: text.esi },
        { value: "professionalTax", label: text.professionalTax },
      ],
    },
  ];
}
