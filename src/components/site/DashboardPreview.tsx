/**
 * Illustrative dashboard drawn in code. Uses sample figures only, never real
 * dealer or customer data.
 */

const tiles = [
  { label: "Warranty Claims", value: "128", sub: "Credited 96", tone: "green" },
  { label: "FSC Claims", value: "74", sub: "Credited 61", tone: "purple" },
  { label: "Accident Claims", value: "18", sub: "Pending 5", tone: "red" },
  { label: "TAT Vehicles", value: "9", sub: "Within TAT 8", tone: "orange" },
] as const;

const statusMix = [
  { label: "Credited", pct: 62, tone: "green" },
  { label: "Partially credited", pct: 12, tone: "blue" },
  { label: "Pending", pct: 18, tone: "orange" },
  { label: "Rejected / Hold", pct: 8, tone: "red" },
] as const;

const bars = [42, 58, 49, 66, 72, 61, 80];

export function DashboardPreview() {
  return (
    <figure className="preview" aria-label="Illustration of the DMS dashboard with sample figures">
      <div className="preview-window">
        <div className="preview-bar">
          <span className="dot" />
          <span className="dot" />
          <span className="dot" />
          <span className="preview-title">Dashboard</span>
          <span className="preview-chip">All Branches</span>
        </div>

        <div className="preview-body">
          <div className="preview-tiles">
            {tiles.map((t) => (
              <div key={t.label} className={`p-tile tone-${t.tone}`}>
                <span className="p-tile-label">{t.label}</span>
                <strong className="p-tile-value">{t.value}</strong>
                <span className="p-tile-sub">{t.sub}</span>
              </div>
            ))}
          </div>

          <div className="preview-row">
            <div className="p-card">
              <span className="p-card-title">Claim status mix</span>
              <div className="p-stack" role="presentation">
                {statusMix.map((s) => (
                  <span key={s.label} className={`tone-bg-${s.tone}`} style={{ width: `${s.pct}%` }} />
                ))}
              </div>
              <ul className="p-legend">
                {statusMix.map((s) => (
                  <li key={s.label}>
                    <i className={`tone-bg-${s.tone}`} />
                    {s.label}
                    <b>{s.pct}%</b>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-card">
              <span className="p-card-title">Monthly claim value</span>
              <div className="p-bars" role="presentation">
                {bars.map((h, i) => (
                  <span key={i} style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="p-summary">
                <div>
                  <small>Claim value</small>
                  <b>₹ 18.4 L</b>
                </div>
                <div>
                  <small>Pending</small>
                  <b className="text-orange">₹ 1.2 L</b>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="preview-caption">Illustration with sample figures</figcaption>
    </figure>
  );
}
