import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/caja",
        "/iniciar-sesion",
        "/registro",
        "/mi-cuenta",
        "/mis-pedidos",
        "/mis-recompensas",
        "/checkout",
        "/pedido/",
      ],
    }],
  };
}
