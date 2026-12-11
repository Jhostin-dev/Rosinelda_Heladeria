import "server-only";

export type FeaturedProduct = {
  id: string;
  name: string;
  description: string;
  priceInCents: number;
  image: { src: string; alt: string; width: number; height: number };
};

export async function getFeaturedProducts(): Promise<readonly FeaturedProduct[]> {
  return [];
}
