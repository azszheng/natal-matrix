'use client';

import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

// QR code for the room link, drawn locally in the browser; the link never
// goes to a third-party QR service.
export default function InviteQr({ url }: { url: string }) {
  const svg = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }, [url]);
  return <div className="cc-qr" role="img" aria-label={`QR code for ${url}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
