import { notFound } from "next/navigation";

// Any address that matches no real page shows the site's own "not found"
// screen (with header, footer and a way home) instead of a bare error.
export default function CatchAll() {
  notFound();
}
