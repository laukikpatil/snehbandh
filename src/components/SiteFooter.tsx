import type { Dictionary } from "@/i18n/dictionaries";

export function SiteFooter({ dict }: { dict: Dictionary }) {
  return (
    <footer className="mt-auto bg-leaf-dark text-white">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <p>{dict.footer.registered}</p>
        <p>
          © {dict.site.name}. {dict.footer.rights}
        </p>
      </div>
    </footer>
  );
}
