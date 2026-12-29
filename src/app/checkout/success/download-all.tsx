"use client";
import { useEffect } from "react";
export default function DownloadAll({ slugs }: { slugs: string[] }) {
  useEffect(() => { try { localStorage.removeItem("gg_cart"); } catch {} }, []);
  function downloadAll() {
    slugs.forEach((slug, i) => {
      setTimeout(() => {
        const a = document.createElement("a");
        a.href = `/api/download/${encodeURIComponent(slug)}`;
        a.download = "";
        document.body.appendChild(a); a.click(); a.remove();
      }, i * 1200);
    });
  }
  if (slugs.length < 2) return null;
  return <button type="button" onClick={downloadAll} style={{border:"2px solid #ffd60a",boxShadow:"0 0 18px rgba(255,214,10,.65)",background:"#1a1602",color:"#ffe45e",padding:"14px 22px",fontWeight:800,cursor:"pointer",borderRadius:8}}>⬇ Download All ({slugs.length} WAVs)</button>;
}
