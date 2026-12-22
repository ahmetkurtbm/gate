import { APP_NAME } from "@/lib/app-name";

/** Yeşil kapı ve kırmızı kol; sekme ikonu (app/gate/icon.svg) ile aynı çizim. */
export function Brand() {
  return (
    <span className="brand">
      <svg aria-hidden="true" viewBox="0 0 32 32" width="28" height="28">
        <rect width="32" height="32" rx="8" fill="#17713f" />
        <path d="M10 25V12a6 6 0 0 1 12 0v13Z" fill="#fff" />
        <circle cx="18.5" cy="17.5" r="1.75" fill="#c3272b" />
      </svg>
      {APP_NAME}
    </span>
  );
}
