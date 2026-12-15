import { healthIssues, type CredentialHealth } from "@/lib/password-health";
import { HealthIndicator } from "@/components/passwords/health-indicator";

type HealthCellProps = { health?: Pick<CredentialHealth, "weak" | "reused" | "old">; group?: boolean };

export function HealthCell({ health, group }: HealthCellProps) {
  if (healthIssues(health).length === 0) return <span className="text-sm text-muted-foreground max-md:hidden">—</span>;
  return (
    <>
      <HealthIndicator health={health} display="compact" group={group} className="md:hidden" />
      <HealthIndicator health={health} display="text" group={group} className="max-md:hidden" />
    </>
  );
}
