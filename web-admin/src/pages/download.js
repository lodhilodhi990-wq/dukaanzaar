import Link from 'next/link';

export default function DownloadPage() {
  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: '780px', margin: '0 auto', color: '#1a202c', textAlign: 'center' }}>
      <Link href="/" style={{ color: '#0644ce', textDecoration: 'none', fontWeight: 600 }}>← Back to Home</Link>
      <h1 style={{ fontSize: '2.5rem', marginTop: '1rem', color: '#0f172a' }}>Download Dukaanzaar POS</h1>
      <p style={{ fontSize: '1.1rem', color: '#4a5568' }}>Official Android releases for single-counter and multi-branch retail businesses in Pakistan.</p>

      {/* Release Signed Build Card */}
      <div style={{ background: '#fff', border: '2px solid #0644ce', borderRadius: '12px', padding: '2rem', marginTop: '2rem', textAlign: 'left', boxShadow: '0 8px 16px -2px rgba(6,68,206,0.1)' }}>
        <div style={{ display: 'inline-block', backgroundColor: '#e0edff', color: '#0644ce', fontWeight: 'bold', padding: '4px 10px', borderRadius: '20px', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
          OFFICIAL SIGNED RELEASE (RECOMMENDED)
        </div>
        <h2 style={{ marginTop: 0, color: '#0644ce' }}>Dukaanzaar POS v0.1 — Release Candidate (Signed APK)</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', margin: '1rem 0', fontSize: '0.95rem' }}>
          <tbody>
            <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Application ID:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>pk.dukaanzaar.pos</td></tr>
            <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Version:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>0.1 (VersionCode 1)</td></tr>
            <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Release Variant:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>Release (v1 + v2 full APK signing)</td></tr>
            <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Min Android Version:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>Android 7.0 (API Level 24)</td></tr>
            <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Target Android Version:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>Android 14 (API Level 34, compileSdk 35)</td></tr>
            <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Artifact Size:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>1.90 MB (1,899,726 bytes)</td></tr>
            <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Signer DN:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontSize: '0.85rem' }}>CN=Umar Hayat, OU=Engineering, O=DukaanZaar, L=Karachi, ST=Sindh, C=PK</td></tr>
            <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>SHA-256 Checksum:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontFamily: 'monospace', fontSize: '0.8rem', wordBreak: 'break-all' }}>E95EF48ADB7F20C4A66B2D66A4877AF3B5E10F86C7C9B33A71A3FE81F7C6F1AB</td></tr>
          </tbody>
        </table>

        <a href="/downloads/app-release.apk" download style={{ display: 'inline-block', width: '100%', textAlign: 'center', padding: '1rem', backgroundColor: '#0644ce', color: '#fff', borderRadius: '6px', textDecoration: 'none', fontWeight: 'bold', fontSize: '1.1rem', marginTop: '1rem' }}>
          ⬇️ Download Signed Release APK (app-release.apk)
        </a>
      </div>

      {/* Play Store App Bundle Card */}
      <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: '12px', padding: '1.5rem', marginTop: '1.5rem', textAlign: 'left' }}>
        <h3 style={{ marginTop: 0, color: '#166534' }}>Google Play Store App Bundle (.aab)</h3>
        <p style={{ fontSize: '0.9rem', color: '#15803d' }}>Ready for Google Play Console submission with approved release signing.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', margin: '0.5rem 0', fontSize: '0.85rem' }}>
          <tbody>
            <tr><td style={{ padding: '6px 0', fontWeight: 'bold' }}>Format:</td><td style={{ padding: '6px 0' }}>Android App Bundle (.aab)</td></tr>
            <tr><td style={{ padding: '6px 0', fontWeight: 'bold' }}>Size:</td><td style={{ padding: '6px 0' }}>1.87 MB (1,869,419 bytes)</td></tr>
            <tr><td style={{ padding: '6px 0', fontWeight: 'bold' }}>SHA-256:</td><td style={{ padding: '6px 0', fontFamily: 'monospace', fontSize: '0.75rem', wordBreak: 'break-all' }}>D388EF7E693FB5E41934E32E1649AC05850E6AB9B2092FAAD3F00952F2D8622C</td></tr>
          </tbody>
        </table>
        <a href="/downloads/app-release.aab" download style={{ display: 'inline-block', padding: '0.75rem 1.5rem', backgroundColor: '#16a34a', color: '#fff', borderRadius: '6px', textDecoration: 'none', fontWeight: '600', fontSize: '0.95rem', marginTop: '0.5rem' }}>
          Download Play Store AAB Bundle
        </a>
      </div>

      {/* Debug Build Card */}
      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '12px', padding: '1.5rem', marginTop: '1.5rem', textAlign: 'left' }}>
        <h3 style={{ marginTop: 0, color: '#334155' }}>Development / Staging Build (Debug APK)</h3>
        <p style={{ fontSize: '0.9rem', color: '#64748b' }}>For internal development and QA testing with verbose logging.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', margin: '0.5rem 0', fontSize: '0.85rem' }}>
          <tbody>
            <tr><td style={{ padding: '6px 0', fontWeight: 'bold' }}>Variant:</td><td style={{ padding: '6px 0' }}>Debug (with test harness)</td></tr>
            <tr><td style={{ padding: '6px 0', fontWeight: 'bold' }}>Size:</td><td style={{ padding: '6px 0' }}>2.47 MB (2,474,661 bytes)</td></tr>
            <tr><td style={{ padding: '6px 0', fontWeight: 'bold' }}>SHA-256:</td><td style={{ padding: '6px 0', fontFamily: 'monospace', fontSize: '0.75rem', wordBreak: 'break-all' }}>9632232B749CC4531D92D5F67CAEA8534301009FA4838B7F044B5EC4D49A624B</td></tr>
          </tbody>
        </table>
        <a href="/downloads/app-debug.apk" download style={{ display: 'inline-block', padding: '0.75rem 1.5rem', backgroundColor: '#64748b', color: '#fff', borderRadius: '6px', textDecoration: 'none', fontWeight: '600', fontSize: '0.95rem', marginTop: '0.5rem' }}>
          Download Debug APK (app-debug.apk)
        </a>
      </div>

      <div style={{ marginTop: '2rem', textAlign: 'left', color: '#4a5568', fontSize: '0.9rem', lineHeight: '1.6' }}>
        <h3>Installation Instructions:</h3>
        <ol>
          <li>Tap the download button above on your Android smartphone.</li>
          <li>Open the downloaded `.apk` and allow installation from this source if prompted.</li>
          <li>Launch Dukaanzaar POS, sign in or select your shop workspace.</li>
        </ol>
      </div>
    </div>
  );
}
