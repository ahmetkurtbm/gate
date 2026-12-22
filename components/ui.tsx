import type { ComponentProps, ReactNode } from "react";

/*
 * Ortak bileşenler. Stiller app/ui.css dosyasındadır; ikisi birlikte diğer
 * projelere kopyalanabilir.
 */

type Tone = "green" | "red";

type ButtonProps = ComponentProps<"button"> & {
  variant?: "primary" | "neutral" | "danger" | "text";
  full?: boolean;
};

export function Button({ variant = "neutral", full = false, type = "button", ...props }: ButtonProps) {
  return <button {...props} type={type} className={`btn btn-${variant}${full ? " btn-full" : ""}`} />;
}

type FieldProps = ComponentProps<"input"> & { label: string; hint?: string };

export function Field({ label, hint, ...props }: FieldProps) {
  return (
    <label className="field">
      {label}
      <input {...props} className="input" />
      {hint && <small>{hint}</small>}
    </label>
  );
}

type CardProps = {
  id?: string;
  title: string;
  description?: string;
  action?: ReactNode;
  danger?: boolean;
  children?: ReactNode;
};

export function Card({ id, title, description, action, danger = false, children }: CardProps) {
  return (
    <section id={id} className={`card${danger ? " card-danger" : ""}`}>
      <div className="card-head">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Badge({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge${tone ? ` badge-${tone}` : ""}`}>{children}</span>;
}

/** Hatalar ekran okuyucuya hemen, başarı mesajları sırası gelince okunur. */
export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <p className={`notice notice-${tone}`} role={tone === "red" ? "alert" : "status"}>{children}</p>;
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return <div className="empty"><strong>{title}</strong>{children}</div>;
}

export function PageHead({ title, children }: { title: string; children: ReactNode }) {
  return <header className="page-head"><h1>{title}</h1><p>{children}</p></header>;
}
