import Image from "next/image";

export function BrandLogo() {
  return <Image
    className="brand-logo"
    src="/images/rosinelda-marca.webp"
    alt="La Rosinelda"
    width={720}
    height={244}
    sizes="(max-width: 700px) 158px, 182px"
  />;
}
