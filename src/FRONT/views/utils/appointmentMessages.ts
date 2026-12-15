export const getCategoryDowngradeToastMessage = (categoriaDescendida: {
  nueva: string;
  descCategoria?: string | null;
}): string =>
  `Fue bajado de categoría. Ahora le corresponde la siguiente categoría: ${categoriaDescendida.nueva}${categoriaDescendida.descCategoria ? ` - ${categoriaDescendida.descCategoria}` : ""}.`;
