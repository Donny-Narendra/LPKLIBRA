import { PRIORITY_1A, PRIORITY_1B, waUrl } from '../data/siteContent';
import { isSafeImageUrl, usePublicContent } from '../lib/publicContent';
import { formatPackagePriceLabel } from '../lib/packageFormat';
import ResponsiveImage from '../components/ResponsiveImage';
import PackageBodyText from '../components/PackageBodyText';

export default function OfficeBusinessPage() {
  const { items } = usePublicContent();
  const officePackages = items.paket_harga
    .filter((pkg) => pkg.track_code === 'perkantoran')
    .slice(0, 3);
  const businessPackages = items.paket_harga
    .filter((pkg) => pkg.track_code === 'bisnis_erp')
    .slice(0, 3);
  return (
    <div className="py-12 sm:py-16">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="max-w-3xl mb-12">
          <div className="inline-block bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
            Prioritas Utama • Jalur Individu (B2C) &amp; Lembaga (B2B)
          </div>
          <h1 className="font-display font-extrabold text-navy-primary text-3xl sm:text-4xl mb-4">
            Perkantoran Modern &amp; Aplikasi Bisnis
          </h1>
          <p className="text-slate-600 text-base sm:text-lg leading-relaxed">
            Dua jalur pelatihan terapan yang paling banyak dicari perusahaan, kantor
            desa/dinas, pemilik toserba, dan pengurus koperasi di Ngawi. Semua kelas
            dibatasi maksimal 8 peserta dengan fasilitas laptop dan internet cepat.
          </p>
        </div>

        {/* Prioritas 1A */}
        <section
          id="perkantoran"
          className="bg-white border border-warm-border rounded-2xl p-6 sm:p-10 mb-8"
        >
          <div className="inline-block bg-navy-soft text-navy-primary text-xs font-semibold px-3 py-1 rounded-full mb-3">
            {PRIORITY_1A.badge}
          </div>
          <h2 className="font-display font-bold text-navy-primary text-2xl sm:text-3xl mb-2">
            {PRIORITY_1A.title}
          </h2>
          <p className="text-slate-600 mb-6 max-w-2xl">{PRIORITY_1A.tagline}</p>

          <div className="grid md:grid-cols-2 gap-6 mb-8">
            <div className="bg-warm-canvas border border-warm-border rounded-xl p-5">
              <h3 className="font-display font-bold text-navy-primary mb-2">
                Standar Microsoft Office
              </h3>
              <ul className="space-y-2 text-sm text-slate-700">
                <li>• Microsoft Word: surat resmi, mail merge, dan tata naskah rapi.</li>
                <li>• Microsoft Excel: rumus kerja (IF, SUMIFS, VLOOKUP/XLOOKUP), rekap laporan, &amp; Pivot Table.</li>
                <li>• Microsoft PowerPoint: slide presentasi laporan kerja yang jelas dan meyakinkan.</li>
              </ul>
            </div>
            <div className="bg-warm-canvas border border-warm-border rounded-xl p-5">
              <h3 className="font-display font-bold text-navy-primary mb-2">
                Kolaborasi Cloud Google Workspace
              </h3>
              <ul className="space-y-2 text-sm text-slate-700">
                <li>• Google Drive &amp; pengaturan hak akses folder tim yang aman.</li>
                <li>• Google Docs, Sheets &amp; Slides untuk kerja kolaboratif real-time.</li>
                <li>• Google Forms untuk pendataan otomatis yang langsung terhubung ke spreadsheet.</li>
              </ul>
            </div>
          </div>

          {officePackages.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-4 mb-6">
              {officePackages.map((pkg) => {
                const priceLabel = formatPackagePriceLabel(pkg.summary);
                return (
                  <div
                    key={pkg.id}
                    className="bg-cta-honeySoft/70 border border-cta-honey/40 rounded-xl p-4"
                  >
                    {isSafeImageUrl(pkg.image_url) && (
                      <ResponsiveImage
                        src={pkg.image_url}
                        alt={pkg.title}
                        contentType="paket_harga"
                        className="rounded-lg border border-cta-honey/30 mb-3"
                      />
                    )}
                    <div className="font-display font-bold text-navy-primary text-sm">
                      {pkg.title}
                    </div>
                    {priceLabel && (
                      <div className="text-sm font-semibold text-cta-terracottaDark mt-1">
                        {priceLabel}
                      </div>
                    )}
                    <PackageBodyText
                      body={pkg.body}
                      className="mt-2"
                      textClassName="text-xs sm:text-sm text-slate-700 leading-relaxed"
                      listClassName="text-xs sm:text-sm text-slate-700 leading-relaxed"
                    />
                  </div>
                );
              })}
            </div>
          )}

          <a
            href={waUrl('office')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center bg-cta-terracotta hover:bg-cta-terracottaDark text-white font-semibold px-6 py-3.5 rounded-xl transition"
          >
            {PRIORITY_1A.ctaLabel} (WhatsApp)
          </a>
        </section>

        {/* Prioritas 1B */}
        <section
          id="bisnis"
          className="bg-white border border-warm-border rounded-2xl p-6 sm:p-10"
        >
          <div className="inline-block bg-cta-honeySoft text-amber-800 text-xs font-semibold px-3 py-1 rounded-full mb-3">
            {PRIORITY_1B.badge}
          </div>
          <h2 className="font-display font-bold text-navy-primary text-2xl sm:text-3xl mb-2">
            {PRIORITY_1B.title}
          </h2>
          <p className="text-slate-600 mb-6 max-w-2xl">{PRIORITY_1B.tagline}</p>

          <div className="grid md:grid-cols-3 gap-5 mb-8">
            <div className="bg-warm-canvas border border-warm-border rounded-xl p-5">
              <h3 className="font-display font-bold text-navy-primary mb-2">
                Pengelolaan Toserba / Ritel
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Operasional kasir (POS), pencatatan stok masuk-keluar, pencegahan
                selisih barang, rekap kas harian, dan laporan laba rugi.
              </p>
            </div>
            <div className="bg-warm-canvas border border-warm-border rounded-xl p-5">
              <h3 className="font-display font-bold text-navy-primary mb-2">
                Sistem Administrasi Koperasi
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Manajemen data anggota, pencatatan simpan pinjam, perhitungan angsuran,
                hingga penyusunan laporan SHU secara tertib.
              </p>
            </div>
            <div className="bg-warm-canvas border border-warm-border rounded-xl p-5">
              <h3 className="font-display font-bold text-navy-primary mb-2">
                Alur ERP Dasar
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Menghubungkan alur pembelian pemasok, kontrol gudang, penjualan, dan
                pembukuan keuangan dalam satu sistem kerja terpadu.
              </p>
            </div>
          </div>

          <div className="bg-warm-alt border border-warm-border rounded-xl p-5 mb-7 grid sm:grid-cols-2 gap-4 text-sm">
            <div>
              <div className="font-display font-bold text-navy-primary mb-1">
                Jalur Individu (B2C)
              </div>
              <p className="text-slate-600">
                Cocok bagi pencari kerja yang mengincar posisi kasir, admin gudang,
                atau staf koperasi agar langsung siap pakai saat diterima.
              </p>
            </div>
            <div>
              <div className="font-display font-bold text-navy-primary mb-1">
                Pelatihan Staf Lembaga (B2B)
              </div>
              <p className="text-slate-600">
                Cocok bagi pemilik toserba, pengurus koperasi, atau UMKM yang ingin
                melatih stafnya tanpa proses trial-and-error yang berisiko salah stok.
              </p>
            </div>
          </div>

          {businessPackages.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-4 mb-6">
              {businessPackages.map((pkg) => {
                const priceLabel = formatPackagePriceLabel(pkg.summary);
                return (
                  <div
                    key={pkg.id}
                    className="bg-cta-honeySoft/70 border border-cta-honey/40 rounded-xl p-4"
                  >
                    {isSafeImageUrl(pkg.image_url) && (
                      <ResponsiveImage
                        src={pkg.image_url}
                        alt={pkg.title}
                        contentType="paket_harga"
                        className="rounded-lg border border-cta-honey/30 mb-3"
                      />
                    )}
                    <div className="font-display font-bold text-navy-primary text-sm">
                      {pkg.title}
                    </div>
                    {priceLabel && (
                      <div className="text-sm font-semibold text-cta-terracottaDark mt-1">
                        {priceLabel}
                      </div>
                    )}
                    <PackageBodyText
                      body={pkg.body}
                      className="mt-2"
                      textClassName="text-xs sm:text-sm text-slate-700 leading-relaxed"
                      listClassName="text-xs sm:text-sm text-slate-700 leading-relaxed"
                    />
                  </div>
                );
              })}
            </div>
          )}

          <a
            href={waUrl('bisnis')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center bg-navy-primary hover:bg-navy-dark text-white font-semibold px-6 py-3.5 rounded-xl transition"
          >
            {PRIORITY_1B.ctaLabel} (WhatsApp)
          </a>
        </section>
      </div>
    </div>
  );
}
