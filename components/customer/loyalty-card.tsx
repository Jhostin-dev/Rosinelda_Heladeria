import { Check, Gift, IceCreamCone } from "lucide-react";
import { loyaltyProgress, stampsPerReward } from "@/lib/customers/model";

type LoyaltyCardProps = {
  points: number;
  accountCode?: string;
  compact?: boolean;
};

export function LoyaltyCard({ points, accountCode, compact = false }: LoyaltyCardProps) {
  const { stamps, freeRewards } = loyaltyProgress(points);
  return <figure className={compact ? "loyalty-card account-loyalty is-compact" : "loyalty-card account-loyalty"}>
    <div className="loyalty-heading">
      <span>Club Rosinelda</span>
      <IceCreamCone size={30} aria-hidden />
    </div>
    <div className="loyalty-stamps" role="img"
      aria-label={`${stamps} de ${stampsPerReward} sellos completados. ${freeRewards} ${freeRewards === 1 ? "recompensa disponible" : "recompensas disponibles"}.`}>
      {Array.from({ length: stampsPerReward }, (_, index) => <span
        key={index}
        className={index < stamps ? "is-filled" : undefined}
        aria-hidden>
        {index === stampsPerReward - 1 ? <Gift size={22} /> : index < stamps ? <Check size={20} /> : index + 1}
      </span>)}
    </div>
    <div className="loyalty-progress">
      <p><strong>{stamps}</strong> de {stampsPerReward} sellos</p>
      <p>{freeRewards > 0
        ? `${freeRewards} ${freeRewards === 1 ? "recompensa disponible" : "recompensas disponibles"}`
        : "Cada compra válida suma un sello"}</p>
    </div>
    {accountCode && <figcaption className="loyalty-code">
      Tu código de membresía: <strong>{accountCode}</strong>
    </figcaption>}
  </figure>;
}
