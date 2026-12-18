// Terms of use / end-user licence (public). Also used as the "EULA" link for connected services (e.g. QuickBooks).
const H = ({ children }) => <h2 style={{ fontSize: 16, fontWeight: 600, marginTop: 20, marginBottom: 8 }}>{children}</h2>
export default function TermsOfUse() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-tertiary)', padding: '32px 16px' }}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div className="card">
          <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Terms of Use</h1>
          <p style={{ fontSize: 12, color: 'var(--text-tertiary)', marginBottom: 20 }}>Last updated: 18 December 2026</p>
          <p style={{ marginBottom: 16 }}>
            Klass Champ is the private club management app of KR Centre ("we", "us"). It is used by our staff, coaches,
            members and their parents/guardians. By using the app you agree to these terms.
          </p>
          <H>1. Who can use it</H>
          <p style={{ marginBottom: 16 }}>Access is only given by KR Centre to its staff, coaches, members and their families. You must keep your login private and tell us if you think someone else has used it.</p>
          <H>2. Using the app</H>
          <ul style={{ paddingLeft: 20, marginBottom: 16 }}>
            <li>Use it only for club purposes: registers, training, gradings, events, membership and payments.</li>
            <li>Don't try to access information you haven't been given access to, or to disrupt the app.</li>
            <li>Information you add (e.g. notes, photos, forms) must be accurate and appropriate.</li>
          </ul>
          <H>3. Connected services</H>
          <p style={{ marginBottom: 16 }}>
            Club administrators may connect services such as QuickBooks Online, Dropbox or Google Calendar. These connections are
            read-only where possible (for example, QuickBooks is used only to read deposits so standing order payments can be checked
            against members), can be disconnected at any time, and their access keys are stored securely on our servers, never in the browser.
            We don't sell or share data from connected services.
          </p>
          <H>4. Your data</H>
          <p style={{ marginBottom: 16 }}>How we collect and use personal data is explained in our <a href="/privacy">Privacy Policy</a>.</p>
          <H>5. Availability and changes</H>
          <p style={{ marginBottom: 16 }}>The app is provided as is. We aim to keep it running and accurate but can't guarantee it will always be available or error-free. We may update the app and these terms; the date above shows the latest version.</p>
          <H>6. Contact</H>
          <p style={{ marginBottom: 0 }}>Questions about these terms: speak to the club.</p>
        </div>
      </div>
    </div>
  )
}
