import Link from "next/link";

/** A link that looks like a large button. "primary" is filled, "secondary" is outlined. */
export function ButtonLink({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: string;
  variant?: "primary" | "secondary";
}) {
  const look =
    variant === "primary"
      ? "bg-leaf text-white hover:bg-leaf-dark"
      : "border-2 border-leaf bg-white text-leaf-dark hover:bg-sand";
  return (
    <Link
      href={href}
      className={`inline-flex min-h-12 items-center justify-center rounded-lg px-6 text-lg font-semibold ${look}`}
    >
      {children}
    </Link>
  );
}
