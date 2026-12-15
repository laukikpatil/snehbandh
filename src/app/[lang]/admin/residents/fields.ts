import type { Dictionary } from "@/i18n/dictionaries";
import { idTypes } from "@/lib/residents/residentForm";
import type { RecordField } from "./RecordForm";

/** The resident detail fields, shared by "Add resident details" and "Change details". */
export function residentDetailFields(text: Dictionary["admin"]["residents"]): RecordField[] {
  return [
    { name: "fullName", label: text.fullName },
    { name: "phone", label: text.phone, hint: text.phoneHint, kind: "tel", optional: true },
    {
      name: "idType",
      label: text.idType,
      hint: text.idTypeHint,
      kind: "choice",
      optional: true,
      options: idTypes.map((value) => ({ value, label: text.idTypes[value] })),
    },
    { name: "idLast4", label: text.idLast4, hint: text.idLast4Hint, optional: true },
  ];
}

export function contactFormFields(text: Dictionary["admin"]["residents"]): RecordField[] {
  return [
    { name: "name", label: text.contactName },
    { name: "relationship", label: text.relationship, hint: text.relationshipHint },
    { name: "phone", label: text.contactPhone, kind: "tel" },
  ];
}

export function healthFormFields(text: Dictionary["admin"]["residents"]["health"]): RecordField[] {
  return [
    { name: "doctorName", label: text.doctorName, optional: true },
    { name: "doctorPhone", label: text.doctorPhone, kind: "tel", optional: true },
    { name: "medicines", label: text.medicines, hint: text.medicinesHint, kind: "long", optional: true },
    { name: "allergies", label: text.allergies, hint: text.allergiesHint, kind: "long", optional: true },
    { name: "careNeeds", label: text.careNeeds, hint: text.careNeedsHint, kind: "long", optional: true },
  ];
}
