import { useState, useRef } from "react";

// ——— Tasarım tokenleri ———
const T = {
  bg: "#F2F5EC",        // sera camı yeşilimsi beyaz
  ink: "#1C3325",       // koyu yaprak yeşili
  leaf: "#2E6B44",      // canlı yaprak
  tomato: "#D2452E",    // domates kırmızısı (acil ihtiyaç)
  sun: "#E9A820",       // güneş sarısı (orta öncelik)
  card: "#FFFFFF",
  line: "#D8E2D2",
};

const NEED_META: Record<string, { emoji: string; label: string }> = {
  su: { emoji: "💧", label: "Su" },
  gubre: { emoji: "🌱", label: "Gübre" },
  isik: { emoji: "☀️", label: "Işık" },
  budama: { emoji: "✂️", label: "Budama" },
  hastalik: { emoji: "🦠", label: "Hastalık / Zararlı" },
  saksi: { emoji: "🪴", label: "Saksı / Toprak" },
};

const PRIORITY: Record<string, { color: string; label: string }> = {
  acil: { color: T.tomato, label: "Acil" },
  yakinda: { color: T.sun, label: "Yakında" },
  iyi: { color: T.leaf, label: "İyi durumda" },
};

interface CompressedImage {
  dataUrl: string;
  base64: string;
  mediaType: string;
}

interface Ihtiyac {
  tur: string;
  oncelik: string;
  aciklama: string;
}

interface AnalysisResult {
  bitki: string;
  saglik_puani: number;
  genel_durum: string;
  ihtiyaclar?: Ihtiyac[];
  ipucu?: string;
  hata?: string;
}

interface HistoryItem {
  bitki: string;
  puan: number;
  zaman: string;
  thumb: string;
}

export default function BitkiDoktoru() {
  const [image, setImage] = useState<CompressedImage | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [debugInfo, setDebugInfo] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const pickPhoto = () => fileRef.current?.click();

  // Fotoğrafı API sınırlarına uyacak şekilde küçült ve sıkıştır
  const shrinkDataUrl = (srcDataUrl: string, maxSide: number, quality: number): Promise<CompressedImage> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const scale = maxSide / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas desteklenmiyor"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve({ dataUrl, base64: dataUrl.split(",")[1], mediaType: "image/jpeg" });
      };
      img.onerror = () => reject(new Error("Görüntü açılamadı"));
      img.src = srcDataUrl;
    });

  const compressImage = (file: File): Promise<CompressedImage> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => shrinkDataUrl(reader.result as string, 800, 0.75).then(resolve).catch(reject);
      reader.onerror = () => reject(new Error("Dosya okunamadı"));
      reader.readAsDataURL(file);
    });

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    try {
      const compressed = await compressImage(file);
      setImage(compressed);
    } catch {
      setError("Fotoğraf okunamadı. Lütfen tekrar dene.");
    }
    e.target.value = "";
  };

  const analyze = async () => {
    if (!image) return;
    setLoading(true);
    setError(null);
    setResult(null);
    setDebugInfo(null);
    let step = "başlangıç";
    try {
      const PROMPT = `Sen deneyimli bir ziraat mühendisi ve bahçe uzmanısın. Bu fotoğraftaki bitkiyi analiz et. Teras bahçeciliği bağlamında değerlendir (saksıda yetişen domates, biber, patlıcan, salata, kiraz, vişne gibi bitkiler olabilir).

SADECE aşağıdaki JSON formatında yanıt ver. Başka hiçbir metin, açıklama veya markdown kod bloğu ekleme:

{
  "bitki": "bitkinin Türkçe adı",
  "saglik_puani": 0-100 arası sayı,
  "genel_durum": "1-2 cümlelik genel değerlendirme, Türkçe",
  "ihtiyaclar": [
    {
      "tur": "su | gubre | isik | budama | hastalik | saksi",
      "oncelik": "acil | yakinda | iyi",
      "aciklama": "kısa, somut tavsiye (ne yapmalı, ne kadar, ne zaman)"
    }
  ],
  "ipucu": "bu bitkiye özel bir bakım ipucu"
}

Kurallar:
- ihtiyaclar listesinde en fazla 4 madde olsun, en önemliden başla
- Fotoğrafta bitki yoksa veya seçilemiyorsa: {"hata": "açıklama"} döndür
- Görsel belirtilere dayan: yaprak rengi, solgunluk, lekeler, toprak nemi görünümü`;

      // Kademeli deneme: giderek küçülen fotoğraf boyutlarıyla dene
      const attempts = [
        { maxSide: 800, quality: 0.75 },
        { maxSide: 512, quality: 0.6 },
        { maxSide: 384, quality: 0.5 },
      ];

      let response: Response | null = null;
      let lastErr: Error | null = null;

      for (let i = 0; i < attempts.length; i++) {
        const a = attempts[i];
        step = "fotoğraf hazırlanıyor (" + a.maxSide + "px)";
        const img2 = await shrinkDataUrl(image.dataUrl, a.maxSide, a.quality);
        const kb = Math.round((img2.base64.length * 3) / 4 / 1024);
        step = "istek gönderiliyor (deneme " + (i + 1) + "/3, ~" + kb + "KB)";
        try {
          const resp = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "claude-sonnet-4-6",
              max_tokens: 2000,
              messages: [
                {
                  role: "user",
                  content: [
                    {
                      type: "image",
                      source: {
                        type: "base64",
                        media_type: img2.mediaType,
                        data: img2.base64,
                      },
                    },
                    { type: "text", text: PROMPT },
                  ],
                },
              ],
            }),
          });
          // fetch yalnızca ağ hatasında reject olur; HTTP hata yanıtları buraya düşer.
          // "İstek çok büyük" (413) durumunda bir sonraki daha küçük boyutla tekrar dene.
          if (resp.status === 413 && i < attempts.length - 1) {
            lastErr = new Error("HTTP 413: fotoğraf çok büyük");
            continue;
          }
          response = resp;
          lastErr = null;
          break; // başarılı ya da küçültmenin çözemeyeceği bir hata — döngüden çık
        } catch (e) {
          lastErr = e instanceof Error ? e : new Error(String(e)); // ağ hatası: sonraki boyutla tekrar dene
        }
      }

      if (!response) {
        // Teşhis: fotoğrafsız küçük bir istek deneyerek sorunun kaynağını bul
        step = "teşhis testi (fotoğrafsız)";
        try {
          const ping = await fetch("https://api.anthropic.com/v1/messages", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: "claude-sonnet-4-6",
              max_tokens: 100,
              messages: [{ role: "user", content: "Sadece 'tamam' yaz." }],
            }),
          });
          await ping.json();
          // Fotoğrafsız istek çalışıyor → sorun görselli isteklerde
          setDebugInfo("Fotoğrafsız istek ÇALIŞIYOR, fotoğraflı istek başarısız. Uygulama içinden görsel gönderimi bu cihazda desteklenmiyor olabilir. Son hata: " + (lastErr?.message ?? "?"));
          setError("Yapay zeka bağlantısı çalışıyor ama fotoğraf gönderimi bu cihazda engelleniyor. Aşağıdaki teknik detayı Claude'a ilet.");
          return;
        } catch (pingErr) {
          setDebugInfo("Fotoğrafsız istek de başarısız: " + (pingErr instanceof Error ? pingErr.message : "?") + " | Fotoğraflı son hata: " + (lastErr?.message ?? "?"));
          setError("Uygulama içinden yapay zeka servisine hiç bağlanılamıyor. Aşağıdaki teknik detayı Claude'a ilet.");
          return;
        }
      }
      step = "yanıt okunuyor (HTTP " + response.status + ")";
      const data = await response.json();

      if (data.error) {
        const msg: string = data.error.message || "";
        setDebugInfo("HTTP " + response.status + " | " + (data.error.type || "") + " | " + msg.slice(0, 200));
        if (msg.toLowerCase().includes("image") || msg.includes("too large") || msg.includes("exceeds")) {
          setError("Fotoğraf işlenemedi. Lütfen farklı bir fotoğraf dene.");
        } else if (msg.includes("overloaded") || msg.includes("rate")) {
          setError("Servis şu anda yoğun. Bir dakika bekleyip tekrar dene.");
        } else {
          setError("Bir sorun oluştu. Tekrar dene.");
        }
        return;
      }

      step = "sonuç ayrıştırılıyor";
      const text = ((data.content || []) as Array<{ type: string; text?: string }>)
        .map((b) => (b.type === "text" ? b.text ?? "" : ""))
        .filter(Boolean)
        .join("\n");
      let parsed: AnalysisResult;
      try {
        const clean = text.replace(/```json|```/g, "").trim();
        // Yanıtın içinden JSON bloğunu ayıkla (başında/sonunda metin olsa bile)
        const match = clean.match(/\{[\s\S]*\}/);
        parsed = JSON.parse(match ? match[0] : clean);
      } catch {
        setError("Analiz sonucu okunamadı. Lütfen tekrar 'Analiz et' düğmesine bas.");
        return;
      }

      if (parsed.hata) {
        setError(parsed.hata);
      } else {
        // Model puanı bazen metin olarak döndürebilir — sayıya çevir
        parsed.saglik_puani = Number(parsed.saglik_puani) || 0;
        setResult(parsed);
        setHistory((h) => [
          { bitki: parsed.bitki, puan: parsed.saglik_puani, zaman: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }), thumb: image.dataUrl },
          ...h,
        ].slice(0, 6));
      }
    } catch (err) {
      console.error(err);
      setDebugInfo("Adım: " + step + " | Hata: " + (err instanceof Error ? err.message : String(err)).slice(0, 200));
      setError("Bağlantı kurulamadı. İnternet bağlantını kontrol edip 'Analiz et' düğmesine tekrar bas.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setImage(null); setResult(null); setError(null); setDebugInfo(null); };

  const scoreColor = (p: number) => (p >= 75 ? T.leaf : p >= 45 ? T.sun : T.tomato);

  return (
    <div style={{ minHeight: "100vh", background: T.bg, fontFamily: "'Nunito Sans', system-ui, sans-serif", color: T.ink }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Nunito+Sans:wght@400;600;700&display=swap');
        @keyframes grow { from { transform: scale(0.96); opacity: 0 } to { transform: scale(1); opacity: 1 } }
        @keyframes sway { 0%,100% { transform: rotate(-4deg) } 50% { transform: rotate(4deg) } }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important } }
        button:focus-visible { outline: 3px solid ${T.sun}; outline-offset: 2px }
      `}</style>

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "28px 20px 48px" }}>

        {/* Başlık */}
        <header style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontSize: 40, animation: loading ? "sway 1.2s ease-in-out infinite" : "none", display: "inline-block" }}>🌿</div>
          <h1 style={{ fontFamily: "'Fraunces', serif", fontSize: 32, fontWeight: 700, margin: "4px 0 4px", letterSpacing: "-0.5px" }}>
            Bitki Doktoru
          </h1>
          <p style={{ margin: 0, fontSize: 14, opacity: 0.75 }}>
            Teras bahçen için fotoğraftan bakım tavsiyesi
          </p>
        </header>

        <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={onFile} style={{ display: "none" }} />

        {/* Fotoğraf alanı — imza öğesi: saksı biçimli çerçeve */}
        {!image ? (
          <button
            onClick={pickPhoto}
            style={{
              width: "100%", padding: "48px 20px", background: T.card,
              border: `2px dashed ${T.line}`, borderRadius: "18px 18px 60px 60px",
              cursor: "pointer", textAlign: "center", color: T.ink,
            }}
          >
            <div style={{ fontSize: 44, marginBottom: 8 }}>📷</div>
            <div style={{ fontFamily: "'Fraunces', serif", fontSize: 19, fontWeight: 600 }}>Bitkinin fotoğrafını çek</div>
            <div style={{ fontSize: 13, opacity: 0.65, marginTop: 6 }}>veya galeriden seç — yaprakları yakından göster</div>
          </button>
        ) : (
          <div style={{ animation: "grow 0.3s ease" }}>
            <div style={{ borderRadius: "18px 18px 60px 60px", overflow: "hidden", border: `1px solid ${T.line}`, background: T.card }}>
              <img src={image.dataUrl} alt="Yüklenen bitki" style={{ width: "100%", height: 260, objectFit: "cover", display: "block" }} />
            </div>
            <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
              <button
                onClick={analyze}
                disabled={loading}
                style={{
                  flex: 1, padding: "14px 0", fontSize: 16, fontWeight: 700,
                  background: loading ? "#8FAF9A" : T.leaf, color: "#fff",
                  border: "none", borderRadius: 12, cursor: loading ? "wait" : "pointer",
                  fontFamily: "inherit",
                }}
              >
                {loading ? "İnceleniyor…" : "Analiz et"}
              </button>
              <button
                onClick={reset}
                disabled={loading}
                style={{ padding: "14px 18px", fontSize: 15, background: "transparent", color: T.ink, border: `1px solid ${T.line}`, borderRadius: 12, cursor: "pointer", fontFamily: "inherit" }}
              >
                Değiştir
              </button>
            </div>
          </div>
        )}

        {/* Hata */}
        {error && (
          <div style={{ marginTop: 16, padding: "14px 16px", background: "#FBEAE6", border: `1px solid ${T.tomato}`, borderRadius: 12, fontSize: 14, animation: "grow 0.25s ease" }}>
            {error}
            {debugInfo && (
              <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #E8C5BD", fontSize: 11, fontFamily: "monospace", opacity: 0.75, wordBreak: "break-all" }}>
                Teknik detay: {debugInfo}
              </div>
            )}
          </div>
        )}

        {/* Sonuç */}
        {result && (
          <div style={{ marginTop: 22, animation: "grow 0.35s ease" }}>
            {/* Sağlık kartı */}
            <div style={{ background: T.card, borderRadius: 16, padding: 20, border: `1px solid ${T.line}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <div style={{
                  width: 68, height: 68, borderRadius: "50%", flexShrink: 0,
                  border: `5px solid ${scoreColor(result.saglik_puani)}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: "'Fraunces', serif", fontSize: 22, fontWeight: 700,
                }}>
                  {result.saglik_puani}
                </div>
                <div>
                  <div style={{ fontFamily: "'Fraunces', serif", fontSize: 22, fontWeight: 700 }}>{result.bitki}</div>
                  <div style={{ fontSize: 13.5, opacity: 0.8, marginTop: 3, lineHeight: 1.45 }}>{result.genel_durum}</div>
                </div>
              </div>
            </div>

            {/* İhtiyaç kartları */}
            <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
              {(result.ihtiyaclar || []).map((n, i) => {
                const meta = NEED_META[n.tur] || { emoji: "🌾", label: n.tur };
                const pri = PRIORITY[n.oncelik] || PRIORITY.iyi;
                return (
                  <div key={i} style={{ background: T.card, borderRadius: 14, padding: "14px 16px", border: `1px solid ${T.line}`, borderLeft: `5px solid ${pri.color}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                      <span style={{ fontWeight: 700, fontSize: 15 }}>{meta.emoji} {meta.label}</span>
                      <span style={{ fontSize: 11.5, fontWeight: 700, color: pri.color, textTransform: "uppercase", letterSpacing: "0.5px" }}>{pri.label}</span>
                    </div>
                    <div style={{ fontSize: 13.5, lineHeight: 1.5, opacity: 0.85 }}>{n.aciklama}</div>
                  </div>
                );
              })}
            </div>

            {/* İpucu */}
            {result.ipucu && (
              <div style={{ marginTop: 14, padding: "13px 16px", background: "#FDF6E3", borderRadius: 12, fontSize: 13.5, lineHeight: 1.5 }}>
                <strong>💡 İpucu:</strong> {result.ipucu}
              </div>
            )}

            <button
              onClick={reset}
              style={{ width: "100%", marginTop: 16, padding: "13px 0", fontSize: 15, fontWeight: 700, background: T.ink, color: "#fff", border: "none", borderRadius: 12, cursor: "pointer", fontFamily: "inherit" }}
            >
              Başka bitki incele
            </button>
          </div>
        )}

        {/* Geçmiş (oturum içi) */}
        {history.length > 0 && (
          <div style={{ marginTop: 28 }}>
            <div style={{ fontFamily: "'Fraunces', serif", fontSize: 16, fontWeight: 600, marginBottom: 10 }}>Bu oturumda inceledin</div>
            <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }}>
              {history.map((h, i) => (
                <div key={i} style={{ flexShrink: 0, width: 96, background: T.card, borderRadius: 12, border: `1px solid ${T.line}`, overflow: "hidden" }}>
                  <img src={h.thumb} alt={h.bitki} style={{ width: "100%", height: 62, objectFit: "cover", display: "block" }} />
                  <div style={{ padding: "6px 8px" }}>
                    <div style={{ fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{h.bitki}</div>
                    <div style={{ fontSize: 10.5, opacity: 0.65 }}>{h.puan}/100 · {h.zaman}</div>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11.5, opacity: 0.55, marginTop: 6 }}>Not: Geçmiş yalnızca bu oturumda saklanır.</div>
          </div>
        )}
      </div>
    </div>
  );
}
