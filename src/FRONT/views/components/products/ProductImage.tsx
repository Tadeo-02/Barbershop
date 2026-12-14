// Soporte administrativo - imagen de producto
import { useEffect, useState } from "react";

export const PRODUCT_IMAGE_PLACEHOLDER = "/images/productos/placeholder.svg";

type ProductImageProps = {
  src?: string | null;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
};

const ProductImage = ({
  src,
  alt,
  className,
  loading = "lazy",
}: ProductImageProps) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const resolvedSrc = !src || failed ? PRODUCT_IMAGE_PLACEHOLDER : src;

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => setFailed(true)}
    />
  );
};

export default ProductImage;
