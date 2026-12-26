import { useLocation } from 'react-router-dom';
import { waUrl } from '../data/siteContent';

export default function FloatingWhatsApp() {
  const { pathname } = useLocation();
  const intent = pathname.startsWith('/robotika')
    ? 'robotika_kelas'
    : pathname.startsWith('/marketplace')
      ? 'robotika_custom'
      : 'office';

  return (
    <a
      href={waUrl(intent)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Konsultasi WhatsApp LPK Libra Ngawi"
      className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 inline-flex items-center gap-2 bg-status-green hover:bg-emerald-800 text-white font-semibold px-4 py-3 rounded-full shadow-lg transition hover:scale-105"
    >
      <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M20.52 3.48A11.87 11.87 0 0012.05 0C5.49 0 .15 5.34.15 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 005.72 1.46h.01c6.55 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.44-8.42zM12.06 21.8h-.01a9.87 9.87 0 01-5.03-1.38l-.36-.21-3.75.98 1-3.66-.24-.38a9.86 9.86 0 01-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 6.99 2.9a9.83 9.83 0 012.9 7c0 5.45-4.44 9.89-9.89 9.89zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.65-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35z" />
      </svg>
      <span className="hidden sm:inline text-sm">Tanya Admin</span>
    </a>
  );
}
