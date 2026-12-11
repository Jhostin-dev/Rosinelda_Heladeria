import Image from "next/image";

export function BrandLogo() {
  return <Image
    className="brand-logo"
    src="/images/rosinelda-logo.svg"
    alt="La Rosinelda"
    width={568}
    height={591}
    unoptimized
  />;
}
