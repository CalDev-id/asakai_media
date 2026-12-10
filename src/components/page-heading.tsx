import type { ReactNode } from "react";

export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <p className="section-kicker">{eyebrow}</p>
        <h1 className="section-title">{title}</h1>
        <p className="section-description">{description}</p>
      </div>
      {action}
    </div>
  );
}
