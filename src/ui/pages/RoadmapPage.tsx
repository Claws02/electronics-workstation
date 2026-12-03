import { PageHeader } from "../components/common";

const ITEMS: Array<[string, string, string, string]> = [
  ["01", "Canonical component model", "Versioned category schemas, units, conditions, provenance, lifecycle, and revision history.", "In progress"],
  ["02", "Requirements and comparison engine", "Category-specific requirements, hard constraints, preferences, unknown handling, and explainable scoring.", "Prototype"],
  ["03", "Verified data ingestion", "Manufacturer/distributor APIs, datasheet extraction, deduplication, source confidence, and update history.", "Next"],
  ["04", "Engineering rule packs", "Power, analog, digital, RF, sensing, protection, thermal, PCB, and electromechanical compatibility rules.", "Next"],
  ["05", "Project and BOM workspace", "Projects and shortlists (started), then BOM export, substitutions, revisions, and audit trail.", "Started"],
  ["06", "Research intelligence", "PCNs, lifecycle alerts, research monitoring, roadmap tracking, and evidence-based forecasts.", "Planned"],
  ["07", "Commercial platform foundation", "Authentication, tenant isolation, permissions, API, usage controls, and licensing.", "Later"]
];

export default function RoadmapPage() {
  return (
    <section className="page-section">
      <PageHeader eyebrow="ROADMAP" title={<>Build the <em>engineering core.</em></>} intro="Reliable data and explicit rules come before AI-generated recommendations." />
      <div className="roadmap">
        {ITEMS.map(([n, title, desc, state]) => (
          <div className="roadmap-item" key={n}>
            <div className="roadmap-number">{n}</div>
            <div className="roadmap-copy"><strong>{title}</strong><p>{desc}</p></div>
            <span className="roadmap-state">{state}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
