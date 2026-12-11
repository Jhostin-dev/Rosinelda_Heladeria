import { Calendar, Sparkles, Tag } from "lucide-react";
import { connection } from "next/server";
import { getActivePromotions, type CatalogPromotion } from "@/lib/catalog";
import { formatPrice } from "@/lib/money";

function formatPromoBenefit(promo: CatalogPromotion) {
  if (promo.kind === "fixed" && promo.fixedCents !== null) {
    return `${formatPrice(promo.fixedCents)} de descuento`;
  }
  if (promo.kind === "percent" && promo.discountBps !== null) {
    const percent = (promo.discountBps / 100).toFixed(promo.discountBps % 100 === 0 ? 0 : 2);
    return `${percent}% de descuento`;
  }
  return "Promoción especial";
}

function formatDateRange(startsAt: string, endsAt: string) {
  const format = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat("es-EC", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  };
  return `Válida del ${format(startsAt)} al ${format(endsAt)}`;
}

export async function PromotionsSection() {
  await connection();
  const promotions = await getActivePromotions().catch(() => []);

  return (
    <section id="promociones" tabIndex={-1} className="promotions section" aria-labelledby="promociones-title">
      <div className="shell">
        <div className="section-heading">
          <p className="eyebrow">
            <Sparkles size={15} aria-hidden /> Promociones activas
          </p>
          <h2 id="promociones-title">Beneficios y temporada</h2>
          <p className="intro">
            Consulta las promociones vigentes publicadas directamente desde nuestra carta.
          </p>
        </div>

        {promotions.length > 0 ? (
          <div className="promo-grid">
            {promotions.map((promo) => (
              <article key={promo.id} className="promo-card">
                <div className="promo-card-top">
                  <span className="promo-badge">
                    <Tag size={14} aria-hidden /> {promo.code}
                  </span>
                  <strong className="promo-benefit">{formatPromoBenefit(promo)}</strong>
                </div>
                <h3>{promo.name}</h3>
                <p className="promo-dates">
                  <Calendar size={15} aria-hidden /> {formatDateRange(promo.startsAt, promo.endsAt)}
                </p>
              </article>
            ))}
          </div>
        ) : (
          <div className="promo-empty" role="status">
            <div className="promo-empty-icon" aria-hidden>
              <Tag size={24} strokeWidth={1.6} />
            </div>
            <div>
              <h3>Sin promociones activas por ahora</h3>
              <p>
                Cuando publiquemos descuentos o campañas de temporada, aparecerán aquí con sus fechas y condiciones oficiales.
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
