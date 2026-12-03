import * as model from "./Products";
import { BaseController } from "../../base/base.controller";
import { ProductResponseSchema } from "../../Schemas/productsSchema";

// Create the product controller model.
type ProductEntity = NonNullable<Awaited<ReturnType<typeof model.findById>>>;
type ProductCreateArgs = Parameters<typeof model.store>;
type ProductUpdateArgs =
  Parameters<typeof model.update> extends [string, ...infer Rest]
    ? Rest
    : never;

class ProductsController extends BaseController<
  ProductEntity,
  ProductCreateArgs,
  ProductUpdateArgs
> {
  protected model = model;
  protected entityName = "products";
  protected idFieldName = "codProducto";
  protected responseSchema = ProductResponseSchema;
}

const productsController = new ProductsController();

export const { create, store, index, show, edit, update, destroy } =
  productsController;
