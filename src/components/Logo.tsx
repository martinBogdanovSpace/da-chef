import Image from "next/image";

// The supplied marks, cropped to their artwork. They carry cream and brown inside them, so they
// always sit on a light background.
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/logo-mark.svg"
      alt=""
      width={size}
      height={Math.round(size * 0.775)}
      className={className}
      unoptimized
      priority
    />
  );
}

// The hat and the "da chef" wordmark side by side.
export function Logo({ className }: { className?: string }) {
  return (
    <span role="img" aria-label="da chef" className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <LogoMark size={40} />
      <Image src="/logo-wordmark.svg" alt="" width={112} height={26} className="mt-1" unoptimized priority />
    </span>
  );
}
