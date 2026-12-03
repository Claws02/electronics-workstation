import type { CandidateEvaluation } from "../domain/types";

export default function StatusPill({ status }: { status: CandidateEvaluation["status"] }) {
  const label = status.replace("-", " ");
  return <span className={`status status-${status}`}>{label}</span>;
}
