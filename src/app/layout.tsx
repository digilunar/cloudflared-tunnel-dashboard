import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Cloudflare Tunnel Dashboard',
  description: 'Manage your local tunnels easily',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const currentYear = new Date().getFullYear();

  return (
    <html lang="en">
      <body>
        {children}
        <footer
          style={{
            textAlign: 'center',
            padding: '16px',
            fontSize: '14px',
            borderTop: '1px solid #e5e7eb',
            marginTop: '24px',
            lineHeight: 1.8,
          }}
        >
          <div>
            © {currentYear} · Design with ❤️ by Digilunar ·{' '}
            <a href="https://digilunar.com" target="_blank" rel="noreferrer">
              digilunar.com
            </a>{' '}
            · IG:{' '}
            <a
              href="https://www.instagram.com/digilunar"
              target="_blank"
              rel="noreferrer"
            >
              @digilunar
            </a>
          </div>

          <div>Terima kasih dan selamat menggunakan Cloudflare Tunnel Dashboard 🎉</div>

          <div style={{ marginTop: '8px' }}>
            <a
              href="/api/login"
              style={{
                display: 'inline-block',
                padding: '6px 12px',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                textDecoration: 'none',
                marginRight: '8px',
              }}
            >
              🔐 Akun Cloudflare Terhubung
            </a>

            <a
              href="https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/"
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: 'none' }}
              aria-label="Help: About dan panduan lengkap"
              title="About & Panduan Lengkap"
            >
              ❓ Help
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
