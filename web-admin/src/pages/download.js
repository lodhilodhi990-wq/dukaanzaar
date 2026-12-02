import LandingLayout from '../components/LandingLayout';

export default function DownloadPage() {
  return (
    <LandingLayout>
      <div style={{ padding: '3rem 1.5rem', maxWidth: '780px', margin: '0 auto', textAlign: 'center' }}>
        <h1 style={{ fontSize: '2.35rem', fontWeight: 800, margin: '0 0 0.5rem 0', color: '#0f172a' }}>Download DukaanZaar POS</h1>
        <p style={{ fontSize: '1.08rem', color: '#475568', marginBottom: '2rem' }}>
          Official signed Android release for single-counter and multi-branch retail businesses in Pakistan.
        </p>

        {/* Release Signed Build Card */}
        <div style={{ background: '#fff', border: '2px solid #0644ce', borderRadius: '14px', padding: '2rem', textAlign: 'left', boxShadow: '0 10px 24px -4px rgba(6,68,206,0.12)' }}>
          <div style={{ display: 'inline-block', backgroundColor: '#e0edff', color: '#0644ce', fontWeight: 'bold', padding: '4px 12px', borderRadius: '20px', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
            OFFICIAL SIGNED RELEASE
          </div>
          <h2 style={{ marginTop: 0, color: '#0644ce' }}>DukaanZaar POS v2.7.0 — Signed Android APK</h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', margin: '1rem 0', fontSize: '0.95rem' }}>
            <tbody>
              <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Application ID:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>pk.dukaanzaar.pos</td></tr>
              <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Version:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>2.7.0 (VersionCode 3)</td></tr>
              <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Min Android:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>Android 7.0 (API 24+)</td></tr>
              <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>Artifact Size:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee' }}>1.91 MB (1,912,606 bytes)</td></tr>
              <tr><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontWeight: 'bold' }}>SHA-256 Checksum:</td><td style={{ padding: '8px 0', borderBottom: '1px solid #eee', fontFamily: 'monospace', fontSize: '0.78rem', wordBreak: 'break-all' }}>B414747592EDB99EC2303F0A3492742EA612E40B72CDB51995CA325CC3DBE001</td></tr>
            </tbody>
          </table>

          <a href="/downloads/app-release.apk" download style={{ display: 'block', textAlign: 'center', padding: '1rem', backgroundColor: '#0644ce', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: 'bold', fontSize: '1.1rem', marginTop: '1rem' }}>
            ⬇️ Download Signed Release APK (app-release.apk)
          </a>
        </div>

        <div style={{ marginTop: '2rem', textAlign: 'left', color: '#4a5568', fontSize: '0.95rem', lineHeight: '1.7', background: '#fff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
          <h3 style={{ marginTop: 0, color: '#0f172a' }}>Installation Instructions:</h3>
          <ol style={{ margin: 0, paddingLeft: '1.25rem' }}>
            <li>Tap the <strong>Download Signed Release APK</strong> button above on your Android phone.</li>
            <li>Open the downloaded <code>app-release.apk</code> file and allow installation from this source if prompted.</li>
            <li>Launch DukaanZaar POS, sign in with your account, and start billing offline!</li>
          </ol>
        </div>
      </div>
    </LandingLayout>
  );
}
