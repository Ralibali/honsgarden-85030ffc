import type { SellerListing } from '@/lib/eggSalesSeller';
import { formatSellerKr, sellerUnitPrice } from '@/lib/eggSalesSeller';

/** A single, explicitly selected seller page, with room for real pickup details. */
export async function downloadEggSaleQrPdf(listing: SellerListing, publicBaseUrl: string) {
  const [{ jsPDF }, qrModule] = await Promise.all([import('jspdf'), import('qrcode')]);
  const qr = qrModule.default ?? qrModule;
  const url = `${publicBaseUrl.replace(/\/+$/, '')}/s/${encodeURIComponent(listing.slug)}`;
  const code = await qr.toDataURL(url, { margin: 2, width: 900, errorCorrectionLevel: 'H', color: { dark: '#1f2a1f', light: '#ffffff' } });
  const pdf = new jsPDF({ unit: 'mm', format: 'a5', orientation: 'portrait' });
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  pdf.setFillColor(250, 248, 244);
  pdf.rect(0, 0, width, height, 'F');
  pdf.setTextColor(31, 42, 31);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.text('AGDAS ÄGGBOD', width / 2, 16, { align: 'center' });
  pdf.setFont('times', 'bold');
  pdf.setFontSize(23);
  const title = pdf.splitTextToSize(listing.title || 'Ägg till salu', width - 28).slice(0, 2);
  pdf.text(title, width / 2, 30, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(12);
  pdf.text(`${listing.eggs_per_pack} ägg per karta · ${formatSellerKr(sellerUnitPrice(listing))}`, width / 2, 52, { align: 'center' });
  pdf.addImage(code, 'PNG', (width - 82) / 2, 61, 82, 82);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text('Skanna och boka', width / 2, 153, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(pdf.splitTextToSize(url.replace(/^https?:\/\//, ''), width - 28).slice(0, 2), width / 2, 162, { align: 'center' });
  const pickup = listing.reko_enabled ? listing.reko_pickup_location || listing.pickup_info : listing.pickup_info;
  if (pickup) {
    pdf.setFontSize(10);
    pdf.text(pdf.splitTextToSize(pickup, width - 30).slice(0, 4), width / 2, 178, { align: 'center', lineHeightFactor: 1.25 });
  }
  pdf.setDrawColor(210, 216, 205);
  pdf.line(16, height - 14, width - 16, height - 14);
  pdf.setFontSize(9);
  pdf.text('honsgarden.se', width / 2, height - 8, { align: 'center' });
  pdf.save(`aggbod-${listing.slug.replace(/[^a-z0-9-]/gi, '').slice(0, 60) || 'qr'}.pdf`);
}
